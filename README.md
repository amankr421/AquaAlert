# AquaAlert 2.0

**Official capstone title:** AI-Based Smart Resource Monitoring & Conservation Platform

MCA capstone for monitoring six water-quality sensor values, tracking incidents and sharing public tank status by QR. Simulation and physical sensor readings have distinct labels. Operational readings do not certify drinking-water safety.

- [Hosted application](https://aquaalert.pages.dev)
- [API health](https://aquaalert-api.aman06052004.workers.dev/healthz)
- [AQ-707 Wokwi demonstration tank](https://aquaalert.pages.dev/public/tank/AQ-707)

## Problem, solution and objectives

Periodic manual checks can leave gaps between tank measurements and delay corrective work. AquaAlert brings sensor monitoring, rule-assisted classification, maintenance and resident updates into a tank-level workflow. The objectives are to detect monitored abnormalities, assign and verify corrective work, keep a traceable history and make public status available without staff access.

- Register villages, tanks and devices. Receive authenticated readings with explicit simulation or physical provenance.
- Route abnormal readings through threshold checks and model inference. Deduplicate active conditions and require fresh recovery evidence.
- Give Admins registration and verification controls, Operators access to assigned villages, and Workers a scoped task list.
- Share tank-specific QR links, Hindi/English public status, last measurement time and a feedback form that returns a reference ID.

```mermaid
flowchart LR
  W["Wokwi ESP32 · six simulated inputs"] -->|"Verified HTTPS · device-scoped session"| R["Render · Express and Random Forest"]
  P["React · Cloudflare Pages"] -->|"HTTPS public and staff API"| G["Cloudflare Worker"]
  G -->|"Authenticated origin request"| R
  R --> A["MongoDB Atlas"]
  Q["Permanent tank QR"] --> P
```

## Architecture

**Hosted.** Cloudflare Pages serves React. The public Cloudflare Worker forwards HTTPS requests to Express on Render Free in Singapore. Express uses MongoDB Atlas M0 and the embedded JavaScript export of Random Forest v2.0.0. The browser polls while visible. Render sleeps after 15 idle minutes. In the cold-start test, API health took 18.7 seconds, followed by 219 ms warm. See the [deployment and rollback guide](docs/RENDER_DEPLOYMENT.md).

**Local.** React and Express use local MongoDB, the FastAPI model and Socket.IO. The optional software simulator and loopback MQTT broker serve the isolated demo. See [local setup](docs/LOCAL_SETUP.md) and [the API reference](docs/API_REFERENCE.md).

**Wokwi demo.** Start the [browser pairing rehearsal](https://wokwi.com/projects/483285947992098817) and approve its one-use code in **Admin → IoT devices → Pair Wokwi**. The ESP32 sends all six simulated readings directly to Render over verified TLS. The existing CLI relay remains available. See the [browser demo steps](docs/WOKWI_SETUP.md#browser-pairing-mode).

## Setup and deployment

Use Node.js 22+, npm, MongoDB and Python 3.10–3.13. Follow [local setup](docs/LOCAL_SETUP.md) to start services and bootstrap an administrator. Seed demonstration records only in an isolated local database. See [Cloudflare deployment](docs/CLOUDFLARE_DEPLOYMENT.md) for HTTPS, origin and rollback setup, [production configuration](docs/PRODUCTION_CONFIGURATION.md) for secret storage, and [deployment feasibility](docs/DEPLOYMENT_FEASIBILITY.md) for laptop-independent options and their limits.

## Phase 3 model and evaluation

The bundled `water_quality.csv` has 450 rows (358 Poor, 82 Moderate, 10 Good). Its publisher, license, field collection and label derivation could not be verified. The CSV specifies pH scale, NTU turbidity, °C temperature, ppm TDS, µS/cm conductivity and mg/L dissolved oxygen. Treat the scores as exploratory classification of existing labels.

Measured-data candidates were checked before retaining the bundled CSV:

| Candidate | Findings |
| --- | --- |
| USGS Water Data for the Nation | USGS-produced records are U.S. public-domain data with attribution requested. The field data include pH, temperature, µS/cm conductivity, mg/L DO and method-dependent turbidity (some FNU). No verified six-feature set with independent AquaAlert labels was identified. FNU was not substituted for NTU. [USGS parameters](https://water.code-pages.usgs.gov/dataRetrieval/articles/dataRetrieval.html) · [Rights](https://www.usgs.gov/faqs/are-usgs-reportspublications-copyrighted) |
| CPCB National Water Data Portal | Measured surface-water physical records include EC, turbidity and temperature. Chemical records include pH, mg/L TDS and mg/L DO. The resources have separate measurement schedules and no compatible three-class labels. India provides a [Government Open Data License](https://data.gov.in/Godl) for data offered under its terms. The exact resource license and matched six-feature samples were not verified for reuse. [Physical records](https://nwdp.nwic.gov.in/en/dataset/surface-water-quality-manual-physical-parameters-cpcb) · [Chemical records](https://nwdp.nwic.gov.in/dataset/surface-water-quality-manual-chemical-parameters-cpcb) |
| Paani.Earth and ICCW Arkavathi study | Laboratory measurements covered all six parameters at seven river sites. The report uses designated-use criteria and pollution measurements. The dataset has no matching independent Good/Moderate/Poor tank labels, and its reuse license was not verified. [Study and methods](https://data.opencity.in/dataset/1cf0c435-e37d-460e-a7dd-982b0b3e48cf/resource/6ec38d23-a0a7-4ac8-ac7c-337c894f35f9/download/arkavathi-detailed-pollution-report_20jan2025-1.pdf) |

[The notebook](ml-service/phase3.ipynb) and `train.py` share the implementation. On a stratified 360/90 split, preprocessing stays inside training CV folds. The forest's 18 settings were ranked by four-fold CV Macro-F1, then Good recall and balanced accuracy. The evaluation partition is reserved for reporting. There are no station/time identifiers for field validation.

| Model | CV Macro F1 | Holdout Macro F1 | Holdout Good recall |
| --- | ---: | ---: | ---: |
| Logistic Regression | 0.586 | 0.595 | 2/2 |
| Decision Tree | 0.793 | 0.562 | 0/2 |
| Tuned Random Forest | 0.776 | 0.553 | 0/2 |

Random Forest remains the prototype classifier. It reached **87.78% accuracy**, **59.26% balanced accuracy** and **0.553 Macro-F1**. The difference between CV and holdout, and the two Good holdout samples, limit the comparison. Its [versioned model card](ml-service/models/rf-v2.0.0.json) records all metrics, the confusion matrix, feature importance, training settings, holdout indices and the artifact/data hashes.

From `ml-service` in a fresh Python 3.13 environment:

```bash
python -m pip install -r requirements-dev.txt
python train.py
python evaluate.py
python export_js.py
python -m unittest -v test_ml
python -m nbconvert --to notebook --execute --output phase3.executed.ipynb phase3.ipynb
```

FastAPI defaults to the paired `models/rf-v2.0.0` export. Set `MODEL_PATH` to an explicit trusted legacy pickle for rollback. The original pickle records scikit-learn 1.9.1 and should be run in a matching environment for rollback. Node preserves the legacy response fields, records the model version, uses a configured threshold as a severity floor and falls back to rules on inference failure. Normal sensor readings do not certify drinking-water safety.

The [JavaScript module](ml-service/models/rf-v2.0.0.mjs) takes the same six finite numeric inputs and returns a class plus raw probabilities in the range 0–1. Node parity matched Python on all 450 CSV rows plus 12 float32 split-boundary probes, with probability tolerance `1e-12`. The module is 61,249 bytes (18,487 gzip). The hosted Node origin runs this export. The Worker only relays HTTPS.

## Final testing and handover

- [Final test report](docs/FINAL_TEST_REPORT.md) and [5–7 minute browser runbook](docs/DEMO_RUNBOOK.md)
- [Proposed physical device, installation and ₹39,570 estimate](docs/HARDWARE_IMPLEMENTATION.md)
- [Deployment guide](docs/DEPLOYMENT_GUIDE.md), [user guide](docs/USER_GUIDE.md) and [project handover](docs/PROJECT_HANDOVER.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)

The corrective workflow is open → acknowledged → assigned → in progress → awaiting verification → resolved. The administrator verifies fresh eligible readings before resolution. The public portal displays a general maintenance stage and the latest measurement timestamp.

Future work includes calibrated field validation, a documented measured dataset, and capacity testing before scaling to additional devices and villages.

## Team

MCA capstone, School of Computer Applications, Lovely Professional University. Guide: Dr. Sahil Rampal. Team: Aman Kumar, Anand Raj, Shyam Ji Singh, Subrat Kumar Sahu, Toshal Deshmukh and Tushar Verma.
