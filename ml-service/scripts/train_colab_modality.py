"""Train a research image classifier from class folders with ImageNet EfficientNet-B0.

Expected input layout::

    DATA_DIR/
      class_a/ image files...
      class_b/ image files...

The trainer creates a stratified image-level 80/20 train/validation split and
writes best_checkpoint.pt, idx_to_class.json, and evaluation_metrics.json to
./out/<modality>/. It does not read or write Parquet files.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import random
import re
import tempfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
from torch import nn
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms
from torchvision.models import EfficientNet_B0_Weights, efficientnet_b0


IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png"}
CLASS_ORDERS = {
    "skin-lesion": ("AKIEC", "BCC", "BKL", "DF", "MEL", "NV", "VASC"),
    "breast-ultrasound": ("benign", "malignant", "normal"),
    "retinal-fundus": ("no_dr", "mild", "moderate", "severe", "proliferative_dr"),
}
IMAGE_TRANSFORM = transforms.Compose(
    [
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ]
)


class ClassFolderImages(Dataset):
    """Load indexed RGB images from a list of (path, class-index) rows."""

    def __init__(self, rows: list[tuple[Path, int]]) -> None:
        self.rows = rows

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, index: int) -> tuple[torch.Tensor, int]:
        path, label = self.rows[index]
        with Image.open(path) as source:
            image = source.convert("RGB")
        try:
            return IMAGE_TRANSFORM(image), label
        finally:
            image.close()


def discover_images(data_dir: Path, modality: str) -> tuple[tuple[str, ...], list[tuple[Path, int]]]:
    """Discover supported images below one directory per class."""
    if not data_dir.is_dir():
        raise FileNotFoundError(f"Dataset directory does not exist: {data_dir}")
    class_dirs = sorted((path for path in data_dir.iterdir() if path.is_dir()), key=lambda path: path.name.casefold())
    found_names = {path.name for path in class_dirs}
    expected = CLASS_ORDERS.get(modality.replace("_", "-"))
    if expected is not None:
        if found_names != set(expected):
            missing = sorted(set(expected) - found_names)
            extra = sorted(found_names - set(expected))
            raise ValueError(f"Expected class folders for {modality}; missing={missing}, extra={extra}")
        class_names = expected
    else:
        class_names = tuple(path.name for path in class_dirs)
    if len(class_names) < 2:
        raise ValueError("The dataset must contain at least two class subdirectories.")

    rows: list[tuple[Path, int]] = []
    for label, class_name in enumerate(class_names):
        class_dir = data_dir / class_name
        images = [
            path for path in sorted(class_dir.rglob("*"))
            if path.is_file()
            and path.suffix.lower() in IMAGE_EXTENSIONS
            and not (path.suffix.lower() == ".png" and "_mask" in path.stem.lower())
        ]
        if len(images) < 2:
            raise ValueError(f"Class '{class_name}' needs at least two JPG/JPEG/PNG images; found {len(images)}.")
        rows.extend((path, label) for path in images)
    counts = Counter(label for _, label in rows)
    if math.ceil(len(rows) * 0.2) < len(class_names):
        raise ValueError("At least one validation image per class is required for a stratified 80/20 split.")
    return tuple(class_names), rows


def atomic_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary: Path | None = None
    try:
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as stream:
            temporary = Path(stream.name)
            json.dump(payload, stream, indent=2, ensure_ascii=False)
            stream.write("\n")
        os.replace(temporary, path)
    finally:
        if temporary is not None and temporary.exists():
            temporary.unlink()


def evaluate(model: nn.Module, loader: DataLoader, device: torch.device, class_names: tuple[str, ...], criterion: nn.Module) -> dict:
    model.eval()
    actual: list[int] = []
    predicted: list[int] = []
    weighted_losses: list[float] = []
    with torch.inference_mode():
        for images, labels in loader:
            images, labels = images.to(device), labels.to(device)
            logits = model(images)
            weighted_losses.append(float(criterion(logits, labels).item()) * len(labels))
            actual.extend(labels.cpu().tolist())
            predicted.extend(logits.argmax(dim=1).cpu().tolist())
    precision, recall, f1, support = precision_recall_fscore_support(
        actual, predicted, labels=list(range(len(class_names))), zero_division=0
    )
    return {
        "loss": float(sum(weighted_losses) / len(actual)),
        "accuracy": float(accuracy_score(actual, predicted)),
        "macroPrecision": float(np.mean(precision)),
        "macroRecall": float(np.mean(recall)),
        "macroF1": float(np.mean(f1)),
        "perClass": {
            name: {
                "support": int(support[index]),
                "precision": float(precision[index]),
                "recall": float(recall[index]),
                "f1": float(f1[index]),
            }
            for index, name in enumerate(class_names)
        },
        "confusionMatrixRowsActualColumnsPredicted": confusion_matrix(
            actual, predicted, labels=list(range(len(class_names)))
        ).tolist(),
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--modality", required=True, help="Output name, e.g. retinal_fundus or chest_xray")
    parser.add_argument("--data-dir", required=True, type=Path, help="Root with one image subdirectory per class")
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--seed", type=int, default=20270102)
    parser.add_argument("--num-workers", type=int, default=2)
    parser.add_argument("--device", choices=("auto", "cpu", "cuda"), default="auto")
    return parser.parse_args()


def save_checkpoint(path: Path, model: nn.Module) -> None:
    temporary: Path | None = None
    try:
        with tempfile.NamedTemporaryFile("wb", dir=path.parent, delete=False) as stream:
            temporary = Path(stream.name)
            torch.save({key: value.detach().cpu() for key, value in model.state_dict().items()}, stream)
        os.replace(temporary, path)
    finally:
        if temporary is not None and temporary.exists():
            temporary.unlink()


def main() -> None:
    args = parse_args()
    modality = args.modality.strip().lower()
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", modality):
        raise ValueError("modality must contain only lowercase letters, digits, underscores, and hyphens")
    if args.epochs < 1 or args.batch_size < 1 or args.num_workers < 0 or args.seed < 0:
        raise ValueError("epochs and batch size must be positive; workers and seed cannot be negative")

    data_dir = args.data_dir.expanduser().resolve()
    class_names, rows = discover_images(data_dir, modality)
    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(args.seed)
    device = torch.device("cuda" if args.device == "auto" and torch.cuda.is_available() else "cpu") if args.device == "auto" else torch.device(args.device)
    if device.type == "cuda" and not torch.cuda.is_available():
        raise RuntimeError("CUDA was requested but is unavailable")

    indices = np.arange(len(rows))
    labels = np.asarray([label for _, label in rows])
    train_indices, validation_indices = train_test_split(
        indices, test_size=0.2, random_state=args.seed, stratify=labels
    )
    train_rows = [rows[int(index)] for index in train_indices]
    validation_rows = [rows[int(index)] for index in validation_indices]
    train_counts = np.bincount([label for _, label in train_rows], minlength=len(class_names))
    if np.any(train_counts == 0):
        raise ValueError("The stratified training split must contain images from every class.")
    class_weights = torch.tensor(
        len(train_rows) / (len(class_names) * train_counts), dtype=torch.float32, device=device
    )

    generator = torch.Generator().manual_seed(args.seed)
    train_loader = DataLoader(
        ClassFolderImages(train_rows), batch_size=args.batch_size, shuffle=True,
        num_workers=args.num_workers, pin_memory=device.type == "cuda", generator=generator,
    )
    validation_loader = DataLoader(
        ClassFolderImages(validation_rows), batch_size=args.batch_size, shuffle=False,
        num_workers=args.num_workers, pin_memory=device.type == "cuda",
    )
    model = efficientnet_b0(weights=EfficientNet_B0_Weights.IMAGENET1K_V1)
    model.classifier[1] = nn.Linear(model.classifier[1].in_features, len(class_names))
    model = model.to(device)
    criterion = nn.CrossEntropyLoss(weight=class_weights)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-4)

    output_dir = Path.cwd() / "out" / modality
    output_dir.mkdir(parents=True, exist_ok=True)
    best_f1 = -1.0
    best_epoch = 0
    best_metrics: dict | None = None
    for epoch in range(1, args.epochs + 1):
        model.train()
        total_loss = 0.0
        total_images = 0
        for images, batch_labels in train_loader:
            images, batch_labels = images.to(device), batch_labels.to(device)
            optimizer.zero_grad(set_to_none=True)
            loss = criterion(model(images), batch_labels)
            if not torch.isfinite(loss):
                raise RuntimeError(f"Non-finite training loss at epoch {epoch}")
            loss.backward()
            optimizer.step()
            total_loss += float(loss.item()) * len(batch_labels)
            total_images += len(batch_labels)
        metrics = evaluate(model, validation_loader, device, class_names, criterion)
        print(
            f"epoch={epoch}/{args.epochs} train_loss={total_loss / total_images:.5f} "
            f"val_accuracy={metrics['accuracy']:.5f} val_macro_f1={metrics['macroF1']:.5f}",
            flush=True,
        )
        if metrics["macroF1"] > best_f1:
            best_f1, best_epoch, best_metrics = metrics["macroF1"], epoch, metrics
            save_checkpoint(output_dir / "best_checkpoint.pt", model)

    if best_metrics is None:
        raise RuntimeError("Training did not produce a validation checkpoint")
    atomic_json(output_dir / "idx_to_class.json", {str(index): name for index, name in enumerate(class_names)})
    report = {
        "modelName": f"{modality} EfficientNet-B0",
        "modelVersion": f"efficientnet-b0-{modality}-seed-{args.seed}",
        "dataset": "Class-folder image dataset supplied with --data-dir; provenance not asserted by this trainer.",
        "split": "Stratified image-level 80/20 train/validation split",
        "seed": args.seed,
        "classOrder": list(class_names),
        "architecture": "torchvision EfficientNet-B0",
        "input": {"size": [224, 224], "color": "RGB", "normalizationMean": [0.485, 0.456, 0.406], "normalizationStd": [0.229, 0.224, 0.225]},
        "initialization": "ImageNet-1K V1",
        "training": {
            "epochsCompleted": args.epochs,
            "bestEpoch": best_epoch,
            "batchSize": args.batch_size,
            "learningRate": 1e-4,
            "optimizer": "AdamW",
            "loss": "class-weighted CrossEntropyLoss",
            "trainImages": len(train_rows),
            "validationImages": len(validation_rows),
            "trainClassCounts": {name: int(train_counts[index]) for index, name in enumerate(class_names)},
        },
        "validation": best_metrics,
        "trainedAtUtc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "intendedUse": "Research and educational use only; not a medical diagnosis.",
    }
    atomic_json(output_dir / "evaluation_metrics.json", report)
    print(f"best_epoch={best_epoch} artifacts={output_dir}", flush=True)


if __name__ == "__main__":
    main()
