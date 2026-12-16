# 5–7 minute browser demonstration

**Project title** — AI-Based Smart Resource Monitoring & Conservation Platform

**Platform:** AquaAlert 2.0

## Before the audience arrives

- Open [API health](https://aquaalert-api.aman06052004.workers.dev/healthz) and wait for OK once. [Direct Render health](https://aquaalert-api.onrender.com/healthz) offers an origin check.
- Use standalone Google Chrome for the [saved Wokwi project](https://wokwi.com/projects/483285947992098817), which paired successfully with AQ-808. Open [AquaAlert](https://aquaalert.pages.dev/) and sign in through [Staff Login](https://aquaalert.pages.dev/login). Keep a separate Worker browser profile signed in with an authorized account.
- Use [AQ-808](https://aquaalert.pages.dev/public/tank/AQ-808) and the matching device `phase8-wokwi-1216` for the isolated Phase 8 attempt. For the previously verified example use [AQ-707](https://aquaalert.pages.dev/public/tank/AQ-707) and device `wokwi-phase7`. Choose one tank and keep the same tank throughout the demo. Check that the selected tank has an eligible Wokwi device and a worker available for assignment.
- Confirm an HTTPS pair, HTTP 201 telemetry and fresh citizen data once before presenting. Prepare the fallback if pairing retries or compilation stalls. Keep unrelated tabs and heavy applications closed if browser emulation slows.

## Live sequence

| Elapsed | Browser action |
| --- | --- |
| 0:00–0:55 | Open the homepage. Under **Staff Login**, show [Villages & tanks](https://aquaalert.pages.dev/admin/registry) and [IoT devices](https://aquaalert.pages.dev/admin/devices). Point out that the selected device is a Wokwi simulation. |
| 0:55–1:55 | In Wokwi click **Start the simulation**. Copy the one-time code from Serial Monitor. In the device row click **Pair Wokwi**, enter the code and choose **Approve pairing**. Look for **Paired** and **Accepted … (201)**. Codes last three minutes. |
| 1:55–2:55 | Show the selected tank in [Live monitoring](https://aquaalert.pages.dev/admin/live). At the default pH near 7.41, show fresh readings. Lower the pH slider to about 4.20 and wait for an accepted critical sample. Open [Alerts & maintenance](https://aquaalert.pages.dev/admin/alerts), then select the new pH incident for the chosen tank. |
| 2:55–4:25 | Click **Acknowledge**, select a worker and assign the incident. In the worker profile, open [Assigned tasks](https://aquaalert.pages.dev/staff/alerts), start maintenance, record corrective action and select **Submit for verification**. |
| 4:25–5:55 | Restore the pH slider near 7.41. Wait for fresh normal readings and return to the incident as Admin. Confirm **Criteria met**, add the verification note and select **Verify and resolve**. Keep the simulator running while reviewing the evidence. |
| 5:55–7:00 | Open the selected citizen tank URL. Show the tank ID, measurement time, provenance, maintenance update and Hindi/English control. Explain that laboratory testing is needed to establish drinking-water safety. Stop the Wokwi simulation. |

## Browser-only fallback

1. If Wokwi never prints a code or produces no accepted reading, state that the live simulation did not connect. Show the circuit, then use the public homepage’s **Interactive demo** slider to demonstrate how the pH thresholds work. Its displayed values are illustrative.
2. Open the [previous resolved pH workflow](https://aquaalert.pages.dev/admin/alerts/6b1e77dd01112b91256d6009) as Admin. Show its history and stored recovery evidence on AQ-707. Explain that the measurements are historical and check the public timestamp before describing freshness.
3. If the application is unavailable too, use prepared screenshots or the presentation and explain the sequence. A separate [CLI relay fallback](WOKWI_SETUP.md#run-the-verified-wokwi-demo) is available for a staffed technical recovery, outside the browser-only presentation path.

## Manual acceptance checklist

- [ ] In the [Admin dashboard](https://aquaalert.pages.dev/admin), select AQ-808 in **Latest sensor readings**. The Wokwi demo is configured to report every 5 seconds. On an accepted reading the device shows **Online** and updates **Last received**. Foreground dashboard polling runs every 5 seconds. Confirm that moving the pH knob changes the sensor card, classification and Recent alerts without refreshing.
- [ ] After the final accepted reading, allow 20 seconds for the device timeout plus up to one dashboard poll and network latency. Check for **Offline** and **Stored reading**, then refresh the page and confirm the state persists. Check that other device rows keep their own status. A registered device with no accepted reading shows **Waiting for data**.
- [ ] Pair AQ-808 in standalone Chrome. Record the first and last accepted timestamps and frame IDs from the same boot, at least 15 minutes apart. Check that timestamps continue to advance while switching between Wokwi and AquaAlert.
- [ ] Open [AQ-808 incident #0833e90](https://aquaalert.pages.dev/admin/alerts/6b22a73a2f45c2c340833e90). If it is still **In progress**, use the assigned Worker account to submit it. When it is **Awaiting verification**, return the pH knob near 7.41, wait for fresh normal readings and resolve as Admin after **Criteria met** appears. Confirm the resolved maintenance status and Wokwi label on the [AQ-808 citizen portal](https://aquaalert.pages.dev/public/tank/AQ-808).
- [ ] Stop Wokwi and confirm the latest measurement stops advancing. Allow the idle session to expire. Restart Wokwi, approve a new code for the same device and confirm fresh HTTP 201 readings under a new boot.
- [ ] Scan the [AQ-707 QR code](assets/aq-707-qr.svg) with the presentation phone. Confirm it opens the public AQ-707 record. Check the language toggle, expanded readings and timestamp.
- [ ] If Render has naturally been idle, time the first health request and a warm follow-up before starting Wokwi.

The demo timeout is separate from pairing expiry. For regular devices the timeout remains the configured reporting interval plus the greater of five seconds or a quarter of that interval. A configuration request or re-sent reading does not extend telemetry freshness.
