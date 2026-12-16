#pragma once
#include <esp_random.h>

static_assert(sizeof(AQUA_DEVICE_TOKEN) == 1, "Browser pairing must never embed a device credential");

const char browserOrigin[] = "https://aquaalert-api.onrender.com";
const char browserHost[] = "aquaalert-api.onrender.com";
constexpr uint16_t browserPort = 443;
constexpr int browserConnectMs = 30000;
constexpr unsigned long browserHandshakeSeconds = 35;
// Google Trust Services WE1. Verify the current issuer when Render rotates certificates.
const char browserCA[] = R"PEM(-----BEGIN CERTIFICATE-----
MIICnzCCAiWgAwIBAgIQf/MZd5csIkp2FV0TttaF4zAKBggqhkjOPQQDAzBHMQsw
CQYDVQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2VzIExMQzEU
MBIGA1UEAxMLR1RTIFJvb3QgUjQwHhcNMjMxMjEzMDkwMDAwWhcNMjkwMjIwMTQw
MDAwWjA7MQswCQYDVQQGEwJVUzEeMBwGA1UEChMVR29vZ2xlIFRydXN0IFNlcnZp
Y2VzMQwwCgYDVQQDEwNXRTEwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAARvzTr+
Z1dHTCEDhUDCR127WEcPQMFcF4XGGTfn1XzthkubgdnXGhOlCgP4mMTG6J7/EFmP
LCaY9eYmJbsPAvpWo4H+MIH7MA4GA1UdDwEB/wQEAwIBhjAdBgNVHSUEFjAUBggr
BgEFBQcDAQYIKwYBBQUHAwIwEgYDVR0TAQH/BAgwBgEB/wIBADAdBgNVHQ4EFgQU
kHeSNWfE/6jMqeZ72YB5e8yT+TgwHwYDVR0jBBgwFoAUgEzW63T/STaj1dj8tT7F
avCUHYwwNAYIKwYBBQUHAQEEKDAmMCQGCCsGAQUFBzAChhhodHRwOi8vaS5wa2ku
Z29vZy9yNC5jcnQwKwYDVR0fBCQwIjAgoB6gHIYaaHR0cDovL2MucGtpLmdvb2cv
ci9yNC5jcmwwEwYDVR0gBAwwCjAIBgZngQwBAgEwCgYIKoZIzj0EAwMDaAAwZQIx
AOcCq1HW90OVznX+0RGU1cxAQXomvtgM8zItPZCuFQ8jSBJSjz5keROv9aYsAm5V
sQIwJonMaAFi54mrfhfoFNZEfuNMSQ6/bIBiNLiyoX46FohQvKeIoJ99cx7sUkFN
7uJW
-----END CERTIFICATE-----
)PEM";

