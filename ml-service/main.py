"""Load one verified model and serve the existing AquaAlert inference API."""

import hashlib
import json
import os
from pathlib import Path

import joblib
import pandas as pd
import sklearn
from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field

from model_contract import BASE, CLASSES, COLUMNS, DATASET, LEGACY_MODEL, MODEL_PATH


def load_model(path):
    metadata_path = path.with_suffix(".json")
    if path.suffix == ".joblib" or metadata_path.exists():
        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        if hashlib.sha256(path.read_bytes()).hexdigest() != metadata["artifact_sha256"]:
            raise ValueError("Random Forest artifact and model card do not match")
        if metadata["runtime"]["scikit-learn"] != sklearn.__version__:
            raise ValueError("Install the pinned model runtime before starting FastAPI")
    else:
        legacy_metrics = BASE / "metrics.json"
        metadata = {
            "model_version": "legacy",
            "dataset": {**DATASET, "scope": "Legacy provenance and holdout membership are unverified."},
            "metrics": (
                json.loads(legacy_metrics.read_text(encoding="utf-8"))
                if path.resolve() == LEGACY_MODEL.resolve() else None
            ),
        }
    loaded = joblib.load(path)
    if list(loaded.feature_names_in_) != COLUMNS or list(loaded.classes_) != CLASSES:
        raise ValueError("Model feature or class order does not match the inference contract")
    if metadata.get("features", COLUMNS) != COLUMNS or metadata.get("classes", CLASSES) != CLASSES:
        raise ValueError("Model card feature or class order does not match the artifact")
    estimator = loaded.steps[-1][1] if hasattr(loaded, "steps") else loaded
    info = {
        **metadata,
        "algorithm": type(estimator).__name__,
        "n_estimators": getattr(estimator, "n_estimators", None),
        "features": COLUMNS,
        "classes": CLASSES,
        "feature_importances": {
            name: round(float(value), 6)
            for name, value in zip(COLUMNS, getattr(estimator, "feature_importances_", []))
        },
    }
    return loaded, info


app = FastAPI(title="AquaAlert ML Service", version="2.0.0")
model, info = load_model(Path(os.getenv("MODEL_PATH", str(MODEL_PATH))))


class SensorData(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    ph: float = Field(ge=0, le=14)
    turbidity: float = Field(ge=0)
    temp: float = Field(ge=-5, le=100)
    tds: float = Field(ge=0)
    conductivity: float = Field(ge=0)
    do: float = Field(ge=0)


@app.get("/")
def health():
    return {"status": "ok", "service": "AquaAlert ML", "classes": CLASSES, "modelVersion": info["model_version"]}


@app.post("/predict")
def predict(data: SensorData):
    sample = pd.DataFrame([[data.ph, data.turbidity, data.temp, data.tds, data.conductivity, data.do]], columns=COLUMNS)
    probabilities = model.predict_proba(sample)[0]
    best = int(probabilities.argmax())
    return {
        "prediction": CLASSES[best],
        "confidence": round(float(probabilities[best]) * 100, 2),
        "probabilities": {name: round(float(value) * 100, 2) for name, value in zip(CLASSES, probabilities)},
        "modelVersion": info["model_version"],
    }


@app.get("/model-info")
def model_info():
    return {key: value for key, value in info.items() if key != "split"} | {
        "split": {key: value for key, value in info.get("split", {}).items() if key != "test_indices"},
    }
