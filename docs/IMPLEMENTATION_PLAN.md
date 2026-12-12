# AquaAlert 2.0 Implementation Plan

## Scope for the presentation

Demonstrate automatic quality monitoring for two or three clearly labeled demonstration village tanks, with one active device per tank, a permanent QR, bilingual mobile status, and one incident carried through worker assignment and Admin verification. Use the existing app and classifier as the starting point. Preserve the submitted report. Keep the new evaluation and prototype limitations in version 2 materials.

The demo must run without cloud access. Core success is a repeatable end-to-end flow from simulated telemetry to verified recovery in the local environment. A short remote deployment trial comes after the local flow is stable.

## Work sequence after approval

| Order | Phase and timebox | Deliverable and exit gate |
| --- | --- | --- |
| 0 | Phase 1 | Repository audit, schema and architecture proposal, deployment research and acceptance checklist. Approval gates the next step. |
| 1 | Phase 2 · day 1 | Create an isolated `codex/aquaalert-2` branch or attached worktree. Verify and preserve the working-tree env-example edit. Add a local seeded dataset and controlled Admin bootstrap, scoped roles and registry APIs for villages, tanks and devices. Verify scope restrictions, stable IDs, duplicate handling and archival without data loss. |
| 2 | Phase 3 · day 2 | Pin Python dependencies. Profile data and document provenance limitations. Implement one shared training/evaluation module and a notebook that calls it. Fit stratified models and publish a matching artifact and model card. Keep threshold fallback available. |
| 3 | Phase 4 · day 3 | Use a concise landing page with tank search, light Admin dashboard and accessible mobile layout. Reuse the existing charts, Leaflet, QR renderer and API helpers. Show real registry counts and recent incidents. One main chart at most. |
| 4 | Phase 5 · days 3–4 | Implement one authenticated ingestion contract and local MQTT integration, stable IDs, reporting intervals, a dedicated simulation screen, and a six-control Wokwi build. Verify wiring and normal, abnormal, offline and recovery scenarios. Keep HTTP ingestion as a transport option if it fits the timebox. |
| 5 | Phase 6 · days 4–5 | Add per-device incident deduplication, worker assignment, notes and verification. Publish bilingual tank details, map and durable QR labels. Implement filtered history and CSV. Rehearse the demo with one clean run starting from seeded state. |
| 6 | Phase 7 · day 6 | Run the limited Pages/Workers/Atlas compatibility checks, with a timeboxed decision as described in the deployment document. Keep production approval, price and secret-handling checks explicit. |
| 7 | Phase 8 · day 7 | Repeat the local rehearsal, finalize test evidence, presentation screenshots, demo runbook, and proposed hardware design specification. Fix demo-breaking defects before extending scope. |

Start Phase 2 with Admin bootstrap, role scopes and registry records before redesigning pages. Use a separate local database throughout implementation. Commit small verified increments. Back up only the existing tracked diff if a branch/worktree operation requires it. Keep secret-bearing ignored files out of Git, patches and screenshots. If using a worktree, retain the original checkout and carry forward the user-owned env-example edit intentionally.

## ML work

1. Identify the exact dataset and license, record its hash, units, missingness, duplicate policy, feature ranges and label provenance. Existing rows lack station/time metadata. Keep the received CSV untouched and treat the result as exploratory if field provenance remains unknown.
2. Reserve a stratified holdout before model selection and run stratified cross-validation on training data. With eight Good training examples in the current split, cap folds to a practical count and report support and variability. Use grouped or temporal splitting if a verified replacement dataset has site or time structure. Fit imputers, scalers and any resampling inside training folds only.
3. Compare threshold rules, Logistic Regression, Decision Tree and Random Forest. Test a small, declared grid for forest depth, leaves and class weighting. Pick candidates on Macro-F1 and per-class behavior on cross-validation. Score the selected candidates with a common holdout, show all class support and keep Random Forest as the primary prototype model.
4. Export model and metadata as a matched bundle containing feature order, training/data hashes, library versions, metrics, split IDs and class order. Report accuracy, balanced accuracy, precision, recall, F1, Macro-F1, confusion matrix, cross-validation results and global feature importance. Label rule messages independently of ML feature contributions. Investigate JavaScript export only after the Python baseline is reproducible.

## Wokwi and physical device

Obtain the old Wokwi link or exports. If unavailable, create a new simulation documented as version 2. Use ESP32 ADC1-compatible GPIOs for six adjustable analog controls with Wi-Fi enabled. Verify the selected board pinout, power and ground. Use LED status and optional I²C display or buzzer only if the circuit stays understandable. Add a mode control and demonstrate high turbidity, abnormal pH, high TDS, multiple violations, offline and recovery. Mark all Wokwi locations and data as simulated.

Prepare an architecture diagram and design specification for a future physical node, covering probe selection and calibration, controller, sampling placement, splash/weather protection, power, connectivity, visible status, maintenance and target installation at a rural village tank. Include a dated bill of materials if estimates can be sourced. Hardware manufacture, field performance and household water safety remain future verification.

## Scope decisions and dependencies

- **Presentation essentials:** role-scoped Admin/operator/worker flows, rural tank registry, live MQTT path or documented Wokwi substitute, six measured/simulated inputs, hybrid decisions, incident response and recovery, public QR, map, basic CSV and honest ML evidence.
- **Timeboxed extras:** historical anomaly scoring after adequate comparable readings, richer analytics and print views, optional dark mode, retry persistence on the device, refill simulation and edge inference benchmarking. Keep useful history and verify core reporting first.
- **External dependencies:** original Wokwi files, exact dataset citation, scoped staging Atlas connectivity, production URL and a phone on a reachable network for the final smoke test. Simulated records allow local work to proceed while access is being confirmed.
- **Go/no-go:** keep the local fallback as the primary live demonstration if the cloud spike, device simulation, or mobile connectivity cannot be rehearsed reliably. Changes to the submitted report, production data, hosting eligibility or paid services are outside the approved Phase 1 scope.
