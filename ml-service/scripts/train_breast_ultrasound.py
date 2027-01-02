"""Train BUSI benign/malignant/normal classification with EfficientNet-B0."""
from __future__ import annotations

import argparse
import json
import os
import random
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


CLASSES = ("benign", "malignant", "normal")
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png"}
OUTPUT_DIR = Path(__file__).resolve().parents[1] / "models" / "breast-ultrasound"
TRANSFORM = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])


def atomic_json(path: Path, value: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as stream:
        temporary = Path(stream.name)
        json.dump(value, stream, indent=2)
        stream.write("\n")
    os.replace(temporary, path)


class BusImages(Dataset):
    def __init__(self, rows: list[tuple[Path, int]]):
        self.rows = rows

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, index: int):
        path, label = self.rows[index]
        with Image.open(path) as source:
            image = source.convert("RGB")
        try:
            return TRANSFORM(image), label
        finally:
            image.close()


def discover_images(data_dir: Path) -> list[tuple[Path, int]]:
    rows = []
    class_index = {name: index for index, name in enumerate(CLASSES)}
    for class_name, index in class_index.items():
        class_dir = data_dir / class_name
        if not class_dir.is_dir():
            raise FileNotFoundError(f"Expected class directory is missing: {class_dir}")
        for path in sorted(class_dir.rglob("*")):
            if not path.is_file() or path.suffix.lower() not in IMAGE_EXTENSIONS:
                continue
            if path.suffix.lower() == ".png" and "_mask" in path.stem.lower():
                continue
            rows.append((path, index))
    counts = Counter(label for _, label in rows)
    if any(counts[index] < 2 for index in range(len(CLASSES))):
        raise ValueError("Each class needs at least two non-mask images for a stratified 80/20 split.")
    if not rows:
        raise ValueError(f"No supported images found under {data_dir}")
    return rows