void runBrowserPairing() {
  WiFiClientSecure tls;
  tls.setCACert(browserCA);
  tls.setHandshakeTimeout(browserHandshakeSeconds);
  HTTPClient http;
  http.setReuse(true);
  http.setConnectTimeout(browserConnectMs);
  http.setFollowRedirects(HTTPC_DISABLE_FOLLOW_REDIRECTS);

  auto post = [&](const char* path, const String& body, const String& credential, JsonDocument& reply) {
    if (!tls.connected()) {
      IPAddress address;
      const uint32_t dnsStarted = millis();
      if (!WiFi.hostByName(browserHost, address)) {
        Serial.printf("DNS lookup failed for %s after %lu ms.\n", browserHost, static_cast<unsigned long>(millis() - dnsStarted));
        return -1;
      }
      Serial.printf("DNS resolved %s in %lu ms. Opening certificate-verified TLS.\n",
                    browserHost, static_cast<unsigned long>(millis() - dnsStarted));
      const uint32_t connectStarted = millis();
      // Pass the hostname, preserving both SNI and certificate hostname validation.
      if (!tls.connect(browserHost, browserPort, browserConnectMs)) {
        char detail[128] = {};
        const int error = tls.lastError(detail, sizeof(detail));
        Serial.printf("HTTPS connection failed after %lu ms (TLS %d: %s).\n",
                      static_cast<unsigned long>(millis() - connectStarted), error, detail);
        tls.stop();
        return -1;
      }
      Serial.printf("Verified TLS established in %lu ms.\n", static_cast<unsigned long>(millis() - connectStarted));
    }
    if (!http.begin(tls, String(browserOrigin) + path)) return -1;
    http.setTimeout(25000);
    http.addHeader("Content-Type", "application/json");
    if (credential.length()) http.addHeader("Authorization", "Bearer " + credential);
    int status = http.POST(body);
    if (status >= 200 && status <= 599 && deserializeJson(reply, http.getString()) && status < 300) {
      Serial.printf("Invalid HTTPS response for %s (HTTP %d).\n", path, status);
      status = -1;
    } else if (status < 0) {
      Serial.printf("HTTP transfer failed for %s (%d).\n", path, status);
    }
    http.end();
    if (status < 0) tls.stop();
    return status;
  };

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(AQUA_WIFI_SSID, AQUA_WIFI_PASSWORD, AQUA_WIFI_CHANNEL);
  while (WiFi.status() != WL_CONNECTED) vTaskDelay(pdMS_TO_TICKS(200));
  configTime(0, 0, "pool.ntp.org", "time.cloudflare.com", "time.google.com");
  Serial.println("Wi-Fi connected. Waiting for NTP before TLS.");
  while (epochMilliseconds() < earliestValidEpochMs) vTaskDelay(pdMS_TO_TICKS(200));
  Serial.printf("NTP ready (UTC epoch seconds %lu), SDK %s. Connecting for browser pairing.\n",
                static_cast<unsigned long>(epochMilliseconds() / 1000), ESP.getSdkVersion());

  uint8_t random[32];
  esp_fill_random(random, sizeof(random));
  char proof[65];
  for (size_t i = 0; i < sizeof(random); ++i) snprintf(proof + 2 * i, 3, "%02x", unsigned(random[i]));
  String requestId, credential, deviceId;
  bool reconnecting = false;
  uint64_t startedAt = 0;
  Backoff retry;
  for (;;) {
    const uint32_t tick = millis();
    if (WiFi.status() != WL_CONNECTED || !retry.ready(tick)) {
      vTaskDelay(pdMS_TO_TICKS(100));
      continue;
    }

    JsonDocument reply;
    if (!credential.length()) {
      JsonDocument request;
      request["proof"] = proof;
      if (requestId.length()) request["requestId"] = requestId;
      String body;
      serializeJson(request, body);
      const int status = post(requestId.length() ? "/api/wokwi/claim" : "/api/wokwi/start", body, "", reply);
      if (status == 201) {
        requestId = reply["requestId"] | "";
        retry.reset();
        Serial.printf("Pairing code: %s (valid for 3 minutes)\n", reply["code"] | "");
      } else if (status == 200) {
        deviceId = reply["deviceId"] | "";
        credential = reply["credential"] | "";
        startedAt = epochMilliseconds();
        retry.reset();
        Serial.println(reconnecting ? "Reconnected. Sending fresh Wokwi readings." : "Paired. Sending Wokwi readings to AquaAlert.");
        reconnecting = false;
      } else if (status == 401) {
        Serial.println("Revalidation rejected (HTTP 401). Pairing expired, was replaced or was disconnected. Start a new run.");
        break;
      } else if (status != 202) {
        retry.failed(millis());
        Serial.printf("Pairing unavailable (%d); retry in %lu ms.\n", status,
                      static_cast<unsigned long>(retry.waitMs));
        continue;
      }
      const uint32_t wait = status == 200 ? 250 : 6500;
      vTaskDelay(pdMS_TO_TICKS(wait));
      continue;
    }

    Packet packet{};
    if (!peekPacket(packet, tick, epochMilliseconds())) {
      vTaskDelay(pdMS_TO_TICKS(100));
      continue;
    }
    if (packet.measuredEpochMs < startedAt) {
      removePacket(packet.sequence);
      continue;
    }
    char id[33];
    snprintf(id, sizeof(id), "%s-%lu", bootId, static_cast<unsigned long>(packet.sequence));
    const uint32_t age = millis() - packet.sampleTick;
    if (age > 10000) {
      removePacket(packet.sequence);
      continue;
    }
    const int status = post("/api/wokwi/readings", makeBody(packet, id, deviceId.c_str(), age), credential, reply);
    if ((status == 200 || status == 201) && strcmp(reply["readingId"] | "", id) == 0) {
      removePacket(packet.sequence);
      retry.reset();
      Serial.printf("Accepted %s (%d), pH %.2f, prediction %s\n", id, status, packet.values.sensor[0], reply["prediction"] | "unknown");
    } else if (status == 401) {
      Serial.printf("Upload rejected (HTTP 401): %s. Revalidating this run.\n", reply["error"] | "session validation failed");
      reconnecting = true;
      credential = "";
      retry.reset();
    } else if (status == 403) {
      Serial.println("Telemetry forbidden (HTTP 403). Check that the selected demo device is still eligible.");
      break;
    } else if (status == 400 || status == 409 || status == 413 || status == 422) {
      removePacket(packet.sequence);
      Serial.printf("Reading rejected (%d).\n", status);
    } else {
      retry.failed(millis());
      Serial.printf("Reading delivery failed (%d); retrying.\n", status);
    }
  }
  memset(proof, 0, sizeof(proof));
  tls.stop();
}

void networkWorker(void*) {
  runBrowserPairing();
  vTaskDelete(nullptr);
}
