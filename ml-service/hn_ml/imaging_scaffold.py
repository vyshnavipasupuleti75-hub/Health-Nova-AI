"""Shared artifact contract for image modalities awaiting a real trained model."""
from pathlib import Path

DISCLAIMER = "Research and educational use only — not a medical diagnosis."


class ImagingModelUnavailable(RuntimeError):
    pass


def load_scaffold_model(model_dir: Path, modality: str):
    required = (model_dir / "best_checkpoint.pt", model_dir / "idx_to_class.json", model_dir / "evaluation_metrics.json")
    missing = [path.name for path in required if not path.is_file()]
    if missing:
        raise ImagingModelUnavailable(f"{modality} artifacts are missing: {', '.join(missing)}")
    raise ImagingModelUnavailable(f"{modality} inference is scaffolded but has no implemented model architecture")
