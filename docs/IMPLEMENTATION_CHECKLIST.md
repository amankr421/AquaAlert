# AquaAlert 2.0 Implementation Checklist

Checked items reflect verified work. Unchecked items remain open.

## Phase 1 baseline

- [x] Record checked-out commit and existing working-tree edit. Review code, dependencies, config keys, local runtime paths, and release configuration.
- [x] Verify existing Admin login and protected stats API, three simulator profiles, MQTT receipt, persistence, Socket.IO events, alert acknowledgement, history, CSV, and rule fallback.
- [x] Verify citizen status and complaint submission at a mobile viewport. Verify the frontend production build.
- [x] Recalculate model results and record dataset limits without replacing the served model.
- [x] Check for firmware and circuit assets. Record missing source artifacts and external tests.
- [x] Research current Cloudflare and Atlas compatibility. Prepare a safe implementation plan and proposed schema.

## Foundation and security

- [x] Establish `codex/aquaalert-2` and confirm the user's env-example change is preserved byte for byte.
- [x] Verify Admin, operator and worker login, rejected public registration, invalid password and inactive sessions, cross-village and unrelated worker denial, and scoped sockets.
- [x] Create, search and edit villages/tanks/devices, rotate device credentials, and enforce disable/archive rules. Verify immutable codes, duplicate rejection and retained historical readings.
- [x] Verify idempotent local bootstrap and demo seed. Test mixed old/new history, partial device assignment uniqueness and the read-only mapping report.
- [ ] Confirm missing configuration, credentials or required inputs fail visibly. Test feedback rate limiting, permitted origins, logs, absence of credential exposure, and consistent response/error contracts.

## Monitoring, ML and recovery

- [x] Phase 2 compatibility: verify local MQTT telemetry through the existing FastAPI model and private Socket.IO, plus a separate simulated ML outage and rules fallback. Verify assignment and legacy alert acknowledgement.

- [x] Phase 5: compile the six-input ESP32 sketch and run Wokwi circuit lint. Verify ADC mapping, mode defaults and shortened intervals, transition/recovery, manual debounce, buffer eviction and retry logic in native C++.
- [x] Phase 5: verify authenticated HTTPS through Node, FastAPI and isolated MongoDB to the Admin and citizen APIs. Verify invalid values and timestamps, rotation and revocation, origin and tank isolation, concurrent replay, stale/offline state, and late packets preserving current status. Verify rules fallback when FastAPI is unavailable.
- [x] Observe the ESP32 sketch running in browser Wokwi. The user's screenshot shows six simulated values and scheduled entries in the serial queue.
- [ ] Rehearse Wokwi LED/buzzer behavior, report timing, disconnect/reconnect and queued HTTPS delivery to an authorized endpoint. Verify a changed potentiometer reaches the dashboard. See the [Wokwi setup guide](WOKWI_SETUP.md).
- [x] Phase 6: verify one active sensor incident per tank and condition, persistent updates, critical escalation, idempotent concurrent replay, and independent connectivity state. Late readings stay in history without raising stale incidents.
- [x] Phase 6: verify Admin acknowledgement, assignment and reassignment, Worker investigation and corrective notes, submission, rejected stale/offline/fallback recovery, fresh evidence, authorized resolution, reopening and scoped notification read receipts.
- [x] Phase 3: execute EDA/training notebook, tune the Random Forest within training CV, verify frozen holdout metrics, export versioned model and matched card, and test versioned inference and rule overrides.
- [x] Phase 3: run the Python/Node ML checks, Phase 2 regression tests and frontend production build.
- [x] Phase 3: export compact JavaScript inference and verify Python label and probability parity on 462 inputs.
- [ ] Verify the original dataset's provenance or collect independently labelled field data. Measure Workers runtime CPU and deployment limits in Phase 7.

## UI, QR and reports

- [x] Phase 2 compatibility: verify stable public tank link, mobile viewport, stale/private data boundaries, not-found behavior, tank-linked feedback receipt and minimal worker view.

- [x] Phase 4: verify public landing and village/code search, role-aware login, mobile drawer, registry-backed dashboard counts, water quality and connectivity labels, and registered map markers.
- [x] Phase 4: verify village/tank create, edit and archive actions, device registration/edit/rotation/disable, tank detail tabs, live MQTT readings, alert acknowledgement and assignment, and role-scoped staff views.
- [x] Phase 4: verify English/Hindi citizen switching, tank-linked feedback receipt, invalid and archived tank states, QR PNG and canonical link, filtered analytics and CSV, reading history, the live model card and Simulation Lab controls.
- [x] Phase 4: inspect and capture all nine requested screens. Browser widths checked at 360, 390, 768, 1024 and 1440 pixels.
- [x] Phase 6: verify bilingual citizen maintenance status and abnormal parameter indicators, mobile Worker actions, separate warning and critical counts, critical map marker, feedback review and stable local tank URL and QR PNG across resolution.
- [ ] Verify production QR configuration, printing and scanning on a real phone in Phase 7.
- [x] Create the separate AquaAlert Pages project and deploy the HTTPS relay. Verify the private Cloudflare Tunnel reaches a temporary loopback origin.
- [x] Verify the hosted profile locally with an isolated MongoDB database, embedded model, CORS, authenticated telemetry and deduplication.
- [x] Provision the separate Atlas Free cluster, verify the Atlas-backed origin and publish the frontend. Verify hosted staff roles and persistence across an origin restart.
- [x] Verify actual ESP32 readings from Wokwi CI via a private authenticated HTTPS relay. Match the potentiometer change on the hosted dashboards and complete the resulting maintenance incident.
- [x] Verify Render Free Singapore independently of Windows. Test Atlas connectivity, HTTPS auth, six Wokwi uploads, embedded inference, recovery and idle startup. Switch the existing Worker after passing those checks and verify the public AQ-707 route. See [Render deployment](RENDER_DEPLOYMENT.md).
- [ ] Verify direct authenticated ESP32 HTTPS without a serial relay.
- [ ] Verify public portal across English/Hindi, normal/attention/stale/unavailable states, clear measurement units, advisory, mobile overflow and accessible status text. Verify successful complaint gives a reference without a protected read.
- [ ] Verify station/date filters, parameter trend, incident and reporting history and CSV counts directly against stored records. Confirm no simulated records are mistaken for physical records.
- [ ] Verify Simulation Lab controls require authorization, affect demonstration tanks only, and use the same validation and alert pipeline.

## Rehearsal and release

- [x] Run the Phase 2 backend integration suite and frontend production build. See the [Phase 2 verification report](PHASE_2_REPORT.md) for counts, evidence and unchecked deployment work.
- [x] Phase 4: run nine backend integration tests, four ML decision tests, the frontend production build and the local browser workflows against an isolated demo database.
- [x] Phase 5: run ten backend integration tests, four ML decision tests, the native firmware checks and the frontend production build.
- [x] Phase 6: run eleven backend integration tests, four ML decision tests, the frontend production build, local HTTPS and MQTT smoke checks, and the browser Admin → Worker → Admin workflow using verified test ingestion and the real FastAPI model. Remove temporary test records after verification.

- [ ] Rehearse landing → Admin → village/tank → Wokwi telemetry → abnormal reading → alert → worker assignment → QR → normal reading → worker submits → Admin verifies → incident history.
- [ ] Rehearse the local fallback with seeded records and the software simulator. Capture timestamps, screenshots and a genuine confusion matrix. Present hardware explicitly as a future device concept.
