"""Offline NHANES diabetes research evaluation; never imported by the serving API.

The target is self-reported prior clinician diagnosis, not current clinical diagnosis.
The pipeline emits aggregate metrics only and deliberately does not persist a model.
"""
from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

SEED = 42
FEATURES = ["LBXGH", "LBXGLU"]  # directly extracted report labs: HbA1c (%) and fasting glucose (mg/dL)
FILES = ("DEMO_J.XPT", "DIQ_J.XPT", "GHB_J.XPT", "GLU_J.XPT")
SOURCE_URL = "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles"
EXPECTED_SHA256 = {
    "DEMO_J.XPT": "c0b46e0345ea19404928656277c8b0d10b0cca348a9b2fe4fc3c67e8b7ee73ec",
    "DIQ_J.XPT": "1ecbf5360dfc331d1efbf32198553dc30e9a1f4cff0a907ed30ca72bac797f89",
    "GHB_J.XPT": "35f07094573a0061a03ed609a5a363b34eb1b1c7065d1623b43d72e132a8a654",
    "GLU_J.XPT": "5b38897d0d7bfbc69dd9ca74ffdaf2f6a9bed5a91d4a7bf46e07f1332cc3379e",
}


class DatasetError(ValueError):
    pass


def file_hashes(data_dir: Path) -> dict[str, str]:
    """Return hashes for the exact upstream files used (never their records)."""
    result = {}
    for filename in FILES:
        path = data_dir / filename
        if not path.is_file():
            raise DatasetError(f"Missing required NHANES file: {filename}")
        actual = hashlib.sha256(path.read_bytes()).hexdigest()
        if actual != EXPECTED_SHA256[filename]:
            raise DatasetError(f"NHANES file checksum does not match the reviewed source: {filename}")
        result[filename] = actual
    return result


def load_components(data_dir: Path) -> pd.DataFrame:
    """Read official XPT components and join only on NHANES SEQN with 1:1 checks."""
    file_hashes(data_dir)
    try:
        read = lambda name: pd.read_sas(data_dir / name, format="xport", encoding="utf-8")
        demo = read("DEMO_J.XPT")[
            ["SEQN", "RIDAGEYR", "RIAGENDR", "RIDEXPRG", "SDMVSTRA", "SDMVPSU"]
        ]
        diabetes = read("DIQ_J.XPT")[["SEQN", "DIQ010"]]
        a1c = read("GHB_J.XPT")[["SEQN", "LBXGH"]]
        glucose = read("GLU_J.XPT")[["SEQN", "LBXGLU", "WTSAF2YR"]]
        joined = demo.merge(diabetes, on="SEQN", validate="one_to_one")
        joined = joined.merge(a1c, on="SEQN", validate="one_to_one")
        joined = joined.merge(glucose, on="SEQN", validate="one_to_one")
    except (OSError, KeyError, ValueError) as error:
        raise DatasetError("NHANES component schema or XPT read failed") from error
    return joined


def prepare_cohort(components: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, int]]:
    """Build an adult, non-pregnant-known, two-lab complete-case cohort.

    DIQ010=1/2 defines the self-reported diagnosis target; borderline/unknown responses
    are excluded. Fasting subsample weight must be positive. Age 20+ matches NHANES'
    DIQ010 pregnancy wording; respondents explicitly recorded as currently pregnant
    (RIDEXPRG=1) are excluded. This is an analysis cohort, not an inference eligibility rule.
    """
    required = {
        "SEQN", "RIDAGEYR", "RIAGENDR", "RIDEXPRG", "DIQ010", "LBXGH", "LBXGLU",
        "WTSAF2YR", "SDMVSTRA", "SDMVPSU",
    }
    if not required <= set(components.columns):
        raise DatasetError("NHANES joined table is missing required columns")
    if components["SEQN"].duplicated().any():
        raise DatasetError("NHANES participant IDs must be unique after component joins")
    out = components.copy()
    counts: dict[str, int] = {"joined": int(len(out))}
    out = out[out["RIDAGEYR"].ge(20) & out["DIQ010"].isin([1, 2])]
    counts["adultKnownTarget"] = int(len(out))
    out = out[out["RIDEXPRG"].ne(1)]
    counts["afterKnownPregnancyExclusion"] = int(len(out))
    out = out[out[FEATURES].notna().all(axis=1) & out["WTSAF2YR"].gt(0)]
    counts["completeWeightedLabCases"] = int(len(out))
    if out.empty:
        raise DatasetError("No eligible complete cases remain")
    if not set(out["RIAGENDR"].dropna().unique()) <= {1.0, 2.0}:
        raise DatasetError("Unexpected NHANES sex code")
    out["target"] = (out["DIQ010"] == 1).astype(int)
    out["SEQN"] = out["SEQN"].astype(int)
    out["WTSAF2YR"] = pd.to_numeric(out["WTSAF2YR"], errors="raise").astype(float)
    out = out.reset_index(drop=True)
    counts["positive"] = int(out["target"].sum())
    counts["negative"] = int((out["target"] == 0).sum())
    counts["uniqueParticipants"] = int(out["SEQN"].nunique())
    counts["uniqueStrata"] = int(out["SDMVSTRA"].nunique())
    counts["uniqueStratumPsuPairs"] = int(out[["SDMVSTRA", "SDMVPSU"]].drop_duplicates().shape[0])
    return out, counts


