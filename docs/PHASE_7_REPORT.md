# AquaAlert Phase 7

## Deployment status

[Cloudflare Pages](https://aquaalert.pages.dev) serves React. The same [public HTTPS API](https://aquaalert-api.aman06052004.workers.dev/healthz) now routes through a Cloudflare Worker to Express on Render Free in Singapore. The Render service uses a scoped database account and its published regional ranges to reach `aquaalert` in the dedicated `AquaAlertCluster` Atlas M0 cluster over TLS. Express keeps bcrypt and the embedded Random Forest. Browser updates still use polling. Local MQTT, FastAPI, Socket.IO and MongoDB remain available.

The live API runs independently of the Windows host. The prior Tunnel-backed Worker version was smoke tested before cutover and remains available for manual rollback. The verified Wokwi serial relay still runs on the demonstration computer. See [Render deployment and rollback](RENDER_DEPLOYMENT.md) for startup timings, runtime measurements and cutover checks.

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
| Wokwi ESP32 via relay | Verified seven HTTP 201 responses on the original Windows origin and six more on Render. Wokwi CI ran the ESP32 through pH 7.41, 4.20 and back to 7.41. Admin and citizen feeds identified the readings as Wokwi simulation |
| Atlas and maintenance | Queried all six Render reading IDs directly in Atlas. Random Forest v2.0.0 classified normal and recovery readings as Good. At pH 4.20 the model predicted Moderate and the threshold override applied Poor. Premature resolution returned 409. After fresh recovery readings, the administrator resolved the assigned alert and the public portal reported the condition resolved |
| Direct Wokwi ESP32 HTTPS | Arduino-ESP32 3.3.12 with ESP-IDF 5.5 resolved both Cloudflare hostnames and opened TCP/443. Certificate-verified TLS failed with Mbed TLS `-80` on both hosts before HTTP. The private serial relay remains the verified HTTPS path. See [direct HTTPS trial details](DEPLOYMENT_FEASIBILITY.md) |
| Public QR | Generated for [AQ-707](https://aquaalert.pages.dev/public/tank/AQ-707). Real-phone scan remains pending |

## Free-tier estimate

Firmware sends routine telemetry every 60 minutes, critical telemetry every 5 minutes and demo telemetry every 5 seconds. The configuration fetch runs about once per minute while connected.

| Tanks with one device each | Routine uploads/day | Critical uploads/day | Configuration reads/day |
| ---: | ---: | ---: | ---: |
| 10 | 240 | 2,880 | 14,400 |
| 100 | 2,400 | 28,800 | 144,000 |
| 1,000 | 24,000 | 288,000 | 1,440,000 |

One continuously open page adds 2,880 requests per polled resource at a 30-second interval. Each device in continuous demo mode adds 17,280 uploads per day. A Workers Free proxy allows 100,000 daily requests, so the existing device configuration frequency alone exceeds that budget at 100 tanks. Atlas Free includes 0.5 GB of storage and limits shared cluster throughput and network transfer. At an assumed 1 KB per stored reading, routine uploads from 1,000 tanks add about 24 MB/day before indexes. Validate storage and write amplification from actual database statistics before sizing a full deployment. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Atlas Free limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/)

See [administrator bootstrap](PRODUCTION_CONFIGURATION.md) and [Wokwi testing](WOKWI_SETUP.md).
