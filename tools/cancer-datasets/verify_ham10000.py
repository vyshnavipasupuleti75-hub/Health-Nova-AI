#!/usr/bin/env python3
"""Read-only HAM10000 integrity, split, and near-duplicate screening.

Requires Pillow and NumPy already installed in the selected interpreter.
The tool does not write into the dataset directory. Candidate pair IDs are
omitted unless a separate --candidates-csv path is explicitly supplied.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

try:
    import numpy as np
    from PIL import Image, ImageOps
except ImportError as exc:  # Never install dependencies automatically.
    raise SystemExit(f"Missing installed verification dependency: {exc.name}") from exc


IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff"}
SPLITS = ("train", "validation", "test")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def difference_hash(path: Path) -> int:
    with Image.open(path) as image:
        image.load()
        gray = ImageOps.grayscale(image).resize((9, 8), Image.Resampling.LANCZOS)
        pixels = np.asarray(gray, dtype=np.uint8)
    value = 0
    for bit in (pixels[:, 1:] >= pixels[:, :-1]).reshape(-1):
        value = (value << 1) | int(bit)
    return value


def load_split_rows(root: Path) -> tuple[dict[str, str], dict[str, dict[str, str]]]:
    split_by_id: dict[str, str] = {}
    rows_by_id: dict[str, dict[str, str]] = {}
    for split in SPLITS:
        path = root / "manifests" / f"{split}.csv"
        if not path.is_file():
            raise ValueError(f"Required split manifest missing: {path}")
        with path.open(newline="", encoding="utf-8-sig") as stream:
            for row in csv.DictReader(stream):
                image_id = row.get("image_id", "").strip()
                if not image_id or image_id in split_by_id:
                    raise ValueError("Blank or repeated image_id in split manifests")
                split_by_id[image_id] = split
                rows_by_id[image_id] = row
    return split_by_id, rows_by_id


def metadata_key_names(path: Path) -> set[str]:
    """Return schema keys only; do not output or persist metadata values."""
    if not path.is_file():
        return set()
    document = json.loads(path.read_text(encoding="utf-8"))
    found: set[str] = set()

    def walk(value: object) -> None:
        if isinstance(value, dict):
            found.update(str(key).casefold() for key in value)
            for child in value.values():
                walk(child)
        elif isinstance(value, list):
            for child in value:
                walk(child)

    walk(document)
    return found


def write_candidates(path: Path, ids: list[str], hashes: np.ndarray,
                     digests: list[str], split_by_id: dict[str, str],
                     radius: int, block_size: int) -> dict[str, int]:
    if not hasattr(np, "bitwise_count"):
        raise RuntimeError("Installed NumPy lacks bitwise_count; near-duplicate scan unavailable")
    split_values = np.asarray([split_by_id.get(image_id, "unmapped") for image_id in ids])
    digest_values = np.asarray(digests)
    all_indices = np.arange(len(ids))
    counts = {"nonexact_pairs": 0, "cross_split_pairs": 0, "unmapped_pairs": 0}
    output = path.open("w", newline="", encoding="utf-8") if path else None
    writer = csv.writer(output) if output else None
    if writer:
        writer.writerow(("image_id_a", "image_id_b", "hamming_distance", "split_a", "split_b"))
    try:
        for start in range(0, len(hashes), block_size):
            distances = np.bitwise_count(
                np.bitwise_xor(hashes[start:start + block_size, None], hashes[None, :])
            )
            for offset in range(distances.shape[0]):
                left = start + offset
                indices = np.flatnonzero(
                    (distances[offset] <= radius)
                    & (all_indices > left)
                    & (digest_values != digest_values[left])
                )
                counts["nonexact_pairs"] += int(indices.size)
                if indices.size:
                    cross = split_values[indices] != split_values[left]
                    counts["cross_split_pairs"] += int(np.count_nonzero(cross))
                    counts["unmapped_pairs"] += int(np.count_nonzero(
                        (split_values[indices] == "unmapped") | (split_values[left] == "unmapped")
                    ))
                    if writer:
                        for right in indices:
                            writer.writerow((ids[left], ids[int(right)],
                                             int(distances[offset, right]),
                                             split_values[left], split_values[int(right)]))
    finally:
        if output:
            output.close()
    return counts


def verify(root: Path, radius: int, block_size: int,
           candidates_csv: Path | None) -> dict[str, object]:
    root = root.resolve(strict=True)
    image_root = root / "images"
    if not image_root.is_dir():
        raise ValueError("Expected images/ directory under dataset root")
    split_by_id, rows_by_id = load_split_rows(root)
    files = sorted(path for path in image_root.rglob("*")
                   if path.is_file() and path.suffix.casefold() in IMAGE_SUFFIXES)
    ids: list[str] = []
    digests: list[str] = []
    dhashes: list[int] = []
    decode_errors: list[str] = []
    dimensions: dict[str, int] = defaultdict(int)
    for path in files:
        image_id = path.stem
        ids.append(image_id)
        digests.append(sha256_file(path))
        try:
            with Image.open(path) as image:
                image.load()
                dimensions[f"{image.format or 'unknown'}:{image.width}x{image.height}"] += 1
            dhashes.append(difference_hash(path))
        except Exception as exc:  # Record only file ID and exception type.
            decode_errors.append(f"{image_id}:{type(exc).__name__}")
            dhashes.append(0)

    file_ids = set(ids)
    manifest_ids = set(split_by_id)
    missing_files = sorted(manifest_ids - file_ids)
    extra_files = sorted(file_ids - manifest_ids)
    groups: dict[tuple[str, str], set[str]] = defaultdict(set)
    for image_id, row in rows_by_id.items():
        for field in ("lesion_id", "group_id"):
            value = row.get(field, "").strip()
            if value:
                groups[(field, value)].add(split_by_id[image_id])
    cross_lesions = sum(1 for (field, _), splits in groups.items()
                        if field == "lesion_id" and len(splits) > 1)
    cross_groups = sum(1 for (field, _), splits in groups.items()
                       if field == "group_id" and len(splits) > 1)
    exact_groups: dict[str, set[str]] = defaultdict(set)
    for image_id, digest in zip(ids, digests):
        if image_id in split_by_id:
            exact_groups[digest].add(split_by_id[image_id])
    digest_counts = Counter(digests)
    exact_duplicate_groups = [digest for digest, count in digest_counts.items() if count > 1]
    cross_exact = sum(1 for digest in exact_duplicate_groups if len(exact_groups[digest]) > 1)

    schema_keys: set[str] = set()
    for metadata in (root / "metadata" / "isic_collection_66_metadata.json",
                     root / "metadata" / "ISIC2018_Task3_Training_LesionGroupings.csv",
                     root / "metadata" / "ISIC2018_Task3_Training_Supplement.csv"):
        if metadata.suffix.casefold() == ".json":
            schema_keys |= metadata_key_names(metadata)
        elif metadata.is_file():
            with metadata.open(newline="", encoding="utf-8-sig") as stream:
                schema_keys |= {name.casefold() for name in (csv.DictReader(stream).fieldnames or [])}
    patient_keys = sorted(key for key in schema_keys
                          if "patient" in key or key in {"subject_id", "subjectid"})

    near = write_candidates(candidates_csv, ids, np.asarray(dhashes, dtype=np.uint64),
                            digests, split_by_id, radius, block_size)
    return {
        "dataset_root": str(root),
        "image_files": len(files),
        "manifest_rows": len(split_by_id),
        "unique_image_ids": len(file_ids),
        "missing_manifest_images": len(missing_files),
        "extra_unmanifested_images": len(extra_files),
        "fully_decoded_images": len(files) - len(decode_errors),
        "corrupt_or_unreadable": len(decode_errors),
        "decode_error_examples": decode_errors[:20],
        "exact_duplicate_groups": len(exact_duplicate_groups),
        "exact_duplicate_extra_files": sum(
            max(0, digest_counts[digest] - 1)
            for digest in exact_duplicate_groups
        ),
        "exact_duplicate_groups_crossing_splits": cross_exact,
        "lesion_groups_crossing_splits": cross_lesions,
        "manifest_groups_crossing_splits": cross_groups,
        "dhash": {
            "algorithm": "grayscale 9x8 difference hash, 64-bit",
            "hamming_radius": radius,
            "nonexact_candidate_pairs": near["nonexact_pairs"],
            "candidate_pairs_crossing_splits": near["cross_split_pairs"],
            "candidate_pairs_with_unmapped_split": near["unmapped_pairs"],
            "interpretation": "candidate screen only; not confirmed duplicate labels",
        },
        "patient_identifier_keys_found": patient_keys,
        "patient_identifiers_available_in_checked_schema": bool(patient_keys),
        "decoded_format_dimension_counts": dict(sorted(dimensions.items())),
        "read_only": True,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True,
                        help="Existing HAM10000 root; never modified")
    parser.add_argument("--hamming-radius", type=int, default=4)
    parser.add_argument("--block-size", type=int, default=256)
    parser.add_argument("--candidates-csv", type=Path,
                        help="Optional output path outside the dataset root")
    args = parser.parse_args()
    try:
        if args.hamming_radius < 0 or args.block_size < 1:
            raise ValueError("hamming radius and block size must be non-negative/positive")
        if args.candidates_csv:
            candidate_path = args.candidates_csv.resolve()
            if candidate_path.is_relative_to(args.root.resolve()):
                raise ValueError("Candidate output must be outside the dataset root")
        result = verify(args.root, args.hamming_radius, args.block_size, args.candidates_csv)
        print(json.dumps(result, indent=2, sort_keys=True))
        return 0
    except (OSError, ValueError, RuntimeError, json.JSONDecodeError) as exc:
        print(f"VERIFY_FAILED: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