def _weighted_metrics(y: np.ndarray, pred: np.ndarray, weight: np.ndarray) -> dict[str, Any]:
    tp = float(weight[(y == 1) & (pred == 1)].sum())
    tn = float(weight[(y == 0) & (pred == 0)].sum())
    fp = float(weight[(y == 0) & (pred == 1)].sum())
    fn = float(weight[(y == 1) & (pred == 0)].sum())
    div = lambda n, d: n / d if d else None
    precision = div(tp, tp + fp)
    recall = div(tp, tp + fn)
    specificity = div(tn, tn + fp)
    f1 = div(2 * precision * recall, precision + recall) if precision is not None and recall is not None else None
    total = tp + tn + fp + fn
    return {
        "accuracy": div(tp + tn, total), "precision": precision, "sensitivity": recall,
        "recall": recall, "specificity": specificity, "f1": f1,
        "weightedConfusionMatrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
    }


def _round_metrics(metrics: dict[str, Any]) -> dict[str, Any]:
    def rounded(value: Any) -> Any:
        if isinstance(value, dict):
            return {key: rounded(item) for key, item in value.items()}
        if isinstance(value, list):
            return [rounded(item) for item in value]
        if isinstance(value, (int, float, np.floating)):
            return round(float(value), 3 if isinstance(value, (int, np.integer)) else 4)
        return value
    return {key: rounded(value) for key, value in metrics.items()}


def _cluster_bootstrap(
    y: np.ndarray, pred: np.ndarray, score: np.ndarray, weight: np.ndarray,
    strata: np.ndarray, psu: np.ndarray, *, n_bootstrap: int, seed: int,
) -> dict[str, list[float] | None]:
    """Stratified PSU-with-replacement bootstrap; weights remain the NHANES design weights."""
    rng = np.random.default_rng(seed)
    clusters = [(s, p, np.flatnonzero((strata == s) & (psu == p)))
                for s in np.unique(strata)
                for p in np.unique(psu[strata == s])]
    by_stratum: dict[Any, list[tuple[Any, np.ndarray]]] = {}
    for s, p, indexes in clusters:
        if len(indexes):
            by_stratum.setdefault(s, []).append((p, indexes))
    samples: dict[str, list[float]] = {
        name: [] for name in ("accuracy", "precision", "sensitivity", "recall", "specificity", "f1", "rocAuc", "prAuc")
    }
    for _ in range(n_bootstrap):
        chosen: list[np.ndarray] = []
        for entries in by_stratum.values():
            draw = rng.integers(0, len(entries), size=len(entries))
            chosen.extend(entries[index][1] for index in draw)
        idx = np.concatenate(chosen)
        yy, pp, ss, ww = y[idx], pred[idx], score[idx], weight[idx]
        measured = _weighted_metrics(yy, pp, ww)
        try:
            roc = float(roc_auc_score(yy, ss, sample_weight=ww))
            pr = float(average_precision_score(yy, ss, sample_weight=ww))
        except ValueError:
            roc, pr = None, None
        for name in samples:
            value = roc if name == "rocAuc" else pr if name == "prAuc" else measured[name]
            if value is not None and np.isfinite(value):
                samples[name].append(float(value))
    intervals = {}
    for name, values in samples.items():
        intervals[name] = [round(float(x), 4) for x in np.quantile(values, [0.025, 0.975])] if values else None
    return intervals


