"""Re-creates the notebook split (test_size=0.2, random_state=42) and writes metrics.json
for the model that is currently being served."""
import json
import joblib
import pandas as pd
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split

df = pd.read_csv("data/water_quality.csv")
X, y = df.drop(columns="Water_Quality"), df["Water_Quality"]
_, X_te, _, y_te = train_test_split(X, y, test_size=0.2, random_state=42)
model = joblib.load("water_quality_model.pkl")
pred = model.predict(X_te)
labels = [str(c) for c in model.classes_]
report = classification_report(y_te, pred, output_dict=True, zero_division=0)
out = {
    "accuracy": round(accuracy_score(y_te, pred) * 100, 2),
    "macro_f1": round(report["macro avg"]["f1-score"], 3),
    "labels": labels,
    "confusion_matrix": confusion_matrix(y_te, pred, labels=labels).tolist(),
    "per_class": {l: {k: round(report[l][k], 3) for k in ("precision", "recall", "f1-score")} | {"support": int(report[l]["support"])} for l in labels},
    "train_size": int(len(X) - len(X_te)),
    "test_size": int(len(X_te)),
    "class_distribution": {k: int(v) for k, v in y.value_counts().items()},
}
json.dump(out, open("metrics.json", "w"), indent=2)
print(json.dumps(out, indent=2))
