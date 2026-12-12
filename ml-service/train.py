"""Train and evaluate the Phase 3 models with one untouched stratified holdout."""

import argparse
import hashlib
import json
import platform
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import scipy
import sklearn
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score, balanced_accuracy_score, classification_report, confusion_matrix,
    make_scorer, recall_score,
)
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_validate, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

from model_contract import CLASSES, COLUMNS, DATA_PATH, DATASET, FEATURES, LEGACY_MODEL, MODEL_PATH, TARGET, VERSION

SEED = 42
TEST_SIZE = 0.2
FOLDS = 4
SCORERS = {
    "macro_f1": "f1_macro",
    "balanced_accuracy": "balanced_accuracy",
    "good_recall": make_scorer(recall_score, labels=["Good"], average="macro", zero_division=0),
}


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_data(path=DATA_PATH):
    raw = pd.read_csv(path)
    if set(raw.columns) != set(COLUMNS + [TARGET]):
        raise ValueError("Dataset columns do not match the six-feature contract")
    if not raw[TARGET].isin(CLASSES).all():
        raise ValueError("Dataset contains a missing or unknown class label")
    for column, (_, lower, upper) in FEATURES.items():
        values = pd.to_numeric(raw[column], errors="raise")
        invalid = values.notna() & (~np.isfinite(values) | (values < lower))
        if upper is not None:
            invalid |= values > upper
        if invalid.any():
            raise ValueError(f"Invalid measurements in {column}")
        if values.isna().all():
            raise ValueError(f"No recorded measurements in {column}")
        raw[column] = values
    if raw[COLUMNS].isna().all(axis=1).any():
        raise ValueError("A row is missing all sensor measurements")
    data = raw.drop_duplicates()
    if data.duplicated(subset=COLUMNS).any():
        raise ValueError("Identical sensor vectors have conflicting labels")
    profile = {
        "raw_rows": len(raw),
        "retained_rows": len(data),
        "duplicates_removed": len(raw) - len(data),
        "missing_by_feature": {c: int(data[c].isna().sum()) for c in COLUMNS},
        "sha256": sha256(path),
    }
    return data, profile


def split_data(data):
    train, test = train_test_split(data, test_size=TEST_SIZE, random_state=SEED, stratify=data[TARGET])
    if train[TARGET].value_counts().min() < FOLDS or test[TARGET].nunique() != len(CLASSES):
        raise ValueError("Insufficient class support for the configured holdout and cross-validation")
    return train, test


def summarize_cv(scores):
    return {metric: {
        "mean": round(float(np.mean(values)), 6),
        "std": round(float(np.std(values)), 6),
        "folds": [round(float(value), 6) for value in values],
    } for metric, values in scores.items()}


def refit_candidate(scores):
    # The holdout is never consulted when selecting Random Forest settings.
    return max(range(len(scores["params"])), key=lambda i: (
        scores["mean_test_macro_f1"][i],
        scores["mean_test_good_recall"][i],
        scores["mean_test_balanced_accuracy"][i],
    ))


def fit_candidates(train):
    x, y = train[COLUMNS], train[TARGET]
    cv = StratifiedKFold(n_splits=FOLDS, shuffle=True, random_state=SEED)
    candidates = {
        "Logistic Regression": make_pipeline(
            SimpleImputer(strategy="median"), StandardScaler(),
            LogisticRegression(class_weight="balanced", max_iter=1000, random_state=SEED),
        ),
        "Decision Tree": make_pipeline(
            SimpleImputer(strategy="median"),
            DecisionTreeClassifier(class_weight="balanced", max_depth=5, random_state=SEED),
        ),
    }
    comparison = {}
    for name, model in candidates.items():
        scores = cross_validate(model, x, y, cv=cv, scoring=SCORERS, error_score="raise")
        comparison[name] = {"cv": summarize_cv({key: scores[f"test_{key}"] for key in SCORERS})}
        model.fit(x, y)

    forest = make_pipeline(SimpleImputer(strategy="median"), RandomForestClassifier(
        n_estimators=96, random_state=SEED, n_jobs=1,
    ))
    prefix = "randomforestclassifier__"
    grid = {
        "max_depth": [4, 8, None],
        "min_samples_leaf": [1, 2],
        "class_weight": [None, "balanced", "balanced_subsample"],
    }
    search = GridSearchCV(forest, {prefix + key: values for key, values in grid.items()},
                          scoring=SCORERS, cv=cv, refit=refit_candidate, error_score="raise", n_jobs=1)
    search.fit(x, y)
    candidates["Random Forest"] = search.best_estimator_
    forest_cv = {metric: [search.cv_results_[f"split{fold}_test_{metric}"][search.best_index_]
                          for fold in range(FOLDS)] for metric in SCORERS}
    comparison["Random Forest"] = {
        "cv": summarize_cv(forest_cv),
        "parameters": {key.removeprefix(prefix): value for key, value in search.best_params_.items()},
        "search_space": grid, "candidates": len(search.cv_results_["params"]),
    }
    return candidates, comparison


