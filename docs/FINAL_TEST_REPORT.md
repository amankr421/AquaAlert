# AquaAlert 2.0 Phase 8 test report

**16 December 2026, IST.** The hosted application and the automated regression suite passed the checks below. The fresh browser-only Wokwi rehearsal did not complete pairing, so Phase 8 is **open** and the browser fallback should be ready for the presentation.

## Phase 8 task status

| Task | Status | Evidence |
| --- | --- | --- |
| 1. Final project audit | Passed | Reviewed the hosted redesign, IoT pairing and new public/staff entry points. The System & model panel incorrectly described hosted inference as FastAPI and hosted transport as MQTT and Socket.IO. Updated the labels to reflect HTTPS, the embedded model and polling, with local labels retained. |
| 2. Hosted end-to-end workflow | Failed | A signed-in Admin created labelled village `P8-QA-1216`, tank AQ-808 and Wokwi demo device `phase8-wokwi-1216`. Wokwi stopped before pairing. No Phase 8 ESP32 reading reached the new tank, so live RF, critical alert, worker action and verified resolution for this new tank remain unconfirmed. The isolated backend end-to-end regression passed. |
| 3. Browser-only Wokwi stability | Failed | Start, compile, Wi-Fi, two different boots and Stop were observed. The original firmware returned HTTP client error `-1`; a temporary unsaved diagnostic captured Mbed TLS `-29312` (EOF). A standard TLS client verified the same Render host with issuer WE1. This establishes a connection ending before the emulator received a pairing response; it does not locate which component closed it. No new 15-minute run, live interruption recovery, disconnect or expiry proof was obtained. |
| 4. Citizen portal and QR | Pending Manual Verification | Hosted AQ-707 displayed six expanded historical readings, timestamps, stale status and Wokwi provenance. Hindi and English toggled. AQ-808 showed unavailable before its first measurement. Labelled feedback was accepted and displayed a reference ID. The canonical URL and unknown-tank HTTP 404 passed. Physical phone scan is pending. |
| 5. ML final verification | Passed | Eight Python tests passed. This covers the 450 dataset rows and 12 threshold-boundary comparison inputs against the JavaScript export used by Render. Hosted model metadata showed `rf-v2.0.0` and Macro F1 `0.553`. Threshold precedence, strong model decisions, fallback and recovery evidence passed locally. Live inference on new AQ-808 telemetry is covered by the failed workflow above. |
| 6. Security and access control | Passed | Automated role scopes, JWT invalidation, password administration, rate limits, validation, device isolation, pairing and public field projection passed. Hosted missing authorization was rejected by the gateway (401) and direct Render protected route (403). A malformed pairing proof received 400. CORS returned the Pages origin. The Atlas CLI returned three access-list entries for AquaAlert, with zero unrestricted IPv4 entries. Gitleaks found zero matches in branch history and the staged release. |
| 7. Performance and free hosting | Passed | Build, API health and the current Render Free service were checked. Reviewed visible-tab polling, bounded public requests, measurement ordering/indexes and five-second demo mode. Preserved existing request rates. A controlled cold-start retest is pending a natural idle window; the earlier 18.7 s result is historical. |
| 8. Proposed hardware | Passed | Diagram, installation/calibration plan and independent sum of all 12 presentation items are in the [hardware guide](HARDWARE_IMPLEMENTATION.md). The estimate totals ₹39,570. Physical validation is future work. |
| 9. Repository and documentation | Passed | README and all seven Phase 8 guides added or updated. The public QR asset is included. Source remains on the development branch. |
| 10. Presentation runbook | Passed | [5–7 minute demonstration](DEMO_RUNBOOK.md) includes exact URLs, preparation, click sequence and a browser-only historical fallback. The complete timed live delivery remains subject to pairing. |
| 11. Final tests and deployment | Passed | 21 backend tests, eight Python tests and production frontend build passed. Hosted citizen no-overflow checks passed at 320, 390, 768 and 1440 px. Deployed and verified the staff architecture labels on [Pages release 512418b0](https://512418b0.aquaalert.pages.dev/). The release was built from [ea6b450](https://github.com/amankr421/AquaAlert/commit/ea6b450). Live ESP32 acceptance is tracked under tasks 2–3. |
| 12. Final completion report | Passed | This report and the [handover index](PROJECT_HANDOVER.md) record evidence, limitations and outstanding checks. |

## Hosted observations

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

- Verify a fresh HTTP 201 pair in the presentation browser. If it fails, use the QR and historical workflow in the runbook and call the readings historical.
- If pairing succeeds, record 15 minutes of accepted frames with first and last server timestamps. Complete one fresh critical-to-resolved workflow on AQ-808 and verify session stop, expiry, reconnect and device isolation.
- Scan the QR with the presentation phone and check the public tank code. Retest a naturally cold Render start if available before the talk.
