"""Data audit + fair model comparison on the ILPD data. The TEST split is never read for model comparison.

    cd ml-service ; PYTHONPATH=. python scripts/audit_and_compare.py

Part 1 (audit): exact and near duplicates, identical features with conflicting labels, missing values, class balance,
    and a split-overlap check (does any train row also appear in validation/test?).
Part 2 (comparison): NESTED repeated stratified cross-validation on train+validation only. For every outer fold the
    hyper-parameters are tuned by an inner 3-fold grid search on the outer-training rows, so the outer-validation rows
    never influence tuning. Reports accuracy, balanced accuracy, precision, recall, specificity, F1 and ROC-AUC, plus a
    sensitivity-priority operating point (threshold chosen on inner out-of-fold scores to reach >= 90% recall).
Results are written to reports/model_comparison.json; nothing is hardcoded.
"""
import json
import warnings
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.ensemble import ExtraTreesClassifier, GradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, balanced_accuracy_score, f1_score, precision_score, recall_score,
                             roc_auc_score)
from sklearn.model_selection import GridSearchCV, RepeatedStratifiedKFold, StratifiedKFold, cross_val_predict
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler
from sklearn.svm import SVC
from xgboost import XGBClassifier

from hn_ml import data as data_mod
from hn_ml.features import engineer
from hn_ml.schema import NUMERIC_RAW, RAW_FEATURES
from hn_ml.train import SEED, split

warnings.filterwarnings("ignore")
OUT = Path(__file__).resolve().parent.parent / "reports" / "model_comparison.json"

raw = data_mod.load_raw()
df = data_mod.clean(raw)
train, val, test = split(df)

# ---------------------------------------------------------------- Part 1: audit
key = RAW_FEATURES
def rows_key(frame):
    return set(map(tuple, frame[key].round(4).astype(str).values))
conflict = raw.drop_duplicates().groupby(RAW_FEATURES[:1] + RAW_FEATURES[1:])["selector"].nunique()
rounded = raw.copy()
rounded[NUMERIC_RAW] = rounded[NUMERIC_RAW].round(0)  # near duplicates: same values to whole units
audit = {
    "rowsRaw": int(len(raw)), "rowsAfterDedupe": int(len(df)),
    "exactDuplicateRows": int(raw.duplicated().sum()),
    "duplicateFeatureRowsWithConflictingLabels": int((conflict > 1).sum()),
    "nearDuplicateRowsAfterRounding": int(rounded.duplicated(subset=RAW_FEATURES).sum()),
    "missingValues": {k: int(v) for k, v in raw.isna().sum().items() if v},
    "classCounts": {"liverPatient": int((df["y"] == 1).sum()), "nonLiverPatient": int((df["y"] == 0).sum())},
    "majorityClassShare": float(max(df["y"].mean(), 1 - df["y"].mean())),
    "splitOverlap": {"trainVsValidation": len(rows_key(train) & rows_key(val)), "trainVsTest": len(rows_key(train) & rows_key(test)),
                     "validationVsTest": len(rows_key(val) & rows_key(test))},
    "patientIdentifierAvailable": False,
    "leakageNotes": [
        "No patient identifier in ILPD: patient-level overlap between splits cannot be ruled out or measured.",
        "Imputation medians and scaling are fitted inside the pipeline on training rows only.",
        "The test split is not used by this script.",
    ],
}
print(json.dumps(audit, indent=2))

# ---------------------------------------------------------------- Part 2: nested CV on train+validation
dev = pd.concat([train, val]).reset_index(drop=True)
X, y = dev[RAW_FEATURES], dev["y"]
print(f"\ndevelopment rows: {len(dev)}; majority-class accuracy {max(y.mean(), 1 - y.mean()):.3f}")


def pipe(model, scale=False):
    steps = [("engineer", FunctionTransformer(engineer)), ("impute", SimpleImputer(strategy="median"))]
    if scale:
        steps.append(("scale", StandardScaler()))
    return Pipeline(steps + [("model", model)])


