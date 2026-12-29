"""Run offline NHANES diabetes model comparison and emit aggregate metrics only."""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hn_ml.diabetes_research import run_research_evaluation


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path(os.environ.get("NHANES_DATA_DIR", "data/raw/nhanes_2017_2018")))
    parser.add_argument("--output", type=Path, help="Optional path for aggregate JSON metrics; no model or rows are saved")
    parser.add_argument("--bootstrap", type=int, default=1000)
    args = parser.parse_args()
    result = run_research_evaluation(args.data_dir, n_bootstrap=args.bootstrap)
    payload = json.dumps(result, indent=2, ensure_ascii=False) + "\n"
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(payload, encoding="utf-8")
    print(payload, end="")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
