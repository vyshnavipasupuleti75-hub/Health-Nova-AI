"""Inspect and safely install complete Colab-trained imaging model triplets."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import shutil
import sys
import tempfile
import zipfile
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath
from typing import TextIO


ARTIFACT_NAMES = ("best_checkpoint.pt", "idx_to_class.json", "evaluation_metrics.json")
MODEL_DIRS = {
    "retinal_fundus": "retinal-fundus",
    "chest_xray": "chest-xray",
    "liver_ct_ultrasound": "liver-ct-ultrasound",
    "thyroid_ultrasound": "thyroid-ultrasound",
}
MAX_CHECKPOINT_BYTES = 1024 * 1024 * 1024
MAX_JSON_BYTES = 1024 * 1024


@dataclass
class Candidate:
    modality: str
    status: str
    message: str
    members: dict[str, zipfile.ZipInfo] = field(default_factory=dict)
    accuracy: float | None = None
    macro_f1: float | None = None
    checksums: dict[str, str] = field(default_factory=dict)


def _sha256_zip_member(archive: zipfile.ZipFile, member: zipfile.ZipInfo) -> str:
    digest = hashlib.sha256()
    limit = MAX_CHECKPOINT_BYTES if member.filename.endswith(".pt") else MAX_JSON_BYTES
    size = 0
    with archive.open(member, "r") as stream:
        while block := stream.read(1024 * 1024):
            size += len(block)
            if size > limit:
                raise ValueError(f"{member.filename} exceeds its size limit")
            digest.update(block)
    return digest.hexdigest()


def _read_json_member(archive: zipfile.ZipFile, member: zipfile.ZipInfo) -> object:
    if member.file_size > MAX_JSON_BYTES:
        raise ValueError(f"{member.filename} exceeds the 1 MiB JSON size limit")
    with archive.open(member, "r") as stream:
        raw = stream.read(MAX_JSON_BYTES + 1)
    if len(raw) > MAX_JSON_BYTES:
        raise ValueError(f"{member.filename} exceeds the 1 MiB JSON size limit")
    try:
        return json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise ValueError(f"{member.filename} is not valid UTF-8 JSON") from error


def _validate_class_map(value: object) -> tuple[str, ...]:
    if isinstance(value, list):
        labels = value
    elif isinstance(value, dict):
        expected_keys = [str(index) for index in range(len(value))]
        if set(value.keys()) != set(expected_keys):
            raise ValueError("idx_to_class.json must use consecutive string indexes beginning at 0")
        labels = [value[key] for key in expected_keys]
    else:
        raise ValueError("idx_to_class.json must be a list or an index-to-class object")
    if len(labels) < 2 or any(not isinstance(label, str) or not label.strip() for label in labels):
        raise ValueError("idx_to_class.json must contain at least two non-empty class names")
    if len(set(labels)) != len(labels):
        raise ValueError("idx_to_class.json contains duplicate class names")
    return tuple(labels)


def _metric_number(metrics: dict, key: str) -> float:
    value = metrics.get(key)
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"validation metric '{key}' is missing or not numeric")
    number = float(value)
    if not math.isfinite(number) or not 0.0 <= number <= 1.0:
        raise ValueError(f"validation metric '{key}' must be finite and between 0 and 1")
    return number


def _validate_candidate(archive: zipfile.ZipFile, modality: str, members: dict[str, zipfile.ZipInfo]) -> Candidate:
    absent = [name for name in ARTIFACT_NAMES if name not in members]
    if absent:
        return Candidate(modality, "incomplete", f"missing {', '.join(absent)}", members)
    checkpoint = members["best_checkpoint.pt"]
    if checkpoint.file_size <= 0:
        return Candidate(modality, "invalid", "best_checkpoint.pt is empty", members)
    if checkpoint.file_size > MAX_CHECKPOINT_BYTES:
        return Candidate(modality, "invalid", "best_checkpoint.pt exceeds the 1 GiB size limit", members)

    try:
        class_map = _read_json_member(archive, members["idx_to_class.json"])
        class_names = _validate_class_map(class_map)
        metrics_value = _read_json_member(archive, members["evaluation_metrics.json"])
        if not isinstance(metrics_value, dict):
            raise ValueError("evaluation_metrics.json must contain a JSON object")
        if "classOrder" in metrics_value and metrics_value["classOrder"] != list(class_names):
            raise ValueError("evaluation metrics classOrder does not match idx_to_class.json")
        validation = metrics_value.get("validation", metrics_value)
        if not isinstance(validation, dict):
            raise ValueError("evaluation_metrics.json 'validation' must contain a JSON object")
        accuracy = _metric_number(validation, "accuracy")
        macro_f1 = _metric_number(validation, "macroF1")
        checksums = {name: _sha256_zip_member(archive, members[name]) for name in ARTIFACT_NAMES}
    except (ValueError, OSError, zipfile.BadZipFile, RuntimeError) as error:
        return Candidate(modality, "invalid", str(error), members)
    return Candidate(modality, "valid", "complete triplet validated", members, accuracy, macro_f1, checksums)


def inspect_archive(archive: zipfile.ZipFile) -> dict[str, Candidate]:
    """Inspect triplets under a supported modality folder without extracting the ZIP."""
    found: dict[str, dict[str, list[zipfile.ZipInfo]]] = {name: {} for name in MODEL_DIRS}
    for member in archive.infolist():
        normalized = member.filename.replace("\\", "/")
        path = PurePosixPath(normalized)
        if path.is_absolute() or ".." in path.parts or member.is_dir() or path.name not in ARTIFACT_NAMES:
            continue
        if len(path.parts) < 2:
            continue
        folder = path.parts[-2]
        modality = next(
            (name for name, service_dir in MODEL_DIRS.items() if folder in {name, service_dir}),
            None,
        )
        if modality is not None:
            found[modality].setdefault(path.name, []).append(member)

    result: dict[str, Candidate] = {}
    for modality, artifact_members in found.items():
        duplicates = [name for name, entries in artifact_members.items() if len(entries) != 1]
        if duplicates:
            result[modality] = Candidate(modality, "invalid", f"duplicate ZIP entries for {', '.join(sorted(duplicates))}")
            continue
        members = {name: entries[0] for name, entries in artifact_members.items()}
        result[modality] = _validate_candidate(archive, modality, members) if members else Candidate(modality, "missing", "no candidate directory found")
    return result


def _local_destination_state(destination: Path) -> str:
    if destination.is_symlink():
        return "blocked: destination is a symlink"
    if not destination.exists():
        return "absent"
    if not destination.is_dir():
        return "blocked: destination is not a directory"
    entries = list(destination.iterdir())
    if not entries:
        return "blocked: destination directory already exists"
    if {entry.name for entry in entries} == set(ARTIFACT_NAMES) and all(entry.is_file() for entry in entries):
        try:
            class_map_path = destination / "idx_to_class.json"
            metrics_path = destination / "evaluation_metrics.json"
            if (destination / "best_checkpoint.pt").stat().st_size <= 0:
                raise ValueError("existing checkpoint is empty")
            if class_map_path.stat().st_size > MAX_JSON_BYTES or metrics_path.stat().st_size > MAX_JSON_BYTES:
                raise ValueError("existing metadata exceeds the 1 MiB JSON size limit")
            class_names = _validate_class_map(json.loads(class_map_path.read_text(encoding="utf-8")))
            metrics = json.loads(metrics_path.read_text(encoding="utf-8"))
            if not isinstance(metrics, dict):
                raise ValueError("existing metrics are not a JSON object")
            if "classOrder" in metrics and metrics["classOrder"] != list(class_names):
                raise ValueError("existing metrics classOrder does not match the class map")
            validation = metrics.get("validation", metrics)
            if not isinstance(validation, dict):
                raise ValueError("existing validation metrics are not an object")
            _metric_number(validation, "accuracy")
            _metric_number(validation, "macroF1")
            return "already present (complete triplet)"
        except (OSError, ValueError, json.JSONDecodeError) as error:
            return f"blocked: existing triplet is invalid ({error})"
    return "blocked: destination contains files; refusing to overwrite"


def _copy_candidate(archive: zipfile.ZipFile, candidate: Candidate, model_root: Path) -> str:
    destination = model_root / MODEL_DIRS[candidate.modality]
    state = _local_destination_state(destination)
    if state != "absent":
        return state

    model_root.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=f".{destination.name}.install-", dir=model_root))
    try:
        for artifact_name in ARTIFACT_NAMES:
            member = candidate.members[artifact_name]
            target = staging / artifact_name
            digest = hashlib.sha256()
            written = 0
            with archive.open(member, "r") as source, target.open("xb") as output_stream:
                while block := source.read(1024 * 1024):
                    output_stream.write(block)
                    digest.update(block)
                    written += len(block)
            if written != member.file_size or digest.hexdigest() != candidate.checksums[artifact_name]:
                raise ValueError(f"{artifact_name} changed while it was being copied")
        if destination.exists():
            return "blocked: destination appeared during installation"
        os.replace(staging, destination)
        return "installed"
    finally:
        if staging.exists():
            shutil.rmtree(staging)


def _print_summary(candidates: dict[str, Candidate], actions: dict[str, str], output: TextIO) -> None:
    headers = ("modality", "ZIP status", "validation accuracy", "macro-F1", "action")
    rows = []
    for modality, candidate in candidates.items():
        accuracy = f"{candidate.accuracy:.4f}" if candidate.accuracy is not None else "—"
        macro_f1 = f"{candidate.macro_f1:.4f}" if candidate.macro_f1 is not None else "—"
        rows.append((modality, candidate.status, accuracy, macro_f1, actions.get(modality, candidate.message)))
    widths = [max(len(headers[index]), *(len(row[index]) for row in rows)) for index in range(len(headers))]
    print("  ".join(headers[index].ljust(widths[index]) for index in range(len(headers))), file=output)
    print("  ".join("-" * widths[index] for index in range(len(headers))), file=output)
    for row in rows:
        print("  ".join(row[index].ljust(widths[index]) for index in range(len(headers))), file=output)
    for modality, candidate in candidates.items():
        if candidate.checksums:
            print(f"\n{modality} SHA-256:", file=output)
            for artifact_name in ARTIFACT_NAMES:
                print(f"  {artifact_name}: {candidate.checksums[artifact_name]}", file=output)
        elif candidate.message:
            print(f"\n{modality}: {candidate.message}", file=output)


def process_archive(zip_path: Path, model_root: Path, dry_run: bool = False, output: TextIO = sys.stdout) -> int:
    if not zip_path.is_file():
        print(f"ZIP not found: {zip_path}", file=output)
        return 2
    try:
        with zipfile.ZipFile(zip_path, "r") as archive:
            candidates = inspect_archive(archive)
            actions: dict[str, str] = {}
            for modality, candidate in candidates.items():
                if candidate.status != "valid":
                    actions[modality] = "not copied"
                elif dry_run:
                    actions[modality] = f"dry-run ({_local_destination_state(model_root / MODEL_DIRS[modality])})"
                else:
                    actions[modality] = _copy_candidate(archive, candidate, model_root)
            _print_summary(candidates, actions, output)
    except (zipfile.BadZipFile, OSError) as error:
        print(f"Could not inspect ZIP: {error}", file=output)
        return 2
    if dry_run:
        print("Dry run complete; no model files or directories were created.", file=output)
    valid = all(candidate.status == "valid" for candidate in candidates.values())
    installed_or_previewed = all(actions[modality].startswith(("installed", "already present", "dry-run")) for modality in candidates)
    return 0 if valid and installed_or_previewed else 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--zip", dest="zip_path", type=Path, default=Path("health_nova_models.zip"), help="Downloaded Colab artifact ZIP (default: health_nova_models.zip)")
    parser.add_argument("--dry-run", action="store_true", help="Inspect and report without copying files")
    args = parser.parse_args(argv)
    model_root = Path(__file__).resolve().parents[1] / "models"
    return process_archive(args.zip_path.expanduser().resolve(), model_root, args.dry_run)


if __name__ == "__main__":
    raise SystemExit(main())
