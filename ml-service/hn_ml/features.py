from __future__ import annotations

import numpy as np
import pandas as pd

from .schema import MODEL_FEATURES

_EPS = 1e-6


def engineer(df: pd.DataFrame) -> pd.DataFrame:
    """Row-wise feature engineering. Uses only the row's own values, so it cannot leak across splits.

    The albumin/globulin ratio is derived as albumin / (total protein - albumin) instead of using the
    reported ILPD column, because a lab report states albumin and total protein far more often than
    the ratio, and the derivation agrees with the reported column on this dataset (see docs).
    A non-positive globulin gives NaN, which the train-fitted imputer handles during training;
    at prediction time such input is rejected as implausible.
    """
    out = pd.DataFrame(index=df.index)
    out["age"] = df["age"].astype(float)
    out["is_male"] = (df["sex"] == "Male").astype(float)
    out["total_bilirubin"] = df["total_bilirubin"].astype(float)
    out["direct_bilirubin"] = df["direct_bilirubin"].astype(float)
    out["direct_fraction"] = out["direct_bilirubin"] / (out["total_bilirubin"] + _EPS)
    out["alp"] = df["alp"].astype(float)
    out["alt"] = df["alt"].astype(float)
    out["ast"] = df["ast"].astype(float)
    out["ast_alt_ratio"] = out["ast"] / (out["alt"] + _EPS)
    out["total_protein"] = df["total_protein"].astype(float)
    out["albumin"] = df["albumin"].astype(float)
    globulin = (df["total_protein"] - df["albumin"]).astype(float)
    out["ag_ratio"] = np.where(globulin > 0.05, df["albumin"] / globulin.where(globulin > 0.05), np.nan)
    return out[MODEL_FEATURES]
