from pathlib import Path

BASE = Path(__file__).resolve().parent
DATA_PATH = BASE / "data" / "water_quality.csv"
LEGACY_MODEL = BASE / "water_quality_model.pkl"
VERSION = "rf-v2.0.0"
MODEL_PATH = BASE / "models" / f"{VERSION}.joblib"
TARGET = "Water_Quality"
CLASSES = ["Good", "Moderate", "Poor"]
FEATURES = {
    "pH": ("pH scale", 0, 14),
    "Turbidity_NTU": ("NTU", 0, None),
    "Temperature_C": ("°C", -5, 100),
    "TDS_ppm": ("ppm", 0, None),
    "Conductivity_uS_cm": ("µS/cm", 0, None),
    "Dissolved_Oxygen_mg_L": ("mg/L", 0, None),
}
COLUMNS = list(FEATURES)
DATASET = {
    "name": "Bundled AquaAlert water_quality.csv",
    "source": "Original publisher and collection protocol unverified",
    "license": "Unverified",
    "labels": "Good, Moderate and Poor; label derivation and independent reference testing unverified",
    "scope": "Exploratory classification of existing dataset labels. Sensor readings do not certify drinking water.",
}
