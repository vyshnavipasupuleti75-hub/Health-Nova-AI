from __future__ import annotations

from pathlib import Path

import pandas as pd

from .schema import FEATURES, SEXES, UCI_COLUMNS

RAW_DIR = Path(__file__).resolve().parent.parent / "data" / "raw"
ILPD_CSV = RAW_DIR / "Indian Liver Patient Dataset (ILPD).csv"


class DataError(ValueError):
    pass


def load_raw(path: Path = ILPD_CSV) -> pd.DataFrame:
    """Load the UCI ILPD file and verify its schema."""
    if not Path(path).exists():
        raise DataError(f"Dataset file not found: {path}. See docs/ML.md for the download step.")
    df = pd.read_csv(path, header=None, names=UCI_COLUMNS)
    if df.shape[1] != len(UCI_COLUMNS):
        raise DataError("Unexpected number of columns in ILPD file")
    return df


def audit(df: pd.DataFrame) -> dict:
    """Facts about the raw data, recorded in the model card (nothing here modifies the data)."""
    return {
        "rows": int(len(df)),
        "exactDuplicateRows": int(df.duplicated().sum()),
        "missingByColumn": {k: int(v) for k, v in df.isna().sum().items() if v},
        "rawClassCounts": {str(k): int(v) for k, v in df["selector"].value_counts().sort_index().items()},
        "sexCounts": {str(k): int(v) for k, v in df["sex"].value_counts().items()},
        "ageRange": [int(df["age"].min()), int(df["age"].max())],
    }


def clean(df: pd.DataFrame) -> pd.DataFrame:
    """Validate the target and categories, drop invalid rows and exact duplicates.

    Target: UCI 'Selector' 1 = liver patient, 2 = non-liver patient -> y = 1 for liver patient.
    Exact duplicates are dropped *before* splitting so a copy of a record cannot sit in both train and test.
    ILPD has no patient identifier, so patient-level grouping is impossible; this is a documented limitation.
    """
    if not set(df["selector"].unique()) <= {1, 2}:
        raise DataError("Target column 'selector' has values other than 1 and 2")
    if not set(df["sex"].unique()) <= set(SEXES):
        raise DataError("Unexpected sex category in ILPD")
    out = df.drop_duplicates().copy()
    for name, (_, lo, hi) in FEATURES.items():
        bad = out[name].notna() & ~out[name].between(lo, hi)
        if bad.any():
            raise DataError(f"{int(bad.sum())} record(s) have impossible {name} values")
    out["y"] = (out["selector"] == 1).astype(int)
    return out.reset_index(drop=True)
