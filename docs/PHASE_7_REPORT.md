# AquaAlert Phase 7

## Deployment status

[Cloudflare Pages](https://aquaalert.pages.dev) serves the React application. The [public HTTPS API](https://aquaalert-api.aman06052004.workers.dev/healthz) routes through a Worker relay, the private `aquaalert-origin` VPC Service and the dedicated AquaAlert Tunnel to Node/Express on this Windows host. The origin connects over TLS to database `aquaalert` in `AquaAlertCluster` (M0 Free, AWS Mumbai) in the separate AquaAlert Atlas project. Its database user has read/write access to that database and cluster only. Atlas has one allowlisted origin IP. Local data and the existing Atlas project were preserved.

The hosted origin keeps bcrypt and the existing API, uses the embedded Random Forest and publishes browser updates through polling. Local MQTT, FastAPI, Socket.IO and local MongoDB remain available. The HTTPS API depends on the Windows host, Node and its Tunnel connector staying online. Pages remains available when the origin is offline. On 12 December, the Windows origin and connector were restored as processes detached from the chat. The new network required an exact IPv4 entry and Atlas's standard TLS URI because SRV resolution failed. The public health endpoint returned 200 afterward.

| Check | Result |
| --- | --- |
| Backend regression suite | 13 passed locally, including access controls, telemetry, incidents and recovery |
| Node ML decisions | 4 passed, including configured threshold precedence and fallback |
| Python ML suite | 8 passed, including Python/JavaScript probability parity on 462 inputs |
| Frontend production build | Passed |
| Hosted-mode regression | Passed locally with production config and a disposable database. Verified HTTPS enforcement, CORS, health ping, device authentication, retry deduplication, embedded model and six public values with software simulation provenance |
| Embedded inference | Release v2.0.0, 61,249 bytes raw and 18,487 bytes gzip. Native Node p95 approximately 0.11 ms per inference in a local sample |
| Cloudflare runtime probe | Local MongoDB, JWT and inference worked in isolation. Express initialization and native bcrypt bundling failed |
| Temporary tunnel trials | Connectors reached Cloudflare, but public endpoint requests failed. Temporary runners and test databases were removed |
| Hosted API and persistence | Public HTTPS health check passed. The originated app started with an empty registry before registering the labelled Wokwi tank. Tank and feedback survived a restart of Node |
| Hosted roles and registry | Admin, Operator and Worker login; operator village scope; worker registry restriction; profile edit; duplicate email rejection; password reset and change; session revocation; deactivation; public registration rejection; village, tank and device registration |
| Hosted citizen portal | Verified direct tank route in English and Hindi, no horizontal overflow at a 390 px browser viewport, citizen feedback returns a reference ID and Admin can change its status |
| Hosted model | Authenticated model metadata reports `rf-v2.0.0`, `embedded-javascript` |
| Wokwi ESP32 via relay | Free Wokwi CI ran the ESP32. The pH potentiometer moved from 7.41 to 4.20 and later returned to 7.41. The local relay forwarded seven actual ESP32 packets. Authenticated HTTPS returned 201 for each after Windows time synchronization. Both hosted dashboard feeds identified the readings as Wokwi simulation |
| Atlas and maintenance | Queried all seven exact reading IDs directly in Atlas. Random Forest v2.0.0 classified normal and recovery readings as Good. At pH 4.20 the model predicted Moderate, and the threshold override applied Poor. The automatic low-pH alert was acknowledged, assigned, started, submitted and resolved after fresh recovery evidence. An earlier resolution attempt returned 409. The citizen portal reported the condition resolved |
| Direct Wokwi ESP32 HTTPS | A credential-free ESP32 probe resolved both the Workers API and Pages hostnames and opened TCP port 443 on both. Certificate-verified TLS failed for both, including the P-256/AES-GCM trial. The API's most recent ESP32 result was a reset (Mbed TLS `-80`) after about 28 simulated seconds. Windows negotiated and verified TLS 1.2 against the same API. No direct HTTP 201 was observed. The public Wokwi project remains unchanged |
| Public QR | Generated for [AQ-707](https://aquaalert.pages.dev/public/tank/AQ-707). Real-phone scan remains pending |

## Free-tier estimate

Firmware sends routine telemetry every 60 minutes, critical telemetry every 5 minutes and demo telemetry every 5 seconds. The configuration fetch runs about once per minute while connected.

| Tanks with one device each | Routine uploads/day | Critical uploads/day | Configuration reads/day |
| ---: | ---: | ---: | ---: |
| 10 | 240 | 2,880 | 14,400 |
| 100 | 2,400 | 28,800 | 144,000 |
| 1,000 | 24,000 | 288,000 | 1,440,000 |

One continuously open page adds 2,880 requests per polled resource at a 30-second interval. Each device in continuous demo mode adds 17,280 uploads per day. A Workers Free proxy allows 100,000 daily requests, so the existing device configuration frequency alone exceeds that budget at 100 tanks. Atlas Free includes 0.5 GB of storage and limits shared cluster throughput and network transfer. At an assumed 1 KB per stored reading, routine uploads from 1,000 tanks add about 24 MB/day before indexes. Validate storage and write amplification from actual database statistics before sizing a full deployment. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Atlas Free limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/)

See [deployment and rollback](CLOUDFLARE_DEPLOYMENT.md), [administrator bootstrap](PRODUCTION_CONFIGURATION.md) and [Wokwi testing](WOKWI_SETUP.md).
