#!/usr/bin/env python3
"""Create a metadata-only observed inventory from an already-staged C-NMC tree.

This does not download, extract, decode, relabel, or finalize a training
manifest. Output must be outside the dataset directory. Unknown and withheld
labels remain unknown/withheld.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path


RASTER_SUFFIXES = {".bmp", ".jpg", ".jpeg", ".png", ".tif", ".tiff"}
ALL_NAME = re.compile(r"^(?:UID_)?(?P<subject>\d+)_\d+_\d+_all$", re.IGNORECASE)
HEM_NAME = re.compile(r"^(?:UID_)?H(?P<subject>\d+)_\d+_\d+_hem$", re.IGNORECASE)


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def phase_from_parts(parts: tuple[str, ...]) -> str:
    normalized = {re.sub(r"[^a-z0-9]", "", part.casefold()) for part in parts}
    if any("final" in part and "test" in part for part in normalized):
        return "final_test"
    if any("preliminary" in part and "test" in part for part in normalized):
        return "preliminary_test"
    if any(part in {"train", "training", "trainset"} for part in normalized):
        return "train"
    return "unclassified"


def label_and_subject(stem: str, phase: str) -> tuple[str, str, str]:
    if phase == "final_test":
        return "", "withheld_by_challenge", ""
    match = ALL_NAME.fullmatch(stem)
    if match:
        return "all", "encoded_in_filename", match.group("subject")
    match = HEM_NAME.fullmatch(stem)
    if match:
        return "hem", "encoded_in_filename", match.group("subject")
    return "", "unknown_or_not_encoded", ""


def create_inventory(root: Path, output: Path) -> dict[str, object]:
    root = root.resolve(strict=True)
    if not root.is_dir():
        raise ValueError("Dataset root must be a directory")
    output = output.resolve()
    if output.is_relative_to(root):
        raise ValueError("Inventory output must be outside the staged dataset")
    files = sorted(path for path in root.rglob("*") if path.is_file())
    rows = []
    for path in files:
        resolved = path.resolve(strict=True)
        if not resolved.is_relative_to(root):
            raise ValueError("Dataset contains a file resolving outside its root")
        relative = path.relative_to(root)
        phase = phase_from_parts(relative.parts[:-1])
        label, label_state, subject = label_and_subject(path.stem, phase)
        rows.append({
            "relative_path": relative.as_posix(),
            "bytes": path.stat().st_size,
            "sha256": sha256_file(path),
            "extension": path.suffix.casefold(),
            "raster_image": str(path.suffix.casefold() in RASTER_SUFFIXES).lower(),
            "phase": phase,
            "label": label,
            "label_state": label_state,
            "subject_group": subject,
        })
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]) if rows else [
            "relative_path", "bytes", "sha256", "extension", "raster_image",
            "phase", "label", "label_state", "subject_group",
        ])
        writer.writeheader()
        writer.writerows(rows)
    raster = [row for row in rows if row["raster_image"] == "true"]
    labels = Counter(row["label"] or row["label_state"] for row in raster)
    phases = Counter(row["phase"] for row in raster)
    extensions = Counter(row["extension"] for row in rows)
    subjects = {row["subject_group"] for row in raster if row["subject_group"]}
    return {
        "dataset_root": str(root),
        "observed_files": len(rows),
        "observed_raster_files": len(raster),
        "extensions": dict(sorted(extensions.items())),
        "raster_phase_counts": dict(sorted(phases.items())),
        "raster_label_or_state_counts": dict(sorted(labels.items())),
        "subject_groups_parsed_from_names": len(subjects),
        "official_tcia_inventory_image_count": 15135,
        "official_challenge_phase_image_total": 15114,
        "unresolved_difference": 21,
        "manifest_status": "observed inventory only; not a finalized training manifest",
        "output_csv": str(output),
        "read_only_dataset": True,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True,
                        help="Already-staged C-NMC dataset directory")
    parser.add_argument("--output-csv", type=Path, required=True,
                        help="Observed inventory output, outside --root")
    args = parser.parse_args()
    try:
        result = create_inventory(args.root, args.output_csv)
        print(json.dumps(result, indent=2, sort_keys=True))
        return 0
    except (OSError, ValueError) as exc:
        print(f"INVENTORY_FAILED: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
