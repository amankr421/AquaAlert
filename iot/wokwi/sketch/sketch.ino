#include <Arduino.h>
#define ARDUINOJSON_ENABLE_STD_STREAM 0
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <esp_system.h>
#include <sys/time.h>
#include "monitor.h"

#if __has_include("secrets.h")
#include "secrets.h"
#else
#include "secrets.example.h"
#endif

constexpr uint8_t sensorPins[sensorCount] = {32, 33, 34, 35, 36, 39};
constexpr uint8_t greenPin = 18;
constexpr uint8_t yellowPin = 19;
constexpr uint8_t redPin = 23;
constexpr uint8_t buzzerPin = 25;
constexpr uint8_t buttonPin = 27;
constexpr uint64_t earliestValidEpochMs = 1704067200000ULL;
constexpr uint32_t configPollMs = 60000;
constexpr uint32_t maxBufferedAgeMs = 7UL * 24 * 60 * 60 * 1000;

struct Settings {
  Mode mode;
  Interval interval;
};

Settings settings{AQUA_START_MODE, defaultInterval(AQUA_START_MODE)};
OfflineBuffer<16> backlog;
portMUX_TYPE shared = portMUX_INITIALIZER_UNLOCKED;
QualityTracker tracker;
ButtonDebounce button;
char bootId[17];
uint32_t nextSequence = 0;
uint32_t lastSample = 0;
uint32_t lastRoutine = 0;
uint32_t lastProbe = 0;
bool sampled = false;
bool reported = false;

uint64_t epochMilliseconds() {
  timeval now{};
  gettimeofday(&now, nullptr);
  return static_cast<uint64_t>(now.tv_sec) * 1000 + now.tv_usec / 1000;
}

Settings currentSettings() {
  portENTER_CRITICAL(&shared);
  const Settings copy = settings;
  portEXIT_CRITICAL(&shared);
  return copy;
}

const char* qualityName(Quality value) {
  if (value == Quality::Critical) return "critical";
  return value == Quality::Attention ? "attention" : "normal";
}

void updateIndicators(Quality quality, bool transition) {
  digitalWrite(greenPin, quality == Quality::Normal);
  digitalWrite(yellowPin, quality == Quality::Attention);
  digitalWrite(redPin, quality == Quality::Critical);
  if (transition && quality == Quality::Critical) tone(buzzerPin, 1900, 180);
}

Values takeSample() {
  Values values{};
  for (size_t index = 0; index < sensorCount; ++index) {
    values.sensor[index] = roundf(mapADC(index, analogRead(sensorPins[index])) * 100) / 100;
  }
  return values;
}

void enqueue(const Values& values, Mode mode, Reason reason, uint32_t tick) {
  const uint64_t now = epochMilliseconds();
  Packet packet{++nextSequence, tick, now >= earliestValidEpochMs ? now : 0, mode, reason, values};
  portENTER_CRITICAL(&shared);
  const bool evicted = backlog.push(packet);
  portEXIT_CRITICAL(&shared);
  Serial.printf("Queued %s-%lu (%s)%s\n", bootId, static_cast<unsigned long>(packet.sequence),
                reasonName(reason), evicted ? " — oldest buffered reading dropped" : "");
}

bool peekPacket(Packet& packet, uint32_t tick, uint64_t now) {
  bool expired = false;
  bool available = false;
  portENTER_CRITICAL(&shared);
  Packet* head = backlog.front();
  if (head && now >= earliestValidEpochMs) {
    const uint32_t age = tick - head->sampleTick;
    if (age > maxBufferedAgeMs) {
      backlog.remove(head->sequence);
      expired = true;
    } else {
      if (!head->measuredEpochMs) head->measuredEpochMs = now - age;
      packet = *head;
      available = true;
    }
  }
  portEXIT_CRITICAL(&shared);
  if (expired) Serial.println("Discarded reading older than the server replay window.");
  return available;
}

void removePacket(uint32_t sequence) {
  portENTER_CRITICAL(&shared);
  backlog.remove(sequence);
  portEXIT_CRITICAL(&shared);
}

