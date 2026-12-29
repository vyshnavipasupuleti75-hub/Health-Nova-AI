import numpy as np
import pandas as pd
import pytest
import json
from pathlib import Path

from hn_ml.diabetes_research import DatasetError, FEATURES, evaluate_cohort, prepare_cohort
from hn_ml.registry import load_dataset_registry


def synthetic_components(n=300):
    rng = np.random.default_rng(13)
    target = np.tile([1, 0, 0, 0], n // 4)
    return pd.DataFrame({
        "SEQN": np.arange(n) + 1000,
        "RIDAGEYR": rng.integers(20, 80, n),
        "RIAGENDR": rng.integers(1, 3, n),
        "RIDEXPRG": 2.0,
        "DIQ010": np.where(target == 1, 1.0, 2.0),
        "LBXGH": np.where(target == 1, rng.normal(7.2, 0.7, n), rng.normal(5.5, 0.5, n)),
        "LBXGLU": np.where(target == 1, rng.normal(145, 25, n), rng.normal(98, 15, n)),
        "WTSAF2YR": rng.uniform(1000, 10000, n),
        "SDMVSTRA": np.arange(n) % 5 + 1,
        "SDMVPSU": np.arange(n) % 2 + 1,
    })


def test_cohort_uses_only_report_labs_and_excludes_unknown_target_pregnancy_and_ineligible_weights():
    source = synthetic_components(20)
    source.loc[0, "DIQ010"] = 3  # borderline is not mapped to disease/no disease
    source.loc[1, "RIDEXPRG"] = 1  # known pregnancy excluded
    source.loc[2, "WTSAF2YR"] = 0  # not in fasting subsample
    source.loc[3, "LBXGLU"] = np.nan
    cohort, counts = prepare_cohort(source)
    assert len(cohort) == 16
    assert counts["positive"] + counts["negative"] == 16
    assert FEATURES == ["LBXGH", "LBXGLU"]
    assert not {"DIQ010", "SEQN", "WTSAF2YR", "RIAGENDR"} & set(FEATURES)


def test_cohort_rejects_duplicate_participant_rows():
    frame = synthetic_components(20)
    frame.loc[1, "SEQN"] = frame.loc[0, "SEQN"]
    with pytest.raises(DatasetError, match="IDs must be unique"):
        prepare_cohort(frame)


def test_evaluation_is_deterministic_uses_a_disjoint_test_and_returns_required_metrics():
    cohort, _ = prepare_cohort(synthetic_components())
    first = evaluate_cohort(cohort, n_bootstrap=30, seed=7)
    second = evaluate_cohort(cohort, n_bootstrap=30, seed=7)
    assert first == second
    assert first["split"]["trainParticipants"] + first["split"]["testParticipants"] == len(cohort)
    for name in ("majorityClassBaseline", "logisticRegression", "randomForest", "reportRuleThresholdReference"):
        model = first["models"][name]
        for metric in ("accuracy", "sensitivity", "specificity", "precision", "recall", "f1"):
            assert metric in model
        assert set(model["confusionMatrix"]) == {"tn", "fp", "fn", "tp"}
        assert set(model["confidenceInterval95PsuBootstrap"]) >= {"accuracy", "sensitivity", "specificity", "precision", "recall", "f1"}
    assert "SEQN" not in first["features"]


def test_diabetes_experiment_is_not_registered_or_selected_for_serving():
    datasets = {item["id"]: item for item in load_dataset_registry()["datasets"]}
    experiment = datasets["cdc-nhanes"]
    assert experiment["completeEligibleRows"] == 2331
    assert "not-approved-for-individual-prediction" in experiment["useStatus"]
    model_registry_path = Path(__file__).resolve().parents[1] / "models" / "registry.json"
    model_registry = json.loads(model_registry_path.read_text(encoding="utf-8"))
    assert [model["diseaseArea"] for model in model_registry["models"]] == ["liver-pattern"]
