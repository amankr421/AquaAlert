# AquaAlert 2.0 API Reference

The local Node API defaults to `http://127.0.0.1:5000`. Staff requests use `Authorization: Bearer <token>`. Socket.IO uses `auth: { token }` on connection. IDs in administrative resource paths are MongoDB ObjectIds. Device IDs and permanent tank codes are separate identifiers. The React URLs `/public/tank/AQ-001` and `/staff` are frontend routes.

## Authentication and scope

| Endpoint | Access and result |
| --- | --- |
| `POST /api/auth/login` | Email and password. Returns `{token,user}` for an active staff account. A failed login returns a generic error. |
| `GET /api/auth/me` | Active staff session. Returns the current user projection. |
| `PATCH /api/auth/me` | Active staff. Accepts `{name,email,currentPassword?}`. Email changes require the current password. |
| `POST /api/auth/me/change-password` | Active staff. Accepts `{currentPassword,newPassword,confirmation}`, revokes earlier tokens and returns a new session. |
| `POST /api/auth/register` | Disabled with 403. Use local CLI bootstrap and Admin account management. |
| `GET, POST /api/admin/users` | Admin. List/search with optional role, or create with name, email, password, role and optional demo flag. Creating another Admin requires `currentPassword` for the acting Admin. |
| `GET /api/admin/users/:id`, `PATCH /api/admin/users/:id` | Admin. View or update name, email, role or active state. Email, role and active-state changes invalidate prior sessions. |
| `POST /api/admin/users/:id/reset-password` | Admin. Accepts `{password}` for an Operator or Worker. Returns 204 and invalidates prior sessions. |

`Admin` is Central Administrator. `Operator` is Village Operator, scoped by active villages assigned to that account. `Worker` is Maintenance Worker, scoped by incident assignments. Existing `Citizen` user records are preserved. Public routes do not use a citizen login.

## Registry

| Endpoints | Access and inputs |
| --- | --- |
| `GET /api/villages`, `GET /api/villages/:id` | Admin or assigned operator. Filters `q`, `state`, `district`, `status`, `demo`. |
| `POST /api/villages`, `PATCH /api/villages/:id`, `POST /api/villages/:id/archive` | Admin. Required on create: `code`, `name`, `state`, `district`, `block`, `gramPanchayat`. Optional: `population`, `householdCount`, paired `latitude`/`longitude`, `operatorId`, `demo`. Archive requires no active tanks. |
| `GET /api/tanks`, `GET /api/tanks/:id` | Admin or scoped operator. A worker can read a limited tank detail for an assigned alert. List filters `q`, `villageId`, `status`, `demo`. |
| `POST /api/tanks`, `PATCH /api/tanks/:id`, `POST /api/tanks/:id/archive` | Admin. Required on create: `code`, `name`, `villageId`. Optional: `capacityLitres`, `connectedHouseholds`, paired coordinates, `advisory`, `demo`. Archive requires an inactive or unassigned device. |
| `GET /api/devices`, `GET /api/devices/:id` | Admin or scoped operator. List filters `q`, `tankId`, `mode`, `allowedOrigin`, `status`, `demo`. |
| `POST /api/devices`, `PATCH /api/devices/:id` | Admin. Required on create: `deviceId`, `name`, `allowedOrigin` (`physical`, `wokwi`, `software`). Optional: `tankId` (also accepts null), `firmwareVersion`, `mode`, `samplingIntervalSec`, `reportingIntervalSec`, `maintenance`, `demo`. Registration returns `{device,credential}` once. |
| `POST /api/devices/:id/disable`, `POST /api/devices/:id/rotate-credential` | Admin. Disabling retains identity and history. Rotation returns a new credential once. |

Registry lists return `{items,total,page,limit,pages}` and accept `page` and `limit`. The default limit is 25, capped at 100. Search treats user input as literal text. Immutable codes cannot be patched or recycled. Normal device responses omit the credential and verifier. Store the registration/rotation secret securely if preparing a device for Phase 5.

## Monitoring, assignments and public access