bool safePrivateOrigin(const String& origin) {
  const String prefix = "http://host.wokwi.internal:";
  if (!AQUA_ALLOW_PRIVATE_HTTP || !origin.startsWith(prefix)) return false;
  const String port = origin.substring(prefix.length());
  if (!port.length() || port.length() > 5) return false;
  for (size_t i = 0; i < port.length(); ++i) if (port[i] < '0' || port[i] > '9') return false;
  return port.toInt() > 0 && port.toInt() <= 65535;
}

int exchange(const String& origin, const String& path, const String* body, JsonDocument& response) {
  HTTPClient http;
  WiFiClient local;
  WiFiClientSecure tls;
  WiFiClient* client = &local;
  if (origin.startsWith("https://")) {
    tls.setCACert(AQUA_CA_CERT);
    tls.setHandshakeTimeout(3);
    client = &tls;
  }
  http.setConnectTimeout(2500);
  http.setTimeout(3000);
  http.setFollowRedirects(HTTPC_DISABLE_FOLLOW_REDIRECTS);
  if (!http.begin(*client, origin + path)) return -1;
  http.addHeader("Authorization", String("Bearer ") + AQUA_DEVICE_TOKEN);
  if (body) http.addHeader("Content-Type", "application/json");
  const int status = body ? http.POST(*body) : http.GET();
  if ((status == 200 || status == 201) && http.getSize() <= 4096) {
    if (deserializeJson(response, http.getString())) {
      http.end();
      return -1;
    }
  }
  http.end();
  return status;
}

void applySettings(JsonVariantConst configuration) {
  const char* rules = configuration["rulesVersion"] | "";
  if (strcmp(rules, "aquaalert-operational-v1") != 0 || strcmp(configuration["origin"] | "", "wokwi") != 0) return;
  const char* name = configuration["mode"] | "";
  Mode mode;
  if (strcmp(name, "demo") == 0) mode = Mode::Demo;
  else if (strcmp(name, "normal") == 0) mode = Mode::Normal;
  else if (strcmp(name, "critical") == 0) mode = Mode::Critical;
  else return;
  const uint32_t sample = configuration["samplingIntervalSec"] | 0U;
  const uint32_t report = configuration["reportingIntervalSec"] | 0U;
  if (sample < 1 || sample > report || report > 604800) return;
  const Settings remote{mode, {sample * 1000, report * 1000}};
  const Settings prior = currentSettings();
  portENTER_CRITICAL(&shared);
  settings = remote;
  portEXIT_CRITICAL(&shared);
  if (prior.mode != mode || prior.interval.sampleMs != remote.interval.sampleMs || prior.interval.reportMs != remote.interval.reportMs) {
    Serial.printf("Mode %s — sample %lu s, report %lu s\n", modeName(mode),
                  static_cast<unsigned long>(sample), static_cast<unsigned long>(report));
  }
}

String makeBody(const Packet& packet, const char* readingId, const char* deviceId = AQUA_DEVICE_ID, int32_t sampleAgeMs = -1) {
  const time_t utcSeconds = static_cast<time_t>(packet.measuredEpochMs / 1000);
  tm utc{};
  gmtime_r(&utcSeconds, &utc);
  char seconds[24];
  strftime(seconds, sizeof(seconds), "%Y-%m-%dT%H:%M:%S", &utc);
  char stamp[32];
  snprintf(stamp, sizeof(stamp), "%s.%03uZ", seconds, static_cast<unsigned>(packet.measuredEpochMs % 1000));
  JsonDocument body;
  body["deviceId"] = deviceId;
  body["readingId"] = readingId;
  body["measuredAt"] = stamp;
  body["firmwareVersion"] = "aa-wokwi-5.0";
  body["mode"] = modeName(packet.mode);
  body["origin"] = "wokwi";
  body["reason"] = reasonName(packet.reason);
  if (sampleAgeMs >= 0) body["sampleAgeMs"] = sampleAgeMs;
  JsonObject values = body["values"].to<JsonObject>();
  for (size_t i = 0; i < sensorCount; ++i) values[fieldName[i]] = packet.values.sensor[i];
  String output;
  serializeJson(body, output);
  return output;
}

