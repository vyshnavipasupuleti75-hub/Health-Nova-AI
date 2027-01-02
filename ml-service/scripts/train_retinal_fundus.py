"""Train a five-grade retinal diabetic-retinopathy classifier on APTOS-derived BUS images."""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import random
import tempfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import torch
from PIL import Image
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
from torch import nn
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms
from torchvision.models import EfficientNet_B0_Weights, efficientnet_b0


CLASSES = ("no_dr", "mild", "moderate", "severe", "proliferative_dr")
SOURCE_LABELS = {0: "No_DR", 1: "Mild", 2: "Moderate", 3: "Severe", 4: "Proliferate_DR"}
OUTPUT_DIR = Path(__file__).resolve().parents[1] / "models" / "retinal-fundus"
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


class FundusRows(Dataset):
    def __init__(self, image_column, labels: list[int], indices: list[int]):
        self.image_column = image_column
        self.labels = labels
        self.indices = indices

    def __len__(self):
        return len(self.indices)

    def __getitem__(self, position):
        source_index = self.indices[position]
        image_record = self.image_column[source_index].as_py()
        image_bytes = image_record.get("bytes") if image_record else None
        if not image_bytes:
            raise ValueError(f"Image bytes missing at row {source_index}")
        with Image.open(io.BytesIO(image_bytes)) as source:
            image = source.convert("RGB")
        try:
            return TRANSFORM(image), self.labels[source_index]
        finally:
            image.close()


def load_parquet(path: Path):
    table = pq.read_table(path, columns=["image", "dr_grade", "dr_grade_name"])
    labels = [int(value) for value in table["dr_grade"].to_pylist()]
    names = table["dr_grade_name"].to_pylist()
    for index, (label, name) in enumerate(zip(labels, names)):
        if label not in range(len(CLASSES)) or name != SOURCE_LABELS[label]:
            raise ValueError(f"Unexpected DR grade at row {index}: {label}/{name}")
    if not labels:
        raise ValueError("The Parquet dataset contains no rows")
    return table["image"], labels


def evaluate(model, loader, device, criterion):
    model.eval()
    actual, predicted, losses = [], [], []
    with torch.inference_mode():
        for images, labels in loader:
            images, labels = images.to(device), labels.to(device)
            logits = model(images)
            losses.append(float(criterion(logits, labels).item()) * len(labels))
            actual.extend(labels.cpu().tolist())
            predicted.extend(logits.argmax(1).cpu().tolist())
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


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-file", type=Path, required=True, help="Parquet shard with image, dr_grade, and dr_grade_name columns")
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--learning-rate", type=float, default=1e-4)
    parser.add_argument("--seed", type=int, default=20270101)
    parser.add_argument("--num-workers", type=int, default=0)
    parser.add_argument("--threads", type=int, default=8)
    parser.add_argument("--device", choices=("auto", "cpu", "cuda"), default="auto")
    parser.add_argument("--no-pretrained", action="store_true")
    return parser.parse_args()


