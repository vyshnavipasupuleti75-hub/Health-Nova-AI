#!/usr/bin/env python3
"""Explicitly gated wrapper for an official TCIA Data Retriever manifest.

This wrapper does not contain a dataset URL, Faspex passcode, API key, or
credentials. It is intentionally not a downloader for the C-NMC Faspex
external-delivery URL. Run only after TCIA provides/you save a supported,
public .tcia manifest and its scope has been checked.
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[2]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True,
                        help="Supported public .tcia manifest saved from TCIA")
    parser.add_argument("--output", type=Path, required=True,
                        help="Dataset staging directory outside the project")
    parser.add_argument("--tdr", type=Path,
                        help="Existing TCIA_Data_Retriever executable; no installation is performed")
    parser.add_argument("--execute", action="store_true",
                        help="Actually start the external downloader; omitted means preflight only")
    args = parser.parse_args()

    manifest = args.manifest.expanduser().resolve()
    output = args.output.expanduser().resolve()
    if manifest.suffix.casefold() != ".tcia" or not manifest.is_file():
        parser.error("--manifest must be an existing .tcia file from an approved TCIA portal flow")
    if output == PROJECT_ROOT or output.is_relative_to(PROJECT_ROOT):
        parser.error("--output must be outside the Health-Nova-AI project")
    if output == manifest or output.is_relative_to(manifest.parent):
        parser.error("--output must not be inside the manifest directory")

    tdr = args.tdr.expanduser().resolve() if args.tdr else None
    if tdr is None:
        discovered = shutil.which("TCIA_Data_Retriever.exe") or shutil.which("TCIA_Data_Retriever")
        tdr = Path(discovered).resolve() if discovered else None
    if tdr is None or not tdr.is_file():
        parser.error("TCIA Data Retriever is not available locally; this tool will not install it")

    command = [
        str(tdr), "--cli", "--input", str(manifest), "--output", str(output),
        "--skip-existing", "--server-friendly", "--max-retries", "4",
    ]
    if not args.execute:
        print("PREFLIGHT_OK: supported manifest and existing TCIA Data Retriever found")
        print("DRY_RUN: no directory was created and no network process was started")
        print("Resume mode: --skip-existing (existing completed files are retained)")
        print("To start later, repeat the command with --execute after reviewing the manifest and TCIA terms.")
        return 0

    output.mkdir(parents=True, exist_ok=True)
    completed = subprocess.run(command, check=False)
    if completed.returncode:
        print(f"TCIA Data Retriever exited with status {completed.returncode}", file=sys.stderr)
    return completed.returncode


if __name__ == "__main__":
    raise SystemExit(main())