def evaluate(model: nn.Module, loader: DataLoader, device: torch.device, criterion: nn.Module) -> dict:
    model.eval()
    actual, predicted, losses = [], [], []
    with torch.inference_mode():
        for images, labels in loader:
            images, labels = images.to(device), labels.to(device)
            logits = model(images)
            losses.append(float(criterion(logits, labels).item()) * len(labels))
            actual.extend(labels.cpu().tolist())
            predicted.extend(logits.argmax(dim=1).cpu().tolist())
    precision, recall, f1, support = precision_recall_fscore_support(
        actual, predicted, labels=list(range(len(CLASSES))), zero_division=0
    )
    return {
        "loss": float(sum(losses) / len(actual)),
        "accuracy": float(accuracy_score(actual, predicted)),
        "macroPrecision": float(np.mean(precision)),
        "macroRecall": float(np.mean(recall)),
        "macroF1": float(np.mean(f1)),
        "perClass": {
            name: {"support": int(support[i]), "precision": float(precision[i]), "recall": float(recall[i]), "f1": float(f1[i])}
            for i, name in enumerate(CLASSES)
        },
        "confusionMatrixRowsActualColumnsPredicted": confusion_matrix(
            actual, predicted, labels=list(range(len(CLASSES)))
        ).tolist(),
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, required=True, help="BUSI root containing benign/, malignant/, and normal/ folders")
    parser.add_argument("--epochs", type=int, default=20)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--learning-rate", type=float, default=1e-4)
    parser.add_argument("--seed", type=int, default=20270101)
    parser.add_argument("--num-workers", type=int, default=0)
    parser.add_argument("--threads", type=int, default=8)
    parser.add_argument("--device", choices=("auto", "cpu", "cuda"), default="auto")
    parser.add_argument("--no-pretrained", action="store_true", help="Initialize without ImageNet weights")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    data_dir = args.data_dir.expanduser().resolve()
    if args.epochs < 1 or args.batch_size < 1 or args.num_workers < 0 or args.threads < 1 or args.learning_rate <= 0:
        raise ValueError("epochs, batch size, and learning rate must be positive; workers cannot be negative")
    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)
    torch.set_num_threads(args.threads)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(args.seed)
    torch.backends.cudnn.deterministic = True
    torch.backends.cudnn.benchmark = False
    device = torch.device("cuda" if args.device == "auto" and torch.cuda.is_available() else "cpu") if args.device == "auto" else torch.device(args.device)
    if device.type == "cuda" and not torch.cuda.is_available():
        raise RuntimeError("CUDA was requested but is unavailable")

    rows = discover_images(data_dir)
    indices = np.arange(len(rows))
    labels = np.asarray([label for _, label in rows])
    train_idx, validation_idx = train_test_split(indices, test_size=0.2, random_state=args.seed, stratify=labels)
    train_rows = [rows[int(i)] for i in train_idx]
    validation_rows = [rows[int(i)] for i in validation_idx]
    train_counts = np.bincount([label for _, label in train_rows], minlength=len(CLASSES))
    class_weights = torch.tensor(len(train_rows) / (len(CLASSES) * train_counts), dtype=torch.float32, device=device)

    generator = torch.Generator().manual_seed(args.seed)
    train_loader = DataLoader(BusImages(train_rows), batch_size=args.batch_size, shuffle=True, num_workers=args.num_workers, pin_memory=device.type == "cuda", generator=generator)
    validation_loader = DataLoader(BusImages(validation_rows), batch_size=args.batch_size, shuffle=False, num_workers=args.num_workers, pin_memory=device.type == "cuda")
    weights = None if args.no_pretrained else EfficientNet_B0_Weights.IMAGENET1K_V1
    model = efficientnet_b0(weights=weights)
    model.classifier[1] = nn.Linear(model.classifier[1].in_features, len(CLASSES))
    model = model.to(device)
    criterion = nn.CrossEntropyLoss(weight=class_weights)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.learning_rate)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    atomic_json(OUTPUT_DIR / "idx_to_class.json", {str(index): name for index, name in enumerate(CLASSES)})
    best_f1 = -1.0
    best_epoch = 0
    best_metrics = None
    for epoch in range(1, args.epochs + 1):
        model.train()
        for images, labels_batch in train_loader:
            images, labels_batch = images.to(device), labels_batch.to(device)
            optimizer.zero_grad(set_to_none=True)
            loss = criterion(model(images), labels_batch)
            if not torch.isfinite(loss):
                raise RuntimeError(f"Non-finite training loss at epoch {epoch}")
            loss.backward()
            optimizer.step()
        validation = evaluate(model, validation_loader, device, criterion)
        print(f"epoch={epoch}/{args.epochs} val_loss={validation['loss']:.5f} val_accuracy={validation['accuracy']:.5f} val_macro_f1={validation['macroF1']:.5f}", flush=True)
        if validation["macroF1"] > best_f1:
            best_f1, best_epoch, best_metrics = validation["macroF1"], epoch, validation
            checkpoint = OUTPUT_DIR / "best_checkpoint.pt"
            with tempfile.NamedTemporaryFile("wb", dir=OUTPUT_DIR, delete=False) as stream:
                temporary = Path(stream.name)
                torch.save(model.cpu().state_dict(), stream)
            os.replace(temporary, checkpoint)
            model.to(device)

    report = {
        "modelName": "BUSI breast ultrasound EfficientNet-B0",
        "modelVersion": f"busi-efficientnet-b0-seed-{args.seed}",
        "dataset": "BUSI; class directories benign/, malignant/, normal/; *_mask*.png excluded",
        "datasetSource": "https://huggingface.co/datasets/theshoaibme/panorgan-busi-breast-ultrasound",
        "datasetLicense": "CC BY 4.0 (as stated by mirror dataset card)",
        "split": "Stratified image-level 80/20 train/validation split",
        "seed": args.seed,
        "classOrder": list(CLASSES),
        "architecture": "torchvision EfficientNet-B0",
        "input": {"size": [224, 224], "color": "RGB", "normalizationMean": [0.485, 0.456, 0.406], "normalizationStd": [0.229, 0.224, 0.225]},
        "initialization": "ImageNet-1K V1" if weights is not None else "random initialization",
        "training": {"epochsCompleted": args.epochs, "bestEpoch": best_epoch, "batchSize": args.batch_size, "learningRate": args.learning_rate, "optimizer": "AdamW", "loss": "class-weighted CrossEntropyLoss", "trainImages": len(train_rows), "validationImages": len(validation_rows), "trainClassCounts": {name: int(train_counts[i]) for i, name in enumerate(CLASSES)}},
        "validation": best_metrics,
        "trainedAtUtc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "intendedUse": "Research and educational use only — not a medical diagnosis.",
    }
    atomic_json(OUTPUT_DIR / "evaluation_metrics.json", report)
    print(f"best_epoch={best_epoch} artifacts={OUTPUT_DIR}")


if __name__ == "__main__":
    main()
