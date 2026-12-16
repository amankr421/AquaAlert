# 5–7 minute browser demonstration

**Project title** — AI-Based Smart Resource Monitoring & Conservation Platform

**Platform:** AquaAlert 2.0

## Before the audience arrives

- Open [API health](https://aquaalert-api.aman06052004.workers.dev/healthz) and wait for OK once. [Direct Render health](https://aquaalert-api.onrender.com/healthz) offers an origin check.
- Open [AquaAlert](https://aquaalert.pages.dev/), sign in through [Staff Login](https://aquaalert.pages.dev/login), and keep a separate Worker browser profile signed in. Use your authorized credentials. Keep the [Wokwi browser project](https://wokwi.com/projects/483285947992098817) open and check its build queue before the session.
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

## Phone check

Scan the [AQ-707 QR code](assets/aq-707-qr.svg) with the phone camera. Confirm it opens `https://aquaalert.pages.dev/public/tank/AQ-707` and shows AQ-707. Switch language, expand the readings and compare the visible measurement timestamp with the Admin view. The [public directory](https://aquaalert.pages.dev/public) provides the same tank record without a QR scan.