spw = float((y == 0).sum() / (y == 1).sum())
CANDIDATES = {
    "Logistic regression": (pipe(LogisticRegression(max_iter=3000, class_weight="balanced"), True), {"model__C": [0.03, 0.1, 0.3, 1, 3]}),
    "SVM (RBF)": (pipe(SVC(probability=True, class_weight="balanced", random_state=SEED), True), {"model__C": [0.3, 1, 3], "model__gamma": ["scale", 0.03]}),
    "Random Forest": (pipe(RandomForestClassifier(n_estimators=300, class_weight="balanced", random_state=SEED, n_jobs=1)),
                      {"model__max_depth": [4, 8, None], "model__min_samples_leaf": [2, 5, 10]}),
    "Extra Trees": (pipe(ExtraTreesClassifier(n_estimators=300, class_weight="balanced", random_state=SEED, n_jobs=1)),
                    {"model__max_depth": [4, 8, None], "model__min_samples_leaf": [2, 5, 10]}),
    "Gradient Boosting": (pipe(GradientBoostingClassifier(random_state=SEED)),
                          {"model__n_estimators": [50, 150], "model__max_depth": [1, 2, 3], "model__learning_rate": [0.05]}),
    "XGBoost": (pipe(XGBClassifier(eval_metric="logloss", n_jobs=1, random_state=SEED, tree_method="hist", subsample=0.8, colsample_bytree=0.8)),
                {"model__n_estimators": [100, 250], "model__max_depth": [2, 3], "model__learning_rate": [0.03, 0.1]}),
}


def metrics(yt, p, thr):
    yp = (p >= thr).astype(int)
    tn = int(((yt == 0) & (yp == 0)).sum()); fp = int(((yt == 0) & (yp == 1)).sum())
    return {"accuracy": accuracy_score(yt, yp), "balancedAccuracy": balanced_accuracy_score(yt, yp),
            "precision": precision_score(yt, yp, zero_division=0), "recall": recall_score(yt, yp, zero_division=0),
            "specificity": tn / (tn + fp) if tn + fp else 0.0, "f1": f1_score(yt, yp, zero_division=0), "rocAuc": roc_auc_score(yt, p)}


def sensitivity_threshold(oof, yt, target=0.90):
    grid = np.linspace(0.05, 0.95, 91)
    ok = [t for t in grid if recall_score(yt, (oof >= t).astype(int)) >= target]
    return max(ok) if ok else 0.05


outer = RepeatedStratifiedKFold(n_splits=5, n_repeats=2, random_state=SEED)
results = {}
for name, (model, grid) in CANDIDATES.items():
    at05, atsens = [], []
    for tr, va in outer.split(X, y):
        Xtr, ytr, Xva, yva = X.iloc[tr], y.iloc[tr], X.iloc[va], y.iloc[va].values
        gs = GridSearchCV(clone(model), grid, scoring="roc_auc", cv=StratifiedKFold(3, shuffle=True, random_state=SEED), n_jobs=4).fit(Xtr, ytr)
        p = gs.best_estimator_.predict_proba(Xva)[:, 1]
        at05.append(metrics(yva, p, 0.5))
        oof = cross_val_predict(clone(gs.best_estimator_), Xtr, ytr, cv=StratifiedKFold(5, shuffle=True, random_state=SEED), method="predict_proba")[:, 1]
        atsens.append(metrics(yva, p, sensitivity_threshold(oof, ytr.values)))
    agg = lambda rows: {k: {"mean": float(np.mean([r[k] for r in rows])), "std": float(np.std([r[k] for r in rows]))} for k in rows[0]}
    results[name] = {"threshold0.5": agg(at05), "sensitivityPriority": agg(atsens)}
    a = results[name]["threshold0.5"]; s = results[name]["sensitivityPriority"]
    print(f"{name:20s} acc {a['accuracy']['mean']:.3f} bal-acc {a['balancedAccuracy']['mean']:.3f} recall {a['recall']['mean']:.3f} "
          f"spec {a['specificity']['mean']:.3f} AUC {a['rocAuc']['mean']:.3f} | sens-priority: recall {s['recall']['mean']:.3f} spec {s['specificity']['mean']:.3f} acc {s['accuracy']['mean']:.3f}")

best_acc = max(r["threshold0.5"]["accuracy"]["mean"] for r in results.values())
report = {
    "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    "dataset": "ILPD (UCI #225), duplicates removed", "developmentRows": int(len(dev)),
    "evaluation": "nested repeated stratified CV (outer 5 folds x 2 repeats, inner 3-fold grid search on ROC-AUC) on train+validation; test split untouched",
    "majorityClassAccuracy": float(max(y.mean(), 1 - y.mean())), "targetAccuracy": 0.92,
    "bestMeanAccuracyAcrossModels": float(best_acc), "targetReached": bool(best_acc >= 0.92),
    "audit": audit, "models": results,
}
OUT.parent.mkdir(exist_ok=True)
OUT.write_text(json.dumps(report, indent=2), encoding="utf-8")
print(f"\nbest mean accuracy across models: {best_acc:.3f} (target 0.92 reached: {best_acc >= 0.92})\nwritten: {OUT}")
