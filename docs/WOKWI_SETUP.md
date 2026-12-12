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

## Verified free Wokwi CI rehearsal

The public project stays Serial-only. In the private CI rehearsal, the simulated ESP32 emits its own measurement packets over Serial. The local relay forwards those packets to the deployed API using HTTPS with certificate verification and a device credential kept on the origin computer. Synchronize the origin's Windows clock before a run. See the [Phase 7 report](PHASE_7_REPORT.md) for the seven HTTP 201 responses, verified Atlas records, and resolved maintenance incident. Direct ESP32 HTTPS remains pending after reproducible TLS handshake failures.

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
