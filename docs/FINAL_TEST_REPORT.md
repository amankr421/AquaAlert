# AquaAlert 2.0 Phase 8 test report

**16 December 2026, IST.** Standalone Chrome completed browser-only pairing and sent normal and critical readings to hosted AQ-808. Phase 8 remains **open** for the sustained telemetry, recovery, restart and phone QR checks.

## Phase 8 task status

| Task | Status | Evidence |
| --- | --- | --- |
| 1. Final project audit | Passed | Reviewed the hosted redesign, IoT pairing and new public/staff entry points. The System & model panel incorrectly described hosted inference as FastAPI and hosted transport as MQTT and Socket.IO. Updated the labels to reflect HTTPS, the embedded model and polling, with local labels retained. |
| 2. Hosted end-to-end workflow | Partially verified | Standalone Chrome paired `phase8-wokwi-1216` on AQ-808. Actual Wokwi telemetry automatically opened a critical pH incident. An Admin acknowledged and assigned it to Wokwi QA Maintenance. Worker start and both notes were confirmed. Submission, fresh recovery, Admin resolution and public resolved status are pending. |
| 3. Browser-only Wokwi stability | Partially verified | The saved sketch paired in standalone Chrome and sent repeated HTTP 201 readings directly to Render. The in-app browser separately reported a Public Gateway WebSocket failure before TLS. The earlier Mbed TLS EOF remains unattributed. A 15-minute run, stop/restart, expiry and reconnection are pending manual verification. |
| 4. Citizen portal and QR | Pending manual verification | Hosted AQ-707 displayed historical Wokwi readings and both language options. Labelled feedback returned a reference ID. The canonical URL and unknown-tank HTTP 404 passed. AQ-808’s public API returned all six stored Wokwi readings and `investigation_pending`. A phone QR scan and AQ-808 public resolved status are pending. |
| 5. ML final verification | Passed | Eight Python tests passed, covering the 450 dataset rows and 12 threshold-boundary comparison inputs against the JavaScript export used by Render. Hosted model metadata showed `rf-v2.0.0` and Macro F1 `0.553`. The AQ-808 incident showed Random Forest `Moderate` and an operational `Poor` override at pH 0.00. |
| 6. Security and access control | Passed | Automated role scopes, JWT invalidation, password administration, rate limits, validation, device isolation, pairing and public field projection passed. Hosted missing authorization was rejected by the gateway (401) and direct Render protected route (403). A malformed pairing proof received 400. CORS returned the Pages origin. The Atlas CLI returned three access-list entries for AquaAlert, with zero unrestricted IPv4 entries. Gitleaks found zero matches in branch history and the staged release. |
| 7. Performance and free hosting | Passed | Build, API health and the current Render Free service were checked. Reviewed visible-tab polling, bounded public requests, measurement ordering/indexes and five-second demo mode. Preserved existing request rates. A controlled cold-start retest is pending a natural idle window; the earlier 18.7 s result is historical. |
| 8. Proposed hardware | Passed | Diagram, installation/calibration plan and independent sum of all 12 presentation items are in the [hardware guide](HARDWARE_IMPLEMENTATION.md). The estimate totals ₹39,570. Physical validation is future work. |
| 9. Repository and documentation | Passed | README and all seven Phase 8 guides added or updated. The public QR asset is included. Source remains on the development branch. |
| 10. Presentation runbook | Passed | The [browser demonstration](DEMO_RUNBOOK.md) covers standalone Chrome, the live sequence, remaining manual checks and a browser-only historical fallback. |
| 11. Final tests and deployment | Passed | 21 backend tests, eight Python tests and production frontend build passed. Hosted citizen no-overflow checks passed at 320, 390, 768 and 1440 px. Deployed and verified the staff architecture labels on [Pages release 512418b0](https://512418b0.aquaalert.pages.dev/). The release was built from [ea6b450](https://github.com/amankr421/AquaAlert/commit/ea6b450). Live ESP32 acceptance is tracked under tasks 2–3. |
| 12. Final completion report | Passed | This report and the [handover index](PROJECT_HANDOVER.md) record evidence, limitations and outstanding checks. |

## Hosted observations

- The saved Wokwi sketch in standalone Chrome received HTTP 201 at pH 7.41 (`Good`) for consecutive frames 23–30 of one boot. Moving the actual Wokwi pH knob to 0.00 produced HTTP 201 on frame 31 (`Poor`) and opened [incident #0833e90](https://aquaalert.pages.dev/admin/alerts/6b22a73a2f45c2c340833e90). The public API returned a matching critical reading received at `2026-12-16T15:00:20.768Z`, with the source labelled `wokwi`.
- The assigned worker started maintenance and saved investigation and corrective-action notes. The submission request timed out client-side. Check the saved incident state before retrying.
- A separate client verified the Render TLS 1.2 connection with hostname verification and issuer WE1. The earlier ESP32 diagnostic saw EOF before a pairing response. Two later in-app browser boots reported failure to reach `wss://netwi.wokwi.com/` before TLS. Standalone Chrome succeeded with the existing public sketch. The repository diagnostics compiled under Arduino-ESP32 3.3.12 and add DNS, NTP, TLS and HTTP logging plus capped retry backoff. The successful public run used the original saved sketch.
- The gateway and Render health endpoints returned HTTP 200. The Pages root, login and canonical AQ-808 path returned HTTP 200. The directory emitted the new tank as demonstration data. One initial unauthenticated gateway check returned a transient 503. A repeat returned the expected 401.
- Hosted AQ-707 still shows the earlier resolved pH workflow from 13 December. Its timeline contains worker submission, fresh Random Forest recovery evidence and Admin resolution. This is recorded evidence from the earlier run. [Historical incident](https://aquaalert.pages.dev/admin/alerts/6b1e77dd01112b91256d6009)
- The earlier Phase 7 browser rehearsal ran for 10 minutes 35 seconds and captured 126 frames. Firmware sample age is now measured monotonically for freshness. This historical run does not satisfy the Phase 8 requirement for a new 15-minute capture. [Earlier Wokwi evidence](WOKWI_SETUP.md#browser-pairing-mode)

## Replay the automated checks

Run from the appropriate subdirectory, using an isolated loopback MongoDB matching the test guard. The regression suite intentionally exercises rule fallback when FastAPI is unavailable. The separate Python tests load the versioned model and compare the deployed export; the legacy pickle check emitted a scikit-learn version warning.

```powershell
# backend, after provisioning a loopback test database
node --test --test-concurrency=1 test/*.test.cjs
# ml-service, with pinned dependencies
python -m unittest -v test_ml
# frontend, using the approved public production variables for a release
npm.cmd run build
```

## Before presenting

- Use standalone Chrome. Follow the [manual acceptance checklist](DEMO_RUNBOOK.md#manual-acceptance-checklist) for the 15-minute capture, recovery and resolution, stop/restart and phone QR scan. Time a naturally cold Render start if an idle window is available.
