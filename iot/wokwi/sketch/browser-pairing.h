#pragma once
#include <esp_random.h>

static_assert(sizeof(AQUA_DEVICE_TOKEN) == 1, "Browser pairing must never embed a device credential");

const char browserOrigin[] = "https://aquaalert-api.onrender.com";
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
  tls.setHandshakeTimeout(35);
  HTTPClient http;
  http.setReuse(true);
  http.setConnectTimeout(30000);
  http.setTimeout(25000);
  http.setFollowRedirects(HTTPC_DISABLE_FOLLOW_REDIRECTS);

  auto post = [&](const char* path, const String& body, const String& credential, JsonDocument& reply) {
    if (!http.begin(tls, String(browserOrigin) + path)) return -1;
    http.addHeader("Content-Type", "application/json");
    if (credential.length()) http.addHeader("Authorization", "Bearer " + credential);
    int status = http.POST(body);
    if (status >= 200 && status <= 599 && deserializeJson(reply, http.getString()) && status < 300) status = -1;
    http.end();
    return status;
  };

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(AQUA_WIFI_SSID, AQUA_WIFI_PASSWORD, AQUA_WIFI_CHANNEL);
  while (WiFi.status() != WL_CONNECTED) vTaskDelay(pdMS_TO_TICKS(200));
  configTime(0, 0, "pool.ntp.org", "time.cloudflare.com", "time.google.com");
  while (epochMilliseconds() < earliestValidEpochMs) vTaskDelay(pdMS_TO_TICKS(200));
  Serial.println("Connecting to AquaAlert for browser pairing...");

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
        Serial.printf("Pairing request unavailable (%d); retrying.\n", status);
      }
      const uint32_t wait = (status == 201 || status == 202) ? 6500 : status == 200 ? 250 : 9000;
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
