"""AquaAlert ML microservice (FastAPI).
Loads the trained Random Forest once at startup and serves predictions over HTTP."""
import json
import os
from pathlib import Path

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

BASE = Path(__file__).parent
MODEL_PATH = os.getenv("MODEL_PATH", str(BASE / "water_quality_model.pkl"))
METRICS_PATH = BASE / "metrics.json"

# Must match the column order used while training (see Colab notebook)
COLUMNS = ["pH", "Turbidity_NTU", "Temperature_C", "TDS_ppm",
           "Conductivity_uS_cm", "Dissolved_Oxygen_mg_L"]

app = FastAPI(title="AquaAlert ML Service", version="1.0.0")
model = joblib.load(MODEL_PATH)


class SensorData(BaseModel):
    ph: float = Field(..., ge=0, le=14)
    turbidity: float = Field(..., ge=0)
    temp: float
    tds: float = Field(..., ge=0)
    conductivity: float = Field(..., ge=0)
    do: float = Field(..., ge=0)


@app.get("/")
def health():
    return {"status": "ok", "service": "AquaAlert ML", "classes": [str(c) for c in model.classes_]}


@app.post("/predict")
def predict(d: SensorData):
    try:
        df = pd.DataFrame([[d.ph, d.turbidity, d.temp, d.tds, d.conductivity, d.do]], columns=COLUMNS)
        proba = model.predict_proba(df)[0]
        classes = [str(c) for c in model.classes_]
        best = int(proba.argmax())
        return {
            "prediction": classes[best],
            "confidence": round(float(proba[best]) * 100, 2),
            "probabilities": {c: round(float(p) * 100, 2) for c, p in zip(classes, proba)},
        }
    except Exception as e:  # pragma: no cover
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/model-info")
def model_info():
    importances = {
        n: round(float(v), 4) for n, v in zip(COLUMNS, getattr(model, "feature_importances_", []))
    }
    metrics = json.loads(METRICS_PATH.read_text()) if METRICS_PATH.exists() else None
    return {
        "algorithm": type(model).__name__,
        "n_estimators": getattr(model, "n_estimators", None),
        "features": COLUMNS,
        "classes": [str(c) for c in model.classes_],
        "feature_importances": importances,
        "metrics": metrics,
    }
