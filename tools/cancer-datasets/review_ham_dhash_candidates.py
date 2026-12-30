#!/usr/bin/env python3
"""Rank HAM dHash candidates and create contact sheets outside the dataset.

The pHash is a second ranking signal only. It does not automatically label a
pair as duplicate. Contact sheets are written in fixed-size review batches;
the source images and split manifests are read-only.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps


THUMB = (112, 84)
PAIR_W = 286
PAIR_H = 128
COLS = 4


def perceptual_hash(path: Path, basis: np.ndarray) -> int:
    with Image.open(path) as image:
        image.load()
        pixels = np.asarray(
            ImageOps.grayscale(image).resize((32, 32), Image.Resampling.LANCZOS),
            dtype=np.float32,
        )
    coeff = basis @ pixels @ basis.T
    low = coeff[:8, :8].copy()
    threshold = float(np.median(low.reshape(-1)[1:]))
    bits = low.reshape(-1) > threshold
    value = 0
    for bit in bits:
        value = (value << 1) | int(bit)
    return value


def make_basis(size: int = 32) -> np.ndarray:
    n = np.arange(size, dtype=np.float32)
    k = np.arange(size, dtype=np.float32)[:, None]
    basis = np.cos((math.pi / (2 * size)) * (2 * n + 1) * k)
    basis[0, :] *= math.sqrt(1 / size)
    basis[1:, :] *= math.sqrt(2 / size)
    return basis.astype(np.float32, copy=False)


def image_path(root: Path, image_id: str) -> Path:
    path = root / "images" / f"{image_id}.jpg"
    if not path.is_file():
        raise ValueError(f"Candidate image missing: {image_id}")
    return path


def open_thumb(path: Path) -> Image.Image:
    with Image.open(path) as image:
        image.load()
        return ImageOps.fit(image.convert("RGB"), THUMB, method=Image.Resampling.LANCZOS)


def create_sheets(pairs: list[dict[str, str]], root: Path, out_dir: Path,
                  batch_size: int) -> int:
    sheets = 0
    for offset in range(0, len(pairs), batch_size):
        batch = pairs[offset:offset + batch_size]
        rows = math.ceil(len(batch) / COLS)
        sheet = Image.new("RGB", (COLS * PAIR_W, rows * PAIR_H), "white")
        draw = ImageDraw.Draw(sheet)
        for index, pair in enumerate(batch):
            x = (index % COLS) * PAIR_W
            y = (index // COLS) * PAIR_H
            left = image_path(root, pair["image_id_a"])
            right = image_path(root, pair["image_id_b"])
            sheet.paste(open_thumb(left), (x + 4, y + 28))
            sheet.paste(open_thumb(right), (x + 122, y + 28))
            header = (f"#{offset + index + 1} dH={pair['hamming_distance']} "
                      f"pH={pair['phash_distance']}")
            draw.text((x + 4, y + 3), header, fill="black")
            draw.text((x + 4, y + 115),
                      f"{pair['image_id_a']} [{pair['split_a']}]", fill="black")
            draw.text((x + 122, y + 115),
                      f"{pair['image_id_b']} [{pair['split_b']}]", fill="black")
        name = f"ham_candidates_{offset + 1:04d}_{offset + len(batch):04d}.jpg"
        sheet.save(out_dir / name, format="JPEG", quality=88, optimize=True)
        sheets += 1
    return sheets


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-root", type=Path, required=True)
    parser.add_argument("--pairs-csv", type=Path, required=True,
                        help="Cross-split candidate list from verify_ham10000.py")
    parser.add_argument("--output-dir", type=Path, required=True,
                        help="Contact sheets and ranked CSV; must be outside dataset")
    parser.add_argument("--batch-size", type=int, default=40)
    args = parser.parse_args()
    try:
        root = args.dataset_root.resolve(strict=True)
        out_dir = args.output_dir.resolve()
        if out_dir == root or out_dir.is_relative_to(root):
            raise ValueError("Review output directory must be outside dataset root")
        if args.batch_size < 1:
            raise ValueError("batch size must be positive")
        with args.pairs_csv.open(newline="", encoding="utf-8-sig") as stream:
            source_rows = list(csv.DictReader(stream))
        if not source_rows:
            raise ValueError("candidate pair CSV is empty")
        for row in source_rows:
            if row.get("split_a") == row.get("split_b"):
                raise ValueError("input contains a same-split pair; provide cross-split rows only")
        ids = sorted({row[key] for row in source_rows for key in ("image_id_a", "image_id_b")})
        paths = {image_id: image_path(root, image_id) for image_id in ids}
        basis = make_basis()
        hashes = {image_id: perceptual_hash(paths[image_id], basis) for image_id in ids}
        for row in source_rows:
            row["phash_distance"] = str(
                (hashes[row["image_id_a"]] ^ hashes[row["image_id_b"]]).bit_count()
            )
            row["review_status"] = "unreviewed"
            row["similarity_rank"] = ""
        ranked = sorted(source_rows, key=lambda row: (
            int(row["phash_distance"]), int(row["hamming_distance"]),
            row["image_id_a"], row["image_id_b"],
        ))
        for rank, row in enumerate(ranked, 1):
            row["similarity_rank"] = str(rank)
        out_dir.mkdir(parents=True, exist_ok=True)
        ranked_path = out_dir / "ham_cross_split_ranked_candidates.csv"
        fields = list(ranked[0].keys())
        with ranked_path.open("w", newline="", encoding="utf-8") as stream:
            writer = csv.DictWriter(stream, fieldnames=fields)
            writer.writeheader()
            writer.writerows(ranked)
        sheets = create_sheets(ranked, root, out_dir, args.batch_size)
        summary = {
            "pairs": len(ranked),
            "unique_candidate_images": len(ids),
            "candidate_images_present": len(paths),
            "ranking": "pHash Hamming distance ascending, then dHash Hamming distance ascending",
            "phash": "32x32 grayscale DCT, top-left 8x8 median threshold; ranking signal only",
            "dhash_candidate_threshold": 4,
            "contact_sheet_pair_batch_size": args.batch_size,
            "contact_sheets_written": sheets,
            "ranked_csv": str(ranked_path),
            "output_dir": str(out_dir),
            "review_status": "all pairs remain unreviewed until a human inspects the sheets",
        }
        print(json.dumps(summary, indent=2, sort_keys=True))
        return 0
    except (OSError, ValueError, KeyError) as exc:
        print(f"REVIEW_PREP_FAILED: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
