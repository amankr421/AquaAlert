#pragma once

// Copy to secrets.h for a local build. Keep secrets.h private.
#define AQUA_WIFI_SSID "Wokwi-GUEST"
#define AQUA_WIFI_PASSWORD ""
#define AQUA_WIFI_CHANNEL 6
#define AQUA_DEVICE_ID "demo-device-b"
#define AQUA_DEVICE_TOKEN ""
// Use an HTTPS origin and the certificate authority PEM for that origin.
#define AQUA_API_ORIGIN ""
#define AQUA_CA_CERT ""
// Opt in only with the isolated Private Wokwi Gateway and a disposable demo credential.
#define AQUA_ALLOW_PRIVATE_HTTP 0
#define AQUA_START_MODE Mode::Demo
// Optional short LOCAL intervals for timing rehearsals without a server configuration.
#define AQUA_SAMPLE_OVERRIDE_MS 0
#define AQUA_REPORT_OVERRIDE_MS 0
