# AquaAlert 2.0 Wokwi setup

The user demonstrated the firmware running in browser Wokwi with live Serial samples. The display was in Serial-only mode. Delivery to a hosted API and the end-to-end potentiometer change remain separate checks.

The [ESP32 project](../iot/wokwi/sketch) simulates six sensor inputs. Normal readings reflect operational thresholds. Drinking-water certification requires independent sampling and laboratory testing.

## Circuit

Use one ESP32 DevKit v1, six potentiometers, three LEDs, three 220 Ω resistors, one piezo buzzer and one normally open push button. All potentiometer VCC pins connect to 3.3 V, all returns share ESP32 ground, and each wiper connects to a separate ADC1 GPIO. The sketch maps the Wokwi 12-bit input (0–4095) linearly. These are simulation ranges.

| Input | ESP32 | Simulation range |
| --- | --- | --- |
| pH | GPIO32 | 0–14 |
| Turbidity | GPIO33 | 0–20 NTU |
| Temperature | GPIO34 | 0–50 °C |
| Total dissolved solids | GPIO35 | 0–2,000 ppm |
| Electrical conductivity | GPIO36 / VP | 0–3,000 µS/cm |
| Dissolved oxygen | GPIO39 / VN | 0–16 mg/L |

Green, yellow and red use GPIO18, GPIO19 and GPIO23 respectively. Each LED anode connects through a 220 Ω series resistor and its cathode returns to ground. Buzzer positive uses GPIO25 and negative connects to ground. The push button grounds GPIO27, which has an internal pull-up. Serial at 115200 baud provides the display. [Wokwi component references](https://docs.wokwi.com/diagram-format) · [Espressif ADC API](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/adc.html)

## Start with Serial

1. Open an [ESP32 Wokwi project](https://wokwi.com/projects/new/esp32). Replace its `sketch.ino` and `diagram.json` with the repo copies. Add `monitor.h`, `secrets.example.h` and `libraries.txt` with the same filenames. If using the Library Manager, add ArduinoJson and retain the checked-in pin to version 7.4.2.
2. Start the simulator. Serial should show the AquaAlert simulation banner, `Local mode demo — sample 5000 ms, report 5000 ms`, and lines with six values and a local status. It should also say `Serial-only demo` with the default example. No credential is needed for this rehearsal.
3. Start with the supplied knob settings. Turn pH towards the low end, turbidity above 5 NTU, and TDS above 1,000 ppm. Try them individually and together. Watch the indicators and `Queued ... (transition)` messages, then bring the knobs back to their starting positions to observe recovery. Press the button for a manual sample and report. A new local severity is confirmed with a second sample after 350 ms and uses a small recovery margin. Abnormality detection happens at the configured sample interval.

For an Arduino CLI build, use ESP32 Arduino core 2.0.17 and ArduinoJson 7.4.2, then run `arduino-cli compile --fqbn esp32:esp32:esp32 --output-dir build .` from `iot/wokwi/sketch`. The included `wokwi.toml` points to that build output.

## Connect an authorized demo device

1. Follow [local setup](LOCAL_SETUP.md) for MongoDB, Node and FastAPI. Use an active demonstration tank and a registry device whose allowed origin is **Wokwi**. The seed supplies `demo-device-b` for `AQ-002`. In **Admin → Devices**, rotate its credential and copy it when shown. Rotation invalidates the previous credential. **Disable** revokes access.
2. Copy `secrets.example.h` to ignored `secrets.h` for a private build. Set the device ID, token, HTTPS API origin with no trailing slash, and the site CA PEM. Firmware verifies the certificate and hostname. Keep credentials out of shared Wokwi projects, source control and serial logs.
3. Browser Wokwi runs remotely. Serial-only works without a server. Authenticated cloud-simulator testing requires a reachable HTTPS endpoint you have permission to use and a disposable demo credential. Use the existing local software simulator for the offline database-to-dashboard demo. Wokwi's Private IoT Gateway can reach `http://host.wokwi.internal:<port>` only with appropriate access. That optional path also requires the explicit firmware opt-in and isolated local demo mode in Node. [Wokwi networking](https://docs.wokwi.com/guides/esp32-wifi)
4. In an authorized connected run, look for `Authenticated configuration received` and `Accepted … (201)`. Delivery after a lost acknowledgement should return `200` for the same ID. In a controlled network rehearsal disconnect Wi-Fi, change a knob, reconnect, then inspect buffered delivery and measurement timestamps in Admin. Check `AQ-002` in the citizen portal for the newest measurement.

| Mode | Sample | Routine report |
| --- | ---: | ---: |
| Demo | 5 seconds | 5 seconds |
| Normal | 5 minutes | 1 hour |
| Critical | 1 minute | 5 minutes |

Admin device intervals are returned by the authenticated config endpoint. For a short rehearsal, set sample to 2 seconds and report to 6 seconds for Normal and Critical. Serial-only builds can use `AQUA_START_MODE`, `AQUA_SAMPLE_OVERRIDE_MS` and `AQUA_REPORT_OVERRIDE_MS`. All modes report confirmed changes and manual presses. Firmware local thresholds match `aquaalert-operational-v1`. Node makes the final classification using FastAPI and rules.

## Ingestion and recovery

- `GET /api/ingest/config?deviceId=...` and `POST /api/ingest/readings` require the device bearer credential over HTTPS. Node resolves the tank from the registry and validates six sensor values, device status, origin, packet metadata and UTC measurement time. A new packet returns `201`, identical replay returns `200`, and reusing an ID for altered content returns `409`.
- The 16-reading FIFO lives in RAM. It evicts the oldest entry on overflow and clears on restart. Retry backoff grows from 1 to 30 seconds. Firmware waits for NTP, reconstructs pre-sync measurement time from elapsed ticks, and keeps the timestamp and ID stable across retry. Node separately stores receipt time. It rejects new packets over seven days old or more than 60 seconds in the future. Late valid packets enter history without replacing newer measurements or triggering old alerts.
- Freshness uses the configured reporting interval plus the greater of 5 seconds or 25%. Authenticated contact and measurement age are tracked separately. The loopback MQTT and software simulator use their existing isolated demo transport.
- For a private HTTPS reverse proxy, `TELEMETRY_TRUST_PROXY_IP` identifies its single trusted source IP. The proxy must overwrite forwarded headers and the Node port must remain private. Existing production setups with MongoDB auto-indexing disabled must add the new reading indexes before enabling ingestion.

## Hosted HTTPS rehearsal

Use a disposable registry device with allowed origin **Wokwi** on a demonstration tank. Rotate its token in **Admin → IoT devices**, then use this `secrets.h` template in a private firmware build. This is the only source file to add or update in the working Wokwi project. Keep the verified CA certificate and hostname check active. Do not publish the credential or the configured build.

The relay's hostname was verified over TLS with [ISRG Root X1](https://letsencrypt.org/certs/isrgrootx1.pem) as the only trusted root. Paste the entire PEM from that link into the raw string below. Start transmitting once the relay's `/healthz` reports `{"status":"ok"}` and the hosted device is registered.

```cpp
#pragma once
#define AQUA_WIFI_SSID "Wokwi-GUEST"
#define AQUA_WIFI_PASSWORD ""
#define AQUA_WIFI_CHANNEL 6
#define AQUA_DEVICE_ID "YOUR_REGISTERED_WOKWI_DEVICE_ID"
#define AQUA_DEVICE_TOKEN "YOUR_DISPOSABLE_DEVICE_TOKEN"
#define AQUA_API_ORIGIN "https://aquaalert-api.aman06052004.workers.dev"
static constexpr char aquaCaCertPem[] = R"PEM(-----BEGIN CERTIFICATE-----
REPLACE_WITH_THE_VERIFIED_API_ISSUING_ROOT_CA_PEM
-----END CERTIFICATE-----
)PEM";
#define AQUA_CA_CERT aquaCaCertPem
#define AQUA_ALLOW_PRIVATE_HTTP 0
#define AQUA_START_MODE Mode::Demo
#define AQUA_SAMPLE_OVERRIDE_MS 0
#define AQUA_REPORT_OVERRIDE_MS 0
```

1. Start the simulation in Demo mode. Wait for authenticated configuration, then `Accepted … (201)`. Match all six readings, device ID, measurement time, origin and prediction source in monitoring. The citizen portal should identify Wokwi simulation.
2. Turn pH below 6, confirm the new value and critical incident, then acknowledge it and assign a worker. Start work, record a corrective action, and submit it for verification.
3. Restore all knobs to normal. Verify a fresh Random Forest decision and resolve in Admin. Confirm the same QR link shows the new public maintenance status. Disable the test device or rotate its credential afterward.

## Browser networking investigation (13 December 2026)

The [existing browser project](https://wokwi.com/projects/483009889059051521) ran on Wokwi's Public IoT Gateway. Its Serial Monitor showed the six potentiometer measurements, a pH change from 7.41 to 4.20, the firmware's critical state, and a return to normal at 7.41. It reported Serial-only mode. The [AQ-004 public feed](https://aquaalert.pages.dev/public/tank/AQ-004) kept the same last measurement timestamp (`2026-12-12T20:27:17.515Z`). A read-only Atlas query found zero of the four queued browser reading IDs.

| Browser probe | Observed result |
| --- | --- |
| Worker HTTPS with ISRG roots | NTP, DNS and TCP/443 passed. TLS returned Mbed TLS `-29312` (EOF). The packet capture shows the server's handshake data at 0.89 simulated seconds after SYN, a peer FIN at 15.36 seconds, and the client's key exchange at 25.91 seconds. The capture establishes the order of events. The gateway and edge do not identify which component initiated the closure. |
| Render HTTPS with public roots | ISRG X1 alone failed certificate validation (`-9984`). A reference client found WE1 issued by Google Trust Services Root R4. Adding R4 changed the error to TLS EOF after 16.81 simulated seconds. |
| Render HTTPS anchored at WE1 | Using the verified issuing intermediate as the probe's trust anchor, with hostname validation enabled, completed TLS in 10.89 simulated seconds. `GET /healthz` returned HTTP 200. Issuer rotation can require a firmware trust update. A separate direct API probe confirmed HTTP 403 without the private Worker relay key. |
| MQTT over TLS | The browser ESP32 established certificate-verified TLS to `broker.emqx.io:8883` in 4.97 simulated seconds and received successful MQTT CONNACK. The public control used no credentials and published no data. A private EMQX Serverless broker with a zero spend cap, device-specific publisher permissions and an authenticated HTTPS webhook is a candidate for a separate rehearsal. |
| Browser Stop and Start | An unsaved probe wrote a harmless NVS boot counter. Both runs read `0` and reported writing four bytes. The tested browser run discarded the marker across Stop → Start. |

These tests led to direct Render HTTPS with a short-lived device session approved by an administrator. The Wokwi Community plan provides public project files and a shared gateway. The paid private gateway runs on the demonstrator's computer. The browser pairing workflow below runs on the Community plan. [Wokwi plan limits](https://wokwi.com/pricing) · [Wokwi networking](https://docs.wokwi.com/guides/esp32-wifi)

## Browser pairing mode

The [saved browser rehearsal](https://wokwi.com/projects/483285947992098817) contains the six-potentiometer circuit and credential-free firmware. It connects directly to Render and checks the hostname and certificate. For a new sketch from the repository, enable `AQUA_BROWSER_PAIRING` and leave `AQUA_DEVICE_TOKEN` empty. The independent CLI build can still enable `AQUA_SERIAL_RELAY`.

1. Open [API health](https://aquaalert-api.aman06052004.workers.dev/healthz) to wake Render Free. In [AquaAlert Admin](https://aquaalert.pages.dev/admin/devices), open **IoT devices**. For the rehearsal, use `wokwi-phase7` on **AQ-707**. Any selected device must be an active Wokwi demo device in Demo mode, with 5-second sampling and reporting and an active demo tank.
2. Start the Wokwi simulation. Copy the code from its Serial Monitor into **Pair Wokwi → Approve pairing** for that device within three minutes. The ESP32 keeps its proof and issued credential in volatile memory. Only the one-time code is printed.
3. Wait for `Paired` and `Accepted … (201)`. Open [AQ-707](https://aquaalert.pages.dev/public/tank/AQ-707) or the selected tank in Admin. Lower the pH knob to about 4.20, inspect the critical incident, then restore pH to about 7.41. Use fresh readings to verify recovery through the existing maintenance workflow.
4. Click **Stop** in Wokwi to end uploads. Start again for a new pairing code. The telemetry credential expires after 90 seconds without an accepted packet. If the same approved run resumes, the simulator proves possession of its original in-memory secret and obtains a fresh credential. The 45-minute approval limit still applies. **Pair Wokwi → Disconnect Wokwi** revokes the approval immediately.

The Render ingress only exposes three exact browser POST routes. Registration and claim are rate limited. Approval and disconnect require the existing staff authentication, the Admin role and the existing Worker-to-Render hop. An approved code cannot be reused. A simulation must prove possession of its independently generated secret before receiving a device-scoped credential. The recipient device and demo provenance are checked again when readings arrive. Pairing requests use a MongoDB TTL index. Existing telemetry, physical device credentials and the CLI relay retain their original routes.

The hosted AQ-707 rehearsal verified HTTP 201 in three browser runs, a new code after Stop → Start, automatic activity on the existing critical pH incident, and live Admin readings. The stored critical frame `beef0488b93491b7-23` had pH 4.20. Random Forest v2.0.0 predicted Moderate, and the threshold override applied Poor. The assigned demo worker submitted corrective work. The stored recovery frame `1bd83172b751da73-19` had pH 7.41 and a Good model decision. Admin resolved the incident after reviewing the fresh recovery evidence. The hosted citizen feed reported `condition_resolved` with Wokwi provenance. A paused run was rejected after the idle limit and the separate disconnect check immediately revoked an active session. The original AQ-004 project and device were kept outside this rehearsal.

The stability rehearsal received 126 browser frames from one boot over 10 minutes 35 seconds according to stored server timestamps. The largest gap was 9.71 seconds, including switches between Wokwi and Admin. Five readings at pH 4.20 produced a new critical incident. Readings at pH 7.41 used Random Forest v2.0.0 and supported recovery and resolution. After a 109-second browser pause, Render logged `idle_expired` and `resumed`. The same running simulator resumed HTTP 201 without another admin pairing. The stored feed had no additional readings 31 seconds after Stop.

The AQ-005 investigation found that the accepted critical frame's original Wokwi clock trailed storage by about 62 seconds. The old live gate for five-second reporting skipped readings older than 10 seconds, so it stored the prediction and skipped incident generation. The updated browser sketch sends sample age relative to the simulator's monotonic clock. Render subtracts that bounded age from receipt time and stores the original simulator timestamp separately. Browser samples queued for more than 10 simulated seconds are dropped. Demo-mode Wokwi monitoring tolerates up to 20 seconds between updates. Physical and legacy ingestion retain their timestamps. Reload the [browser pairing project](https://wokwi.com/projects/483285947992098817) before starting a new run to load the updated sketch.

On AQ-005, the six browser potentiometers produced HTTP 201 at both normal and maximum settings. The hosted application recorded three critical incidents for pH, turbidity and TDS, and one warning for conductivity. Five abnormal frames were grouped per condition. The hosted pH incident audit shows acknowledgement, worker corrective action and submission, and administrator resolution with a fresh Random Forest recovery reading. Recovery for each other incident must also be verified while the assigned device is online with fresh readings.

## Verified free Wokwi CI rehearsal

In the private CI rehearsal, the simulated ESP32 emits measurement packets over Serial. The local relay forwards them to the deployed API using certificate-verified HTTPS and a device credential kept on the demonstration computer. Synchronize Windows time before a run. See the [Phase 7 report](PHASE_7_REPORT.md) for the relay's HTTP 201 responses, verified Atlas records, and resolved maintenance incident.

## Run the verified Wokwi demo

On the Windows computer with the private Wokwi build, open [API health](https://aquaalert-api.aman06052004.workers.dev/healthz) and wait for `{"status":"ok"}` before starting Wokwi. The computer runs the demo relay. The Render backend runs separately. In PowerShell, use the existing encrypted CLI authorization and private demo build.

```powershell
$demo = Join-Path $env:LOCALAPPDATA 'AquaAlert/Hosted/Wokwi'
$ciToken = Import-Clixml (Join-Path $demo 'wokwi-ci-token.clixml')
$env:WOKWI_CLI_TOKEN = [System.Net.NetworkCredential]::new('', $ciToken).Password
try {
  node (Join-Path $demo 'Forward-WokwiSerial.cjs') critical.yaml
} finally {
  Remove-Item Env:WOKWI_CLI_TOKEN -ErrorAction SilentlyContinue
}
```

Open [AQ-707](https://aquaalert.pages.dev/public/tank/AQ-707) and the Admin alerts page. After assigning the alert, recording corrective work and submitting it, repeat the command with `recovery.yaml` and verify the fresh readings before resolving.

To rebuild from a checkout, copy the sketch directory to a private location and create `secrets.h` from `secrets.example.h`. Set `AQUA_DEVICE_ID` to a registered Wokwi demonstration device and add `#define AQUA_SERIAL_RELAY 1`. Leave the firmware token empty. Compile with the Arduino command above from that sketch directory. Provide `WOKWI_CLI_TOKEN` and `AQUA_DEVICE_TOKEN` through private environment variables, set `AQUA_API_ORIGIN` and `AQUA_DEVICE_ID`, and run from the repository root:

```powershell
node iot/wokwi/relay.cjs C:/path/to/private/sketch iot/wokwi/scenarios/critical.yaml
node iot/wokwi/relay.cjs C:/path/to/private/sketch iot/wokwi/scenarios/recovery.yaml
```

Set `WOKWI_CLI` to the CLI executable path if it is outside PATH. Clear both token variables after the run. The firmware and relay perform different parts of the test. The ESP32 samples the six inputs in Wokwi, and the host process authenticates the HTTPS POST.
