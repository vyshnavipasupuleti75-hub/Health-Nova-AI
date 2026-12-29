"""Single source of truth for the model's input features, units and validation ranges.

The ILPD model only accepts the features below. Nothing else (and nothing guessed) ever reaches it.
Units match the UCI ILPD data: bilirubin mg/dL, enzymes IU/L (= U/L), proteins g/dL.
"""
from __future__ import annotations

# name -> (unit, minimum plausible, maximum plausible). Ranges only reject impossible input;
# they are deliberately wider than the training data. Values outside the *training* range are flagged separately.
FEATURES: dict[str, tuple[str, float, float]] = {
    "age": ("years", 1, 120),
    "total_bilirubin": ("mg/dL", 0.05, 80),
    "direct_bilirubin": ("mg/dL", 0.0, 40),
    "alp": ("U/L", 5, 5000),
    "alt": ("U/L", 1, 10000),
    "ast": ("U/L", 1, 10000),
    "total_protein": ("g/dL", 2, 14),
    "albumin": ("g/dL", 0.5, 7),
}
SEXES = ("Male", "Female")
RAW_FEATURES = ["age", "sex", *[k for k in FEATURES if k != "age"]]
NUMERIC_RAW = list(FEATURES)

# Columns of the UCI file (it has no header row), in file order.
UCI_COLUMNS = ["age", "sex", "total_bilirubin", "direct_bilirubin", "alp", "alt", "ast",
               "total_protein", "albumin", "ag_ratio_reported", "selector"]
# Model inputs after feature engineering (see features.engineer).
MODEL_FEATURES = ["age", "is_male", "total_bilirubin", "direct_bilirubin", "direct_fraction",
                  "alp", "alt", "ast", "ast_alt_ratio", "total_protein", "albumin", "ag_ratio"]