def evaluate_cohort(cohort: pd.DataFrame, *, n_bootstrap: int = 1000, seed: int = SEED) -> dict[str, Any]:
    """Train fixed candidate models on a participant-level split and report held-out metrics.

    Model definitions are pre-specified and not selected/tuned on the test set. Fitting is
    survey-weighted. Test metrics use the fasting subsample weights; intervals resample PSUs
    within the released NHANES strata. Only aggregate metrics are returned; models are not saved.
    """
    if n_bootstrap < 20:
        raise ValueError("At least 20 bootstrap replicates are required")
    train, test = train_test_split(cohort, test_size=0.25, random_state=seed, stratify=cohort["target"])
    if set(train.SEQN) & set(test.SEQN):
        raise DatasetError("Participant leakage between training and held-out test sets")
    x_train, x_test = train[FEATURES], test[FEATURES]
    y_train, y_test = train["target"].to_numpy(), test["target"].to_numpy()
    w_train = train["WTSAF2YR"].to_numpy(dtype=float)
    w_test = test["WTSAF2YR"].to_numpy(dtype=float)
    w_train = w_train / w_train.mean()  # retain relative survey weights, improve numeric scale

    models = {
        "logisticRegression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, random_state=seed)),
        "randomForest": RandomForestClassifier(n_estimators=400, min_samples_leaf=10, random_state=seed, n_jobs=1),
    }
    fitted: dict[str, tuple[np.ndarray, np.ndarray]] = {}
    for name, model in models.items():
        if name == "logisticRegression":
            model.fit(x_train, y_train, logisticregression__sample_weight=w_train)
        else:
            model.fit(x_train, y_train, sample_weight=w_train)
        pred = model.predict(x_test)
        score = model.predict_proba(x_test)[:, 1]
        fitted[name] = (pred, score)

    majority = int(np.average(y_train, weights=train["WTSAF2YR"]) >= 0.5)
    predictions = {"majorityClassBaseline": (np.full(len(test), majority), np.full(len(test), float(majority)))}
    predictions.update(fitted)
    # Reference only: the app's existing report-rule thresholds. This target is prior diagnosis,
    # so the rule is not expected to be equivalent and is explicitly named a discordance baseline.
    predictions["reportRuleThresholdReference"] = (
        ((test["LBXGH"].to_numpy() >= 6.5) | (test["LBXGLU"].to_numpy() >= 126)).astype(int),
        np.maximum((test["LBXGH"].to_numpy() >= 6.5).astype(float), (test["LBXGLU"].to_numpy() >= 126).astype(float)),
    )

    result: dict[str, Any] = {
        "split": {"method": "stratified participant-level random split", "seed": seed,
                  "trainRows": int(len(train)), "testRows": int(len(test)),
                  "trainParticipants": int(train.SEQN.nunique()), "testParticipants": int(test.SEQN.nunique())},
        "label": "DIQ010: ever told by a doctor/health professional diabetes (1) versus no (2); not current clinical diagnosis",
        "features": FEATURES,
        "models": {},
    }
    for name, (pred, score) in predictions.items():
        measured = _weighted_metrics(y_test, pred, w_test)
        measured["rocAuc"] = float(roc_auc_score(y_test, score, sample_weight=w_test)) if len(np.unique(y_test)) == 2 else None
        measured["prAuc"] = float(average_precision_score(y_test, score, sample_weight=w_test)) if len(np.unique(y_test)) == 2 else None
        measured["confusionMatrix"] = {
            "tn": int(((y_test == 0) & (pred == 0)).sum()), "fp": int(((y_test == 0) & (pred == 1)).sum()),
            "fn": int(((y_test == 1) & (pred == 0)).sum()), "tp": int(((y_test == 1) & (pred == 1)).sum()),
        }
        measured["confidenceInterval95PsuBootstrap"] = _cluster_bootstrap(
            y_test, pred, score, w_test, test["SDMVSTRA"].to_numpy(), test["SDMVPSU"].to_numpy(),
            n_bootstrap=n_bootstrap, seed=seed + 1,
        )
        result["models"][name] = _round_metrics(measured)
    return result


def run_research_evaluation(data_dir: Path, *, n_bootstrap: int = 1000, seed: int = SEED) -> dict[str, Any]:
    components = load_components(data_dir)
    cohort, counts = prepare_cohort(components)
    result = evaluate_cohort(cohort, n_bootstrap=n_bootstrap, seed=seed)
    result["dataset"] = {
        "name": "NHANES 2017-2018 linked diabetes questionnaire and laboratory files",
        "source": SOURCE_URL,
        "fileSha256": file_hashes(data_dir),
        "cohortCounts": counts,
        "cohortDefinition": "Age 20+, DIQ010=1/2, not recorded currently pregnant, complete HbA1c and fasting glucose, positive fasting subsample weight.",
        "surveyWeight": "WTSAF2YR; training and test metrics use fasting subsample weights.",
        "intendedUse": "Offline statistical research only; not an individual diagnosis or user-facing prediction.",
    }
    result["limitations"] = [
        "The target is self-reported prior clinician diagnosis, not a current adjudicated diabetes diagnosis.",
        "US 2017-2018 sample; not externally validated for HealthNova users or other populations.",
        "Only complete cases with both exact report lab features and positive fasting-subsample weights are included.",
        "NHANES public-use data may be used for statistical analysis/reporting only; do not deploy individual predictions without a written determination that use is permitted.",
        "Current pregnancy exclusion depends on NHANES examination data; HealthNova report upload does not provide a validated pregnancy-status eligibility check.",
        "An observational held-out test does not establish clinical utility, diagnosis, calibration, or transportability.",
    ]
    return result
