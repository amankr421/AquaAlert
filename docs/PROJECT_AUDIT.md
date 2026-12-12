# AquaAlert 2.0 Project Audit

**Phase 1 · 9 December 2026 · LPU MCA, Data Science, third semester**

AquaAlert already demonstrates sensor telemetry, classification, storage, live updates and citizen reporting. The missing foundation for AquaAlert 2.0 is a durable identity for each rural village tank and its device, with scoped access and an auditable response to abnormal readings.

## Baseline and evidence

- Local checkout: `main`, commit `50658ee`, with an existing edit in `backend/.env.example`. Preserve this edit. Local `.env` files are ignored. Configuration was inspected by key name only. The submitted report is outside this implementation scope.
- Local end-to-end review used a separate MongoDB database, loopback MQTT broker, original FastAPI model and synthetic readings. Verified browser Admin login, System & Model screen, citizen status and mobile-size complaint submission, three simulator profiles, one MQTT message through persistence and Socket.IO, alert acknowledgement, history, CSV, and fallback when the ML endpoint was unreachable. A production Vite build passed. During Phase 1, the existing frontend, API health and model-info URLs each returned HTTP 200 from the Windows network context where the demo was started.
- External HiveMQ delivery, Atlas access, Wokwi execution and pin wiring, real email delivery, Docker deployment, a deployed QR scan, and hardware calibration remain unverified. No production system was contacted to write records.

## Existing implementation

| Area | Working parts to reuse | Gaps and defects |
| --- | --- | --- |
| React, Tailwind, Leaflet | Router, layout components, login, charts, CSV, quality cards, status portal, feedback form, QR rendering | Dark theme and display-first hierarchy. A public QR follows the selected reading/device and browser origin. An unknown QR silently displays the first device. Stale data can still appear as `Safe to Drink`. The public form attempts an Admin-only refresh after submission. |
| Express and authentication | REST endpoints, bcrypt hashing, JWT middleware, Admin UI guard | Open registration accepts a client-selected Admin role. The JWT fallback secret is shared and hardcoded. Socket.IO does not authenticate subscriptions. Role scopes, validation, bounded pagination and public rate limits need work. |
| MQTT and persistence | MQTT subscription, shared ingestion pipeline, MongoDB models, indexes by reading timestamp and device | Open shared broker in default examples. Input checks cover finite numbers, with limited physical validation. Missing device IDs are generated per reading. No device credentials, registered tank relationship, reading ID, retry deduplication or per-device freshness. |
| Alerts and maintenance | Automatic Moderate/Poor alerts, acknowledgement and Ethereal preview email path | A single in-memory cooldown applies across devices and resets on restart. Email is outside that cooldown. No assignee, state transitions, recovery verification or incident audit history. |
| MongoDB | Mongoose model collection names `users`, `readings`, `alerts` and `feedbacks`, with local/Atlas URI support | No village/tank/device registry. Historical readings and feedback have incomplete station attribution. Verify deployed indexes and collection contents against an approved, read-only Atlas inventory before migration. |
| Deployment | Dockerfiles, Compose, env examples and Vite build | No checked-in Wrangler/Pages config or a tested cloud release. Docker Nginx direct-entry routes such as `/public` need an SPA fallback. Admin bootstrap and config validation need documentation and tests. |

The code has no checked-in automated test suite. Runtime smoke testing and the next automated test gates are documented in the [implementation checklist](IMPLEMENTATION_CHECKLIST.md).

## ML evidence

The CSV has 450 rows, six predictors and a `Water_Quality` label. It contains 358 Poor, 82 Moderate and 10 Good rows, with zero duplicate rows and zero null cells at inspection. Its publisher, license, collection method, sample location, and target-label definition could not be established from the repository. A report attribution to a Kaggle dataset needs the exact dataset URL and license. There are no station or time columns for independent site or time holdouts. CSV TDS is named `TDS_ppm`; preserve the historical value and document any verified mapping before using mg/L as the field contract.

| Evidence | Accuracy | Macro-F1 | Good-class recall |
| --- | ---: | ---: | --- |
| `metrics.json` displayed by the running 300-tree service | 88.89% | 0.562 | 0/2 |
| Fresh unweighted Random Forest, stratified 80/20, seed 42 | 95.56% | 0.623 | 0/2 |
| Fresh balanced Random Forest, same holdout | 88.89% | 0.562 | 0/2 |
| Bundled pickle scored with the unstratified `evaluate.py` split | 97.78% | 0.973 | 4/4 on this split |

Original training membership for the bundled pickle is unknown, so the last row cannot establish independent generalization. The report's 94.44% and 0.608 could not be reproduced in the reviewed environment. The installed scikit-learn runtime differed from the pinned version, which is another reason to rebuild the experiment in a pinned environment before drawing conclusions. The current inference path loads the model and metrics separately, so an export can drift from its model card.

CPCB physical and chemical datasets are measured surface-water candidates. USGS provides site/time series with several compatible indicators, but some turbidity records are FNU and data describe streams or other monitoring sites. Neither candidate has been established as a co-measured, consistently licensed six-feature dataset with independently assessed village-tank labels. Record source, license, row and station counts, co-measurement rate, units, test methods and label definition before training. Use these sources for research and context until comparability is verified. [CPCB physical records](https://nwdp.nwic.gov.in/en/dataset/surface-water-quality-manual-physical-parameters-cpcb) · [CPCB chemical records](https://nwdp.nwic.gov.in/dataset/surface-water-quality-manual-chemical-parameters-cpcb) · [USGS data retrieval and parameter units](https://water.code-pages.usgs.gov/dataRetrieval/articles/dataRetrieval.html)

## Wokwi and hardware evidence

The report describes an ESP32 Wokwi prototype with pH and turbidity inputs and derived secondary values. The repository and matching local project folders did not supply a Wokwi share URL, firmware, `diagram.json`, `wokwi.toml`, or a firmware library manifest. The available simulator is a Node.js MQTT publisher. It is useful as the local fallback, but publishes anonymous, coordinate-free data. Ask for the original Wokwi share link or exported files before claiming to repair the old circuit. If unavailable, add a new, clearly labeled AquaAlert 2.0 simulation that uses the same ingestion contract.

The submitted materials describe conservation benefits and proposed deployment. The reviewed application monitors and reports. It cannot measure household service, certify drinking water, establish government integration, or quantify water savings. The revised display should use operational monitoring labels. [WHO drinking-water guidance](https://www.who.int/publications/i/item/9789240121225)