def evaluate(model, test):
    y = test[TARGET]
    pred = model.predict(test[COLUMNS])
    report = classification_report(y, pred, labels=CLASSES, output_dict=True, zero_division=0)

    def scores(name):
        return {metric: round(report[name][metric], 6) for metric in ("precision", "recall", "f1-score")}

    return {
        "accuracy": round(100 * accuracy_score(y, pred), 4),
        "balanced_accuracy": round(100 * balanced_accuracy_score(y, pred), 4),
        "macro_f1": scores("macro avg")["f1-score"],
        "macro_precision": scores("macro avg")["precision"],
        "macro_recall": scores("macro avg")["recall"],
        "labels": CLASSES,
        "confusion_matrix": confusion_matrix(y, pred, labels=CLASSES).tolist(),
        "per_class": {name: {**scores(name), "support": int(report[name]["support"])} for name in CLASSES},
    }


def experiment(path=DATA_PATH):
    data, profile = load_data(path)
    train, test = split_data(data)
    models, comparison = fit_candidates(train)
    for name, model in models.items():
        comparison[name]["holdout"] = evaluate(model, test)
    forest = models["Random Forest"]
    estimator = forest.steps[-1][1]
    metrics = {
        **comparison["Random Forest"]["holdout"],
        "train_size": len(train), "test_size": len(test),
        "class_distribution": {k: int(v) for k, v in data[TARGET].value_counts().items()},
    }
    metadata = {
        "model_version": VERSION, "algorithm": type(estimator).__name__, "n_estimators": estimator.n_estimators,
        "features": COLUMNS, "feature_units": {name: value[0] for name, value in FEATURES.items()},
        "classes": forest.classes_.tolist(), "metrics": metrics, "comparison": comparison,
        "feature_importances": {k: round(float(v), 6) for k, v in zip(COLUMNS, estimator.feature_importances_)},
        "dataset": {**DATASET, **profile},
        "split": {"seed": SEED, "holdout_fraction": TEST_SIZE, "cv_folds": FOLDS, "test_indices": test.index.tolist()},
        "runtime": {"python": platform.python_version(), "scikit-learn": sklearn.__version__,
                    "numpy": np.__version__, "pandas": pd.__version__, "scipy": scipy.__version__,
                    "joblib": joblib.__version__},
    }
    return forest, metadata


def export_model(model, metadata, destination):
    if destination.suffix != ".joblib" or destination.resolve() == LEGACY_MODEL.resolve():
        raise ValueError("Use a versioned .joblib destination; the legacy model is preserved")
    destination.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, destination, compress=3)
    metadata = {**metadata, "artifact_sha256": sha256(destination)}
    destination.with_suffix(".json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=MODEL_PATH)
    args = parser.parse_args()
    model, metadata = experiment()
    export_model(model, metadata, args.output)
    for name, result in metadata["comparison"].items():
        print(f"{name}: CV Macro F1 {result['cv']['macro_f1']['mean']:.3f}; "
              f"holdout Macro F1 {result['holdout']['macro_f1']:.3f}")
    print("Exported", args.output)
