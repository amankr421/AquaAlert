# AquaAlert 2.0 System Architecture

**Proposed design for Phase 2 and later**

AquaAlert monitors central village tanks for Gram Panchayat operators. Device telemetry drives detection and incident creation. Villagers can view the status of a specific tank and optionally submit feedback. The deployment continues to use React, Express, MongoDB Atlas, FastAPI, Random Forest, ESP32, MQTT, Socket.IO and Leaflet.

## Data flow

```mermaid
flowchart LR
    D["ESP32 or Wokwi"] -->|Local MQTT| B["Broker and Node subscriber"]
    D -.->|Optional authenticated HTTPS| I["Express ingestion"]
    S["Simulation Lab"] --> I
    B --> I
    I --> V["Device auth, validation and deduplication"]
    V --> H["Hybrid monitoring decision"]
    H <-->|Predict| M["FastAPI Random Forest"]
    H --> DB[("MongoDB / Atlas")]
    DB --> R["REST API and public tank projection"]
    R --> A["Admin, operator and maintenance views"]
    R --> C["Citizen tank page and QR"]
    H -->|Authenticated Socket.IO locally| A
```

The production topology is contingent on the [deployment investigation](DEPLOYMENT_FEASIBILITY.md). Local tests can run against MongoDB without network. Atlas remains the production datastore.

## Identity and persistence

| Collection | Identity and references | Proposed lifecycle and indexes |
| --- | --- | --- |
| Users | Existing user ID and email. Central Admin, Village Operator or Maintenance Worker. Operator scope by village. | Unique normalized email. Server-managed roles, bcrypt hashes, active flag, accountable bootstrap. |
| Villages | Generated village code, village name, block, district, state, Gram Panchayat, optional population, households and coordinates. | Unique code. Derive tanks from `tank.villageId`. Archive after active tanks are reassigned or archived. |
| Tanks | Immutable public code such as `AQ-001`, village reference, name, optional capacity, households, coordinates, advisory and demo flag. | Unique public code and index by village and archive state. The code and QR survive reassignment, renaming and new readings. Never recycle a retired code. |
| Devices | Unique device ID, tank reference, name, firmware version, mode, timing, last authenticated communication and last valid reading. | Enforce at most one active device per tank in the presentation scope. Store a credential verifier, never return it in API projections. Allow rotation and disablement. |
| Readings | Keep existing rows. New rows include device, tank, external reading ID, device time, server time, units/version, simulation origin, ML output, authoritative decision and reasons. | Unique partial index on device and external reading ID for new rows. Compound tank/time index. Stable last-valid-reading semantics handle out-of-order and retried data. |
| Alerts | Extend existing alerts into incidents using tank, device, type, severity, first/latest reading, timestamps, state, worker and resolution fields. | One active incident per device/type through an atomic upsert and unique partial index. Work history lives on the incident for the demo. Index assignee/state and tank/time. |
| Feedback | Existing fields remain readable. New entries get a tank reference, issue type, summary, reference code and optional contact only if a follow-up feature requires it. | Separate incident and feedback flows. Public return contains the reference, never the admin list. Use bounded pagination. |
| Model metadata and settings | Model version, feature order, provenance, metrics and thresholds. Configurable reporting and alert settings. | Keep model metadata versioned alongside the model artifact. Start with validated configuration and promote editable settings to MongoDB only when needed. |

Archive registry records and preserve references from readings, incidents and feedback. Add nullable fields and partial indexes first. A dry run should count valid, unmatched and ambiguous assignments. Backfill only explicitly mapped device IDs. Verify before/after counts on a staging copy, and keep legacy reads available until the transition is verified. No production migration is part of this phase.

## Access model and API

