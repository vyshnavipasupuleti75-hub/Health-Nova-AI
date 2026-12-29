"""How good can ANY standard model get on the ILPD data? Uses the TRAIN + VALIDATION splits only (the test split is never read).

    cd ml-service ; python scripts/model_ceiling.py

Purpose: decide, without touching the test set, whether the 92% accuracy target is limited by the model or by the data.
Repeated stratified 5-fold cross-validation on train+validation (456 records), same cleaning and features as the real pipeline.
"""
import warnings
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.ensemble import ExtraTreesClassifier, GradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import RepeatedStratifiedKFold
from sklearn.metrics import accuracy_score, roc_auc_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler
from sklearn.svm import SVC
from xgboost import XGBClassifier

from hn_ml import data as data_mod
from hn_ml.features import engineer
from hn_ml.schema import RAW_FEATURES
from hn_ml.train import SEED, split

warnings.filterwarnings("ignore")
df = data_mod.clean(data_mod.load_raw())
train, val, _test_never_used = split(df)
dev = pd.concat([train, val])
y = dev["y"].reset_index(drop=True)
X = dev[RAW_FEATURES].reset_index(drop=True)
print(f"records used: {len(dev)} (train+validation); liver-patient share {y.mean():.3f}; always-majority accuracy {max(y.mean(), 1 - y.mean()):.3f}")


def pipe(model, scale=False):
    steps = [("engineer", FunctionTransformer(engineer)), ("impute", SimpleImputer(strategy="median"))]
    if scale:
        steps.append(("scale", StandardScaler()))
    return Pipeline(steps + [("model", model)])


CANDIDATES = {
    "Logistic regression": pipe(LogisticRegression(max_iter=2000, class_weight="balanced"), scale=True),
    "SVM (RBF)": pipe(SVC(probability=True, class_weight="balanced", random_state=SEED), scale=True),
    "Random Forest": pipe(RandomForestClassifier(n_estimators=400, min_samples_leaf=3, class_weight="balanced", random_state=SEED, n_jobs=1)),
    "Extra Trees": pipe(ExtraTreesClassifier(n_estimators=400, min_samples_leaf=3, class_weight="balanced", random_state=SEED, n_jobs=1)),
    "Gradient Boosting": pipe(GradientBoostingClassifier(random_state=SEED)),
    "XGBoost": pipe(XGBClassifier(n_estimators=150, max_depth=3, learning_rate=0.05, subsample=0.8, colsample_bytree=0.8, eval_metric="logloss", n_jobs=1, random_state=SEED)),
}
cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=3, random_state=SEED)
print(f"\n{'model':22s} {'ROC-AUC':>15s} {'accuracy@0.5':>15s} {'best-threshold acc*':>20s}")
for name, model in CANDIDATES.items():
    aucs, accs, best = [], [], []
    for tr, va in cv.split(X, y):
        m = clone(model).fit(X.iloc[tr], y.iloc[tr])
        p = m.predict_proba(X.iloc[va])[:, 1]
        aucs.append(roc_auc_score(y.iloc[va], p)); accs.append(accuracy_score(y.iloc[va], p >= 0.5))
        best.append(max(accuracy_score(y.iloc[va], p >= t) for t in np.linspace(0.05, 0.95, 19)))  # optimistic upper bound
    f = lambda v: f"{np.mean(v):.3f} ± {np.std(v):.3f}"
    print(f"{name:22s} {f(aucs):>15s} {f(accs):>15s} {f(best):>20s}")
print("\n* best-threshold accuracy picks the threshold on the same fold it is scored on, so it is an optimistic UPPER BOUND, not a result.")