#ifdef AQUA_SERIAL_RELAY
static_assert(sizeof(AQUA_DEVICE_TOKEN) == 1, "Keep the device token in the host relay");

void networkWorker(void*) {
  Serial.println("Wokwi CI serial relay active; HTTPS responses are reported by the host.");
  Backoff wifiRetry;
  bool connected = false;
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(false);
  for (;;) {
    const uint32_t tick = millis();
    const bool online = WiFi.status() == WL_CONNECTED;
    if (online && !connected) {
      Serial.println("Wi-Fi connected");
      configTime(0, 0, "pool.ntp.org", "time.cloudflare.com", "time.google.com");
      wifiRetry.reset();
    }
    connected = online;
    if (!online && wifiRetry.ready(tick)) {
      WiFi.begin(AQUA_WIFI_SSID, AQUA_WIFI_PASSWORD, AQUA_WIFI_CHANNEL);
      wifiRetry.failed(tick);
    }
    Packet packet{};
    if (peekPacket(packet, tick, epochMilliseconds())) {
      char identifier[33];
      snprintf(identifier, sizeof(identifier), "%s-%lu", bootId, static_cast<unsigned long>(packet.sequence));
      Serial.print("AQUA_PACKET " + makeBody(packet, identifier) + "\n");
      removePacket(packet.sequence);
    }
    vTaskDelay(pdMS_TO_TICKS(25));
  }
}
#elif defined(AQUA_BROWSER_PAIRING)
#include "browser-pairing.h"
#else
void networkWorker(void*) {
  const String origin = AQUA_API_ORIGIN;
  const bool tlsOrigin = origin.startsWith("https://") && origin.length() > 8 &&
      origin.indexOf('/', 8) < 0 && origin.indexOf('@') < 0 && strlen(AQUA_CA_CERT) > 0;
  const bool configured = (tlsOrigin || safePrivateOrigin(origin)) && strlen(AQUA_DEVICE_TOKEN) > 0;
  if (!configured) Serial.println("Serial-only demo: no approved endpoint and device credential.");
  Backoff wifiRetry, sendRetry, configRetry;
  bool connected = false;
  bool hasPolled = false;
  uint32_t lastPoll = 0;
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(false);
  for (;;) {
    const uint32_t tick = millis();
    const bool online = WiFi.status() == WL_CONNECTED;
    if (online != connected) {
      connected = online;
      Serial.println(online ? "Wi-Fi connected" : "Wi-Fi disconnected; buffering readings");
      if (online) {
        configTime(0, 0, "pool.ntp.org");
        wifiRetry.reset();
        sendRetry.reset();
        configRetry.reset();
        hasPolled = false;
      }
    }
    if (!online && wifiRetry.ready(tick)) {
      WiFi.begin(AQUA_WIFI_SSID, AQUA_WIFI_PASSWORD, AQUA_WIFI_CHANNEL);
      wifiRetry.failed(tick);
    }
    const uint64_t epoch = epochMilliseconds();
    if (online && configured && (!tlsOrigin || epoch >= earliestValidEpochMs)) {
      if (configRetry.ready(tick) && (!hasPolled || elapsed(tick, lastPoll, configPollMs))) {
        JsonDocument config;
        const int status = exchange(origin, String("/api/ingest/config?deviceId=") + AQUA_DEVICE_ID, nullptr, config);
        if (status == 200) {
          applySettings(config.as<JsonVariantConst>());
          configRetry.reset();
          hasPolled = true;
          lastPoll = millis();
          Serial.println("Authenticated configuration received");
        } else {
          configRetry.failed(millis());
          Serial.printf("Configuration unavailable (%d); retry scheduled\n", status);
        }
      }
      Packet packet{};
      if (sendRetry.ready(millis()) && peekPacket(packet, millis(), epochMilliseconds())) {
        char identifier[33];
        snprintf(identifier, sizeof(identifier), "%s-%lu", bootId, static_cast<unsigned long>(packet.sequence));
        const String body = makeBody(packet, identifier);
        JsonDocument reply;
        const int status = exchange(origin, "/api/ingest/readings", &body, reply);
        if ((status == 200 || status == 201) && strcmp(reply["readingId"] | "", identifier) == 0) {
          applySettings(reply["configuration"]);
          removePacket(packet.sequence);
          sendRetry.reset();
          Serial.printf("Accepted %s (%d) — backend: %s\n", identifier, status, reply["prediction"] | "unknown");
        } else if (status == 400 || status == 409 || status == 413 || status == 422) {
          removePacket(packet.sequence);
          Serial.printf("Packet %s rejected permanently (%d)\n", identifier, status);
        } else {
          sendRetry.failed(millis());
          Serial.printf("Delivery failed for %s (%d); retry in %lu ms\n", identifier, status,
                        static_cast<unsigned long>(sendRetry.waitMs));
        }
      }
    }
    vTaskDelay(pdMS_TO_TICKS(25));
  }
}
#endif

