# AquaAlert 2.0 Phase 2 Verification Report

**Development branch** `codex/aquaalert-2`

**Local preview** [AquaAlert](http://127.0.0.1:5176/) · [Public tank AQ-002](http://127.0.0.1:5176/public/tank/AQ-002)

**Local API** [Express](http://127.0.0.1:5005/)

Phase 2 adds the rural village, tank and device registry, privileged account bootstrap, staff role enforcement, worker assignment links and a restricted public tank API. It keeps the previous React Admin dashboard and its monitoring flow. The compatibility UI updates include the authenticated socket, a minimal staff page, stable tank QR links, unavailable/stale citizen states and a tank-linked feedback receipt. Details are in the [API reference](API_REFERENCE.md), [database schema](DATABASE_SCHEMA.md) and [local setup](LOCAL_SETUP.md).

The existing `backend/.env.example` modification was preserved byte for byte. Phase 1 docs were carried into this branch. No legacy records were changed as part of a migration. Tests and the demo used distinct loopback databases. The academic report, model artifact and training code were preserved.

## Executed verification

| Verification | Result |
| --- | --- |
| Node backend integration suite against isolated MongoDB | **8 passed, 0 failed, 0 skipped.** Tests cover startup configuration, login/invalid credentials, inactive-account revocation, role restrictions, registry, duplicate and invalid refs, archival, credential rotation, permanent codes, stale/private public data, scoped sockets and worker assignments, index presence, legacy dry run and rate limiting. |
| Existing pipeline against real loopback broker and FastAPI | Synthetic MQTT input for the registered AQ-002 device was classified `Poor` with `source: ml` by the existing 300-tree forest. The reading reached MongoDB and the authenticated socket. Alert assignment, worker read access, acknowledgement, stats and CSV passed. Local CLI bootstrap and two seed runs completed. |
| Explicit ML outage test | The automated suite used an unreachable ML endpoint and verified readings, alerts and socket delivery through the rules fallback. |
| Browser smoke | Staff login, Admin dashboard, stable AQ-002 QR link, mobile citizen detail at a 390 px viewport with no horizontal overflow, tank-specific complaint receipt, unknown legacy device error, and the assigned worker view all passed. The QR was verified as a browser link. |
| Frontend production build and source checks | Vite production build passed. Backend JavaScript syntax and Git whitespace checks passed. |

During testing, a scope filter for worker tank detail was found to be overwritten by the requested record ID. The corrected lookup intersects both conditions. The regression suite verifies authorized and unrelated tank requests both before and after assignment.

## Limits and next phase

- Full authenticated sensor transport, retry/deduplication, field calibration and Wokwi firmware verification are Phase 5. Phase 2 only starts the unauthenticated legacy MQTT subscriber with explicit loopback demo settings. Registered demo readings are labelled simulated.
- Worker assignment is implemented. Full maintenance transitions and durable per-tank incident deduplication are Phase 6. The legacy alert cooldown still operates at process level. The minimal UI does not implement administrative registry edit screens or the bilingual citizen redesign.
- Production Atlas, deployment, public phone QR scanning, email delivery and Docker end-to-end startup were not exercised. Phase 7 needs a staging secret and access review, the planned index rollout, a stable public origin and an approved phone test.
- **Recommended Phase 3 work after approval:** identify the CSV's provenance, pin the ML environment, run a common-split baseline and Random Forest comparison, and export the model with its matching model card.
