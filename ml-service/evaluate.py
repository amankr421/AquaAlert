"""Verify and report the exported model on its recorded, untouched holdout."""

import json

import joblib

from model_contract import DATA_PATH, MODEL_PATH
from train import evaluate, load_data, sha256


def verify_export(path=MODEL_PATH, data_path=DATA_PATH):
    metadata = json.loads(path.with_suffix(".json").read_text(encoding="utf-8"))
    if sha256(path) != metadata["artifact_sha256"]:
        raise ValueError("Model artifact does not match its metadata hash")
    data, profile = load_data(data_path)
    if profile["sha256"] != metadata["dataset"]["sha256"]:
        raise ValueError("Dataset differs from the frozen evaluation source")
    measured = evaluate(joblib.load(path), data.loc[metadata["split"]["test_indices"]])
    if any(measured[key] != metadata["metrics"][key] for key in measured):
        raise ValueError("Recomputed metrics differ from the model card")
    return measured


if __name__ == "__main__":
    print(json.dumps(verify_export(), indent=2))
