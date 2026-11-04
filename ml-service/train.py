"""Improved training script: stratified split + class_weight='balanced' to handle the
heavy class imbalance (Poor 358 / Moderate 82 / Good 10).
Usage:  python train.py             -> saves model_balanced.pkl + metrics_balanced.json
        python train.py --overwrite -> replaces water_quality_model.pkl and metrics.json"""
import json
import sys
import joblib
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split

overwrite = "--overwrite" in sys.argv
df = pd.read_csv("data/water_quality.csv")
X, y = df.drop(columns="Water_Quality"), df["Water_Quality"]
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

model = RandomForestClassifier(n_estimators=300, class_weight="balanced", random_state=42)
model.fit(X_tr, y_tr)
pred = model.predict(X_te)
print("Accuracy:", round(accuracy_score(y_te, pred) * 100, 2), "%")
print(classification_report(y_te, pred, zero_division=0))

labels = [str(c) for c in model.classes_]
report = classification_report(y_te, pred, output_dict=True, zero_division=0)
metrics = {
    "accuracy": round(accuracy_score(y_te, pred) * 100, 2),
    "macro_f1": round(report["macro avg"]["f1-score"], 3),
    "labels": labels,
    "confusion_matrix": confusion_matrix(y_te, pred, labels=labels).tolist(),
    "per_class": {l: {k: round(report[l][k], 3) for k in ("precision", "recall", "f1-score")} | {"support": int(report[l]["support"])} for l in labels},
    "train_size": int(len(X_tr)), "test_size": int(len(X_te)),
    "class_distribution": {k: int(v) for k, v in y.value_counts().items()},
}
mp, jp = ("water_quality_model.pkl", "metrics.json") if overwrite else ("model_balanced.pkl", "metrics_balanced.json")
joblib.dump(model, mp)
json.dump(metrics, open(jp, "w"), indent=2)
print("Saved", mp, jp)
