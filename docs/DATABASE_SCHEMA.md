# AquaAlert 2.0 Phase 2 Database Schema

MongoDB collection names use Mongoose defaults. New refs on existing schemas are nullable. Existing paths such as `device_id` and `acknowledged` are preserved.

| Collection | Phase 2 changes and key constraints |
| --- | --- |
| `villages` | New. Unique immutable `code`, identity/address fields, optional population and households, coordinates, assigned operator, demo and archive status. Indexes by operator/status and status/state/district. |
| `tanks` | New. Unique immutable `AQ-...` `code`, required village ref, optional capacity and connected households, coordinates and advisory, demo/archive status. Index by village/status. |
| `devices` | New. Unique immutable `deviceId`, optional tank ref, firmware, allowed origin, mode and intervals, demo and maintenance flags, and disabled status. A partial unique index prevents two active devices on the same assigned tank. Credential verifier is excluded from normal queries. |
| `users` | Extended. Existing bcrypt password and unique email, with hidden password and auth-version selection. Roles support Admin, Operator and Worker. Legacy Citizen is retained. Active and demo flags are additive. Legacy staff records lacking the active flag are treated as active. |
| `readings` | Extended with device ref, tank ref and village snapshot. Partial tank/time and village/time indexes leave old rows queryable. Existing six values and stored source remain available. |
| `alerts` | Extended with tank/village snapshots and assigned worker. Partial worker/time index. Old alerts retain acknowledgement/history and can remain unlinked. |
| `feedbacks` | Extended with optional tank and village refs, with partial tank/time index. A tank-specific submission derives both IDs from the registry. |

## Lifecycle rules

- `Village → Tank → Device` forms the current registry. Reading and alert references preserve the association at ingest. Moving a device resets its communication and measurement timestamps. Ops scope for existing telemetry uses the village snapshot, while device registry scope uses its current tank. An assigned worker can read the linked incident and limited tank details.
- Archive or move active tanks before archiving a village. Disable or move active devices before archiving a tank. The service preserves records and codes after archival. Cross-collection checks are serialized in the single API process. A multi-instance rollout needs transactional enforcement or a coordination strategy before enabling registry writes.
- One-time credentials contain 256 random bits. Storage contains only a SHA-256 verifier of the generated secret. Human passwords use bcrypt. `lastAuthenticatedCommunicationAt` is reserved for Phase 5 authenticated ingestion. Phase 2 software/Wokwi data update local demo communication and measurement timestamps only.
- Default sample/report intervals are demo 5s/5s, normal 300s/3600s and critical 60s/300s. After twice the report interval, missing communication indicates offline; recent communication with outdated measurements indicates stale. Awaiting, maintenance and disabled are distinct states.

## Legacy reconciliation

`npm run report:legacy` opens only a loopback development/test database with automatic index/collection creation disabled. It counts linked readings, exact-ID candidates, ambiguous/unmatched readings and alerts/feedback without tank refs. An exact current device ID is only a candidate. A reassigned device cannot prove where historical readings originated. Anonymous simulator IDs are never guessed. The report does no backfill.

Local development initializes indexes before serving. Production automatic DDL is disabled. An Atlas rollout requires a separately approved index review, dry-run on a staging copy, overlap/duplicate checks, and explicit migrations for any confirmed mappings. Additive fields allow legacy reads throughout the migration.
