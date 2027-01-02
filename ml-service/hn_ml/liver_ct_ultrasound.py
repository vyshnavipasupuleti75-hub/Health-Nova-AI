"""Default-off liver CT/ultrasound research model scaffold."""
from pathlib import Path
from .imaging_scaffold import DISCLAIMER, ImagingModelUnavailable, load_scaffold_model

MODEL_DIR = Path(__file__).resolve().parents[1] / "models" / "liver-ct-ultrasound"

def load_model():
    return load_scaffold_model(MODEL_DIR, "liver CT/ultrasound")