| Role | Permitted scope |
| --- | --- |
| Central Administrator | Registry and user management, all monitoring and reports, assignment and final resolution, Simulation Lab. |
| Village Operator | Assigned villages and their readings/alerts. Can record local maintenance needs in assigned villages. |
| Maintenance Worker | Assigned incidents, required tank details, investigation notes, submit for verification. |
| Public Citizen | Read public tank summaries without login and optionally submit rate-limited feedback. |
| Device | Write readings/heartbeat for its registered identity through a separately authenticated channel. |

Suggested routes are `/api/auth/login`, `/api/admin/users`, `/api/villages`, `/api/tanks`, `/api/devices`, `/api/ingest/readings`, `/api/readings`, `/api/alerts`, `/api/reports`, `/api/simulation`, `/api/model`, `/api/health` and `/api/public/tanks/:code`. Use explicit transition endpoints or validated transition actions for acknowledgement, assignment, investigation, verification and closure. Enforce scope in the database query and protect socket subscriptions. Keep public fields limited to station identity, measurements, freshness, advisory and general maintenance state. Use a distinct public feedback POST. Preserve legacy Admin callers while replacing existing routes behind the new UI.

## Telemetry and monitoring

Use a versioned payload with `readingId`, `deviceId`, `measuredAt`, `origin`, `mode` and `values`. Support origin values for physical devices, Wokwi and software simulation. Server registry and credentials determine which origins a sender may use. Reject invalid types, out-of-physical-range measurements, and inconsistent identity or timing. Use pH scale, NTU, °C, mg/L TDS, µS/cm EC, and mg/L DO. Keep experimental alarm thresholds separate from accepted physical ranges and agency guidance.

| Mode | Proposed initial sampling | Proposed initial reporting |
| --- | --- | --- |
| Demo | 5 seconds | 5 seconds, plus immediate state changes |
| Normal | 5 minutes | 1 hour routine, immediate abnormal/recovery |
| Critical | 1 minute | On change and every 5 minutes while active |

Separate communication freshness from measurement freshness. Derive stale and offline deadlines from the registered reporting interval and configurable grace, with `awaiting first reading` and `maintenance` as explicit states. A scheduled check catches silence even when no reading arrives. Use retry with backoff and a bounded buffer, reusing the original reading ID on every attempt. A replay must not create another reading or downgrade a more recent status.

## Decision and incident lifecycle

1. Authenticate against the device registry, validate measured values, and preserve server arrival time separately from device time.
2. Evaluate versioned thresholds, then invoke Random Forest. Hard threshold violations take precedence. After a minimum number of station-specific observations, calculate a simple historical anomaly score such as change from a rolling median. Keep optional anomaly detection inactive until it has enough comparable observations.
3. Record final status, threshold reasons, anomaly reasons, model output, model version and decision source separately. If FastAPI is unavailable, evaluate thresholds and label the result as fallback. Public labels are **normal sensor readings**, **attention required**, **data unavailable**, and **data outdated**. Laboratory testing is required for a potability verdict. [WHO guidance](https://www.who.int/publications/i/item/9789240121225)
4. Open or update the active incident for abnormal quality, offline device, recurrent invalid input, or unusual change. Only accepted identity can produce device-related incidents. Rate-limit invalid-data notices. Apply cooldown to notifications for each incident and allow escalation to raise severity immediately.
5. Use `Open → Acknowledged → Assigned → In Progress → Awaiting Verification → Resolved`. Record actor, timestamp and notes. An authorized administrator can verify against newer valid readings. Recovery updates the evidence without closing the incident automatically. Historical alerts remain queryable.

Commit related changes atomically where the deployment supports transactions. For local standalone MongoDB, design idempotent writes with a replay or reconciliation path and emit live updates after persistence. Neither repeated payloads nor process restarts should multiply incidents.

## Public URLs and presentation boundaries

Use `/public/tank/AQ-001` with an explicit production origin for printable QR labels. The public page offers English and Hindi, measurement units, timestamps, advisory, freshness and complaint confirmation. The local demo may use a local-browser URL or a tested LAN URL. Public phone access requires a phone-reachable host. Tank monitoring does not establish household tap performance or measured water savings.
