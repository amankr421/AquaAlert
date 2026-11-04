# 💧 AquaAlert — AI-Based Smart Water Quality Monitoring Platform
MCA Final-Year Capstone · IoT (ESP32 + MQTT) → Node.js → Random Forest (FastAPI) → MongoDB → React live dashboard

## Architecture
```
Wokwi ESP32 ──MQTT──> HiveMQ broker ──> Node/Express backend ──HTTP──> FastAPI + Random Forest
 (pH, turbidity)      aquaalert/sensors/data     │  validate · predict · save · alert
                                                 ├──> MongoDB (readings, alerts)
                                                 └──Socket.io + REST──> React dashboard
```
**Why a FastAPI microservice (not a child process)?** The model loads once in memory; no Python start-up cost per reading (~1–2 s each), clean separation, easy to scale/replace the model.
If the ML service is down, the backend falls back to WHO-based rules (`source: "rules"`) so monitoring never stops.

## Features
- MQTT subscriber (HiveMQ) with payload validation
- Random Forest prediction (Good / Moderate / Poor) + confidence + class probabilities
- MongoDB storage, automatic **alerts** (with cooldown) on Moderate/Poor water
- **Socket.io** real-time push (no polling) + REST APIs
- Dashboard: animated water-tank verdict gauge, 6 parameter cards with safe-range bars & sparklines, AI Insight with causes and recommended action, parameter explorer, distribution chart, 24-h averages, alert centre (acknowledge), paginated/filterable history, **CSV export**, System & Model page (pipeline health, model card, confusion matrix, feature importance)
- Built-in **simulator** (dashboard buttons + `npm run simulate`) to demo without Wokwi
- Docker Compose for one-command deployment

## REST API
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/latest` | Most recent reading + prediction |
| GET | `/api/history?limit=50` | Last N readings (oldest→newest) for charts |
| GET | `/api/readings?page=&limit=&prediction=` | Paginated history |
| GET | `/api/stats` | Totals, distribution, 24h averages, open alerts |
| GET | `/api/alerts` · PATCH `/api/alerts/:id/ack` · POST `/api/alerts/ack-all` | Alert centre |
| GET | `/api/model` | Model card (importances, metrics) from ML service |
| GET | `/api/health` | API / MQTT / device status |
| POST | `/api/simulate` `{scenario}` | Inject good / moderate / poor reading |
| GET | `/api/export.csv` | Download readings |

## Run (4 terminals)
Prerequisites: Node 18+, Python 3.10–3.13, MongoDB (local or Atlas).

```bash
# 1) ML service
cd ml-service
python -m venv venv && venv\Scripts\activate      # Mac/Linux: source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8000 --reload

# 2) Backend  (copy .env.example to .env if missing; edit MONGO_URI for Atlas)
cd backend && npm install && npm run dev

# 3) Frontend
cd frontend && npm install && npm run dev          # http://localhost:5173

# 4) Data: start your Wokwi simulation   OR   cd backend && npm run simulate
```
Or everything with Docker: `docker compose up --build`.

> `scikit-learn==1.6.1` is pinned because the `.pkl` was trained in Colab with that version.

## Improving the model (important for viva)
Dataset: Poor 358 · Moderate 82 · Good 10 → imbalanced; "Good" recall is 0 in the original model (see System & Model page).
`python train.py` trains a class-weighted, stratified model (`model_balanced.pkl`); `python train.py --overwrite` replaces the served model. `python evaluate.py` regenerates `metrics.json`.

## Folder structure
```
ml-service/  main.py train.py evaluate.py data/ water_quality_model.pkl
backend/     src/{server.js, routes/api.js, services/{mqtt,ml,pipeline,rules}.js, models/}  scripts/simulator.js
frontend/    src/{App.jsx, lib.js, hooks/useAquaData.js, components/*}
docs/        VIVA_QA.md
```

## Security / production notes
Public HiveMQ broker is open → use a unique topic (e.g. `aquaalert/<yourname>/sensors/data`; change in Wokwi code and `.env`). For production add MQTT auth/TLS, API auth (JWT), rate limiting.