def main():
    args = parse_args()
    if args.epochs < 1 or args.batch_size < 1 or args.num_workers < 0 or args.threads < 1 or args.learning_rate <= 0:
        raise ValueError("epochs, batch size, and learning rate must be positive; workers cannot be negative")
    data_file = args.data_file.expanduser().resolve()
    if not data_file.is_file():
        raise FileNotFoundError(data_file)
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

    image_column, labels = load_parquet(data_file)
    indices = np.arange(len(labels))
    train_idx, validation_idx = train_test_split(indices, test_size=0.2, random_state=args.seed, stratify=labels)
    train_indices, validation_indices = train_idx.tolist(), validation_idx.tolist()
    train_counts = np.bincount([labels[index] for index in train_indices], minlength=len(CLASSES))
    class_weights = torch.tensor(len(train_indices) / (len(CLASSES) * train_counts), dtype=torch.float32, device=device)
    generator = torch.Generator().manual_seed(args.seed)
    train_loader = DataLoader(FundusRows(image_column, labels, train_indices), batch_size=args.batch_size, shuffle=True, num_workers=args.num_workers, pin_memory=device.type == "cuda", generator=generator)
    validation_loader = DataLoader(FundusRows(image_column, labels, validation_indices), batch_size=args.batch_size, shuffle=False, num_workers=args.num_workers, pin_memory=device.type == "cuda")

    weights = None if args.no_pretrained else EfficientNet_B0_Weights.IMAGENET1K_V1
    model = efficientnet_b0(weights=weights)
    model.classifier[1] = nn.Linear(model.classifier[1].in_features, len(CLASSES))
    model = model.to(device)
    criterion = nn.CrossEntropyLoss(weight=class_weights)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.learning_rate)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    atomic_json(OUTPUT_DIR / "idx_to_class.json", {str(index): name for index, name in enumerate(CLASSES)})
    best_f1, best_epoch, best_metrics = -1.0, 0, None
    for epoch in range(1, args.epochs + 1):
        model.train()
        for images, batch_labels in train_loader:
            images, batch_labels = images.to(device), batch_labels.to(device)
            optimizer.zero_grad(set_to_none=True)
            loss = criterion(model(images), batch_labels)
            if not torch.isfinite(loss):
                raise RuntimeError(f"Non-finite training loss at epoch {epoch}")
            loss.backward()
            optimizer.step()
        validation = evaluate(model, validation_loader, device, criterion)
        print(f"epoch={epoch}/{args.epochs} val_loss={validation['loss']:.5f} val_accuracy={validation['accuracy']:.5f} val_macro_f1={validation['macroF1']:.5f}", flush=True)
        if validation["macroF1"] > best_f1:
            best_f1, best_epoch, best_metrics = validation["macroF1"], epoch, validation
            with tempfile.NamedTemporaryFile("wb", dir=OUTPUT_DIR, delete=False) as stream:
                temporary = Path(stream.name)
                torch.save(model.cpu().state_dict(), stream)
            os.replace(temporary, OUTPUT_DIR / "best_checkpoint.pt")
            model.to(device)

    source_sha = hashlib.sha256(data_file.read_bytes()).hexdigest()
    report = {
        "modelName": "APTOS-derived retinal fundus diabetic retinopathy EfficientNet-B0",
        "modelVersion": f"retinal-fundus-efficientnet-b0-seed-{args.seed}",
        "dataset": "DR-Grading fundus image dataset, training Parquet split; image bytes and DR grade only",
        "datasetSource": "https://huggingface.co/datasets/macular/diabetic-retinopathy-grading-africa",
        "datasetLicense": "Apache-2.0 (dataset card); images are APTOS-derived",
        "datasetTrainingShardSha256": source_sha,
        "sourceRows": len(labels),
        "sourceClassCounts": {CLASSES[i]: int(np.bincount(labels, minlength=len(CLASSES))[i]) for i in range(len(CLASSES))},
        "split": "Stratified image-level 80/20 split of the supplied training shard; patient-level independence is not established",
        "seed": args.seed,
        "classOrder": list(CLASSES),
        "architecture": "torchvision EfficientNet-B0",
        "input": {"size": [224, 224], "color": "RGB", "normalizationMean": [0.485, 0.456, 0.406], "normalizationStd": [0.229, 0.224, 0.225]},
        "initialization": "ImageNet-1K V1" if weights is not None else "random initialization",
        "training": {"epochsCompleted": args.epochs, "bestEpoch": best_epoch, "batchSize": args.batch_size, "learningRate": args.learning_rate, "optimizer": "AdamW", "loss": "class-weighted CrossEntropyLoss", "trainImages": len(train_indices), "validationImages": len(validation_indices), "trainClassCounts": {CLASSES[i]: int(train_counts[i]) for i in range(len(CLASSES))}},
        "validation": best_metrics,
        "limitations": ["Image-level split only; source patient identifiers are not included in this shard.", "Validation metrics are not clinical performance estimates; no external test split was evaluated."],
        "trainedAtUtc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "intendedUse": "Research and educational use only — not a medical diagnosis.",
    }
    atomic_json(OUTPUT_DIR / "evaluation_metrics.json", report)
    print(f"best_epoch={best_epoch} artifacts={OUTPUT_DIR}")


if __name__ == "__main__":
    main()