| Endpoints | Access and result |
| --- | --- |
| `GET /api/health`, `/api/latest`, `/api/devices/latest`, `/api/history`, `/api/readings`, `/api/stats`, `/api/export.csv` | Admin or operator. Historical rows and aggregate stats are scoped in MongoDB before returning data. Legacy unlinked records remain accessible to Admin. |
| `GET /api/alerts`, `GET /api/alerts/:id` | Admin, operator by village or worker by current assignment. List supports `q`, `status`, `level`, `view` (`active` or `assigned`), `tankId`, `villageId` and `limit`. Detail adds audit history, readings and recovery evidence. |
| `PATCH /api/alerts/:id/ack`, `POST /api/alerts/ack-all` | Admin. Acknowledge open incidents. |
| `PATCH /api/alerts/:id/assignment` | Admin. Set `{workerId}` to assign or reassign an active worker after acknowledgement. Send null to unassign. |
| `PATCH /api/alerts/:id/start`, `/notes`, `/submit` | Assigned worker. Start work, append `{kind,note}` (`investigation` or `correction`), then submit after recording corrective work. |
| `PATCH /api/alerts/:id/resolve`, `/reopen` | Admin with `{note}`. Resolve only from awaiting verification with valid evidence. Reopen awaiting verification or resolved work. |
| `GET /api/notifications`, `PATCH /api/notifications/:id/read` | Scoped in-app incident events and unread count. Read state is per staff account. |
| `GET /api/model`, `GET /api/feedback` | Admin. Available model metadata and bounded feedback history. Feedback filters include `status`. |
| `PATCH /api/feedback/:id/status` | Admin. Set `{status}` to `received`, `reviewing` or `closed`. Original reference stays valid. |
| `POST /api/simulate` | Admin, explicit loopback demo only. Send `{scenario,deviceId?}` with `good`, `moderate` or `poor`. An optional device must be a registered software demo device. |
| `GET /api/public/tanks` | Public minimal tank directory with optional `q` (tank code, tank name or village name) and bounded `limit`. |
| `GET /api/public/tanks/:code` | Permanent tank identity, advisory, measurement summary, operational status, parameter indicators, device connectivity, public maintenance status, demo flag and reading origin (`physical`, `simulated` or `unknown`). |
| `GET /api/public/devices/:deviceId` | Compatibility lookup for a legacy QR when that device has an active registered tank. An unknown ID returns 404. |
| `POST /api/public/tanks/:code/feedback` | Public, rate limited. Send `name`, `issueType` and `description`. The service derives village and tank. |
| `POST /api/feedback` | Legacy public feedback without tank relationship. Also requires `villageName`. Both public feedback routes return `{id,message}`. |

Operational status uses `normal`, `attention`, `critical`, `stale` or `unavailable`. Public maintenance status is independent and contains only a public-safe state. Archived tank codes return 410. Unknown well-formed codes return 404, and malformed inputs return 400. Freshness uses the device's reporting interval. Sensor observations do not certify drinking water.

The incident status path is `open`, `acknowledged`, `assigned`, `in_progress`, `awaiting_verification`, `resolved`. An active incident is unique by tank and condition and retains its first and latest abnormal readings. A normal reading can add recovery evidence without changing workflow status. Set `INCIDENT_RECOVERY_READINGS` to 1–10 (default 1) to require consecutive fresh normal readings from the current online device. Recovery evidence requires a successful versioned model decision after the last abnormal observation and applicable corrective work. Where MongoDB auto-indexing is disabled, create the additive active-incident and notification-read indexes before enabling the workflow.

## Response and rate limits

Errors use `{error}` with 400 for invalid input, 401 for missing or invalid authentication, 403 for disallowed actions, 404 for absent or out-of-scope details, 409 for conflicting identities or relationships, 410 for archived public tanks, 429 with retry information for rate limits, and 503 if model info is temporarily unavailable.

Socket events `reading` and `alert` refresh scoped Admin and operator views. The assigned worker can receive `alert` and `incidentAssignment` refresh events for current assignments. Tokens and assignments are rechecked before delivery. Login and feedback rate limits are per IP per Node instance. Review proxy configuration and shared rate limiting before reverse-proxy deployment.