void setup() {
  Serial.begin(115200);
  Serial.println("AquaAlert 2.0 — Wokwi simulation, not calibrated water testing");
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);
  for (uint8_t pin : sensorPins) pinMode(pin, INPUT);
  for (uint8_t pin : {greenPin, yellowPin, redPin, buzzerPin}) pinMode(pin, OUTPUT);
  pinMode(buttonPin, INPUT_PULLUP);
  if (AQUA_SAMPLE_OVERRIDE_MS > 0) settings.interval.sampleMs = AQUA_SAMPLE_OVERRIDE_MS;
  if (AQUA_REPORT_OVERRIDE_MS > 0) settings.interval.reportMs = AQUA_REPORT_OVERRIDE_MS;
  snprintf(bootId, sizeof(bootId), "%08lx%08lx", static_cast<unsigned long>(esp_random()), static_cast<unsigned long>(esp_random()));
  Serial.printf("Local mode %s — sample %lu ms, report %lu ms\n", modeName(settings.mode),
                static_cast<unsigned long>(settings.interval.sampleMs), static_cast<unsigned long>(settings.interval.reportMs));
  if (xTaskCreate(networkWorker, "aqua-network", 12288, nullptr, 1, nullptr) != pdPASS) {
    Serial.println("Network task unavailable; Serial-only sampling");
  }
}

void loop() {
  const uint32_t tick = millis();
  const Settings active = currentSettings();
  const bool manual = button.update(digitalRead(buttonPin) == LOW, tick);
  const bool routine = !sampled || elapsed(tick, lastSample, active.interval.sampleMs);
  const bool confirm = tracker.pending && elapsed(tick, lastProbe, 350);
  if (!manual && !routine && !confirm) {
#if defined(AQUA_SERIAL_RELAY) || defined(AQUA_BROWSER_PAIRING)
    delay(5);
#else
    yield();
#endif
    return;
  }
  const Values values = takeSample();
  if (routine) {
    sampled = true;
    lastSample = tick;
  }
  lastProbe = tick;
  const bool transition = tracker.observe(classify(values, tracker.stable));
  updateIndicators(tracker.stable, transition);
  Serial.printf("%s | %s | pH %.2f, turbidity %.2f NTU, %.2f C, TDS %.2f ppm, EC %.2f uS/cm, DO %.2f mg/L\n",
                modeName(active.mode), qualityName(tracker.stable), values.sensor[0], values.sensor[1],
                values.sensor[2], values.sensor[3], values.sensor[4], values.sensor[5]);
  const bool scheduled = !reported || elapsed(tick, lastRoutine, active.interval.reportMs);
  if (manual || transition || ((routine || confirm) && scheduled && !tracker.pending)) {
    if (scheduled) {
      reported = true;
      lastRoutine = tick;
    }
    enqueue(values, active.mode, manual ? Reason::Manual : transition ? Reason::Transition : Reason::Scheduled, tick);
  }
}
