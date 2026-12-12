import json
import subprocess
import tempfile
import unittest
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from evaluate import verify_export
from export_js import API_FIELDS
from main import app, load_model
from model_contract import CLASSES, COLUMNS, DATA_PATH, LEGACY_MODEL, MODEL_PATH, TARGET, VERSION
from train import load_data, split_data

SAMPLE = {"ph": 7.2, "turbidity": 0.6, "temp": 22, "tds": 250, "conductivity": 450, "do": 8}


class ModelTest(unittest.TestCase):
    def test_metrics_match_the_frozen_export(self):
        result = verify_export()
        self.assertEqual(sum(map(sum, result["confusion_matrix"])), 90)
        self.assertEqual(result["per_class"]["Good"]["support"], 2)

    def test_split_is_stratified_and_disjoint(self):
        data, profile = load_data()
        train, test = split_data(data)
        self.assertEqual(profile["retained_rows"], len(train) + len(test))
        self.assertTrue(train.index.intersection(test.index).empty)
        self.assertEqual(set(test[TARGET]), set(CLASSES))
        metadata = json.loads(MODEL_PATH.with_suffix(".json").read_text(encoding="utf-8"))
        self.assertEqual(test.index.tolist(), metadata["split"]["test_indices"])

    def test_invalid_measurement_is_rejected_before_training(self):
        data, _ = load_data(DATA_PATH)
        data.loc[data.index[0], "pH"] = 16
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "invalid.csv"
            data.to_csv(path, index=False)
            with self.assertRaisesRegex(ValueError, "Invalid measurements in pH"):
                load_data(path)

    def test_versioned_endpoints_and_probability_contract(self):
        with TestClient(app) as client:
            predictions = client.post("/predict", json=SAMPLE)
            self.assertEqual(predictions.status_code, 200)
            result = predictions.json()
            self.assertEqual(result["modelVersion"], VERSION)
            self.assertIn(result["prediction"], CLASSES)
            self.assertAlmostEqual(sum(result["probabilities"].values()), 100, delta=0.02)
            self.assertEqual(result["confidence"], result["probabilities"][result["prediction"]])
            self.assertEqual(client.get("/").json()["modelVersion"], VERSION)
            card = client.get("/model-info").json()
            self.assertEqual(card["model_version"], VERSION)
            self.assertEqual(card["metrics"], card["comparison"]["Random Forest"]["holdout"] | {
                key: card["metrics"][key] for key in ("train_size", "test_size", "class_distribution")
            })
            self.assertNotIn("test_indices", card["split"])

    def test_invalid_inference_returns_validation_error(self):
        with TestClient(app) as client:
            self.assertEqual(client.post("/predict", json={**SAMPLE, "ph": 15}).status_code, 422)
            self.assertEqual(client.post("/predict", json={**SAMPLE, "tds": "Infinity"}).status_code, 422)
            self.assertEqual(client.post("/predict", json={}).status_code, 422)

    def test_legacy_model_loads_separately(self):
        model, info = load_model(LEGACY_MODEL)
        self.assertEqual(list(model.classes_), CLASSES)
        self.assertEqual(info["model_version"], "legacy")
        self.assertNotIn("comparison", info)

    def test_mismatched_artifact_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bad.joblib"
            path.write_bytes(b"not the released model")
            path.with_suffix(".json").write_bytes(MODEL_PATH.with_suffix(".json").read_bytes())
            with self.assertRaisesRegex(ValueError, "artifact and model card do not match"):
                load_model(path)

    def test_javascript_prediction_and_probability_parity(self):
        model = joblib.load(MODEL_PATH)
        forest = model.named_steps["randomforestclassifier"]
        data, _ = load_data()
        center = data[COLUMNS].median().tolist()
        probes = []
        for feature in range(len(COLUMNS)):
            thresholds = [tree.tree_.threshold[tree.tree_.feature == feature] for tree in forest.estimators_]
            threshold = np.float32(next(values[0] for values in thresholds if len(values)))
            for direction in (-np.inf, np.inf):
                probe = center.copy()
                probe[feature] = float(np.nextafter(threshold, np.float32(direction)))
                probes.append(probe)
        expected = pd.concat([data[COLUMNS], pd.DataFrame(probes, columns=COLUMNS)])
        inputs = expected.set_axis(API_FIELDS, axis=1).to_dict("records")
        module = MODEL_PATH.with_suffix(".mjs").as_uri()
        script = f"""
import assert from "node:assert/strict";
import fs from "node:fs";
import {{ predict, modelVersion }} from {json.dumps(module)};
const samples = JSON.parse(fs.readFileSync(0, "utf8"));
assert.equal(modelVersion, {json.dumps(VERSION)});
assert.throws(() => predict({{ ...samples[0], ph: 15 }}), RangeError);
console.log(JSON.stringify(samples.map(predict)));
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script], input=json.dumps(inputs),
            capture_output=True, text=True, check=True,
        )
        actual = json.loads(result.stdout)
        self.assertEqual([row["prediction"] for row in actual], model.predict(expected).tolist())
        probabilities = [[row["probabilities"][name] for name in CLASSES] for row in actual]
        np.testing.assert_allclose(probabilities, model.predict_proba(expected), atol=1e-12, rtol=0)


if __name__ == "__main__":
    unittest.main()
