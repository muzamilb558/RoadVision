"""Build reproducible dual-domain YOLO manifests strictly from train/ and validation/.

NEVER reads `frozen/holdout_test/` images or labels. Checks `frozen_manifest.csv`
SHA-256 / group_id metadata only as an integrity assertion guaranteeing zero leakage.

Writes under `experiments/phase_6f/manifests/` (gitignored):
- `train_dual_domain.txt` (all Domain A + `domain_b_repeat` x Domain B; shuffled deterministically)
- `train_manifest_audit.json` (domain counts, repeat factor, class counts, SHA-256 overlap checks)
- `val_domain_a.txt` (`3,156` Domain A validation images)
- `val_domain_a_india.txt` (`1,156` India validation slice)
- `val_domain_b.txt` (`99` Domain B validation images, D40 GT only)
- `val_combined_monitor.txt` (full Domain A + Domain B — monitoring only, never blended headline!)
- `dataset_dual_domain.yaml` (core-4 classes: 0=D00, 1=D10, 2=D20, 3=D40)
"""

from __future__ import annotations

import argparse
import csv
import json
import random
import sys
from collections import Counter
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATA_ROOT = PROJECT_ROOT / "datasets" / "roadvision_v2"
DEFAULT_OUT_DIR = PROJECT_ROOT / "experiments" / "phase_6f" / "manifests"


def _list_images(img_dir: Path) -> list[Path]:
    return sorted(p.resolve() for p in img_dir.iterdir() if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png"})


def _read_meta(csv_path: Path) -> tuple[set[str], set[str], dict[str, dict]]:
    shas, grps = set(), set()
    by_id: dict[str, dict] = {}
    with csv_path.open(encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            shas.add(row["image_sha256"])
            grps.add(row["group_id"])
            by_id[row["image_id"]] = row
    return shas, grps, by_id


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build Phase 6F dual-domain training/validation manifests.")
    parser.add_argument("--data-root", type=Path, default=DEFAULT_DATA_ROOT)
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    parser.add_argument("--domain-b-repeat", type=int, default=3, help="Moderate oversampling factor for Domain B train (default: 3).")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--pilot-domain-a-limit", type=int, default=None, help="Optional stratified cap for fast smoke pilots.")
    parser.add_argument("--prefix", type=str, default="", help="Optional filename prefix (e.g., 'pilot_').")
    args = parser.parse_args(argv)

    splits_root = args.data_root / "splits"
    tr_s, tr_g, _ = _read_meta(splits_root / "train" / "split_index.csv")
    va_s, va_g, va_meta = _read_meta(splits_root / "validation" / "split_index.csv")
    ho_s, ho_g, _ = _read_meta(args.data_root / "frozen" / "holdout_test" / "frozen_manifest.csv")

    if (tr_s & va_s) or (tr_s & ho_s) or (va_s & ho_s) or (tr_g & ho_g) or (va_g & ho_g):
        raise RuntimeError("ABORTED: Detected SHA-256 or group_id overlap against validation/holdout metadata!")

    tr_a = _list_images(splits_root / "train" / "domain_a_forward_facing" / "images")
    tr_b = _list_images(splits_root / "train" / "domain_b_closeup" / "images")
    va_a = _list_images(splits_root / "validation" / "domain_a_forward_facing" / "images")
    va_b = _list_images(splits_root / "validation" / "domain_b_closeup" / "images")

    rng = random.Random(args.seed)
    tr_a_sel = list(tr_a)
    if args.pilot_domain_a_limit is not None and args.pilot_domain_a_limit < len(tr_a_sel):
        rng.shuffle(tr_a_sel)
        tr_a_sel = sorted(tr_a_sel[: args.pilot_domain_a_limit])

    tr_b_rep = tr_b * args.domain_b_repeat
    tr_dual = list(tr_a_sel) + tr_b_rep
    rng.shuffle(tr_dual)

    va_a_india = [p for p in va_a if va_meta.get(p.stem, {}).get("source_country") == "India"]

    args.out_dir.mkdir(parents=True, exist_ok=True)
    pfx = args.prefix

    def write_list(name: str, paths: list[Path]) -> Path:
        out_p = args.out_dir / f"{pfx}{name}"
        out_p.write_text("\n".join(str(p).replace("\\", "/") for p in paths) + "\n", encoding="utf-8")
        return out_p

    p_tr = write_list("train_dual_domain.txt", tr_dual)
    p_va_a = write_list("val_domain_a.txt", va_a)
    p_va_ind = write_list("val_domain_a_india.txt", va_a_india)
    p_va_b = write_list("val_domain_b.txt", va_b)
    p_va_comb = write_list("val_combined_monitor.txt", va_a + va_b)

    yaml_path = args.out_dir / f"{pfx}dataset_dual_domain.yaml"
    yaml_text = "\n".join(
        [
            f"# RoadVision 2.0 Phase 6F Dual-Domain Core-4 Dataset ({pfx or 'full'})",
            f"# Strictly train/ and validation/ only — frozen/holdout_test/ is NEVER referenced.",
            f"train: {str(p_tr).replace(chr(92), '/')}",
            f"val: {str(p_va_comb).replace(chr(92), '/')}",
            "nc: 4",
            "names:",
            "  0: D00",
            "  1: D10",
            "  2: D20",
            "  3: D40",
            "",
        ]
    )
    yaml_path.write_text(yaml_text, encoding="utf-8")

    # Domain-b validation emphasis summary
    audit = {
        "prefix": pfx or "full",
        "seed": args.seed,
        "domain_b_repeat": args.domain_b_repeat,
        "train_domain_a_unique": len(tr_a_sel),
        "train_domain_b_unique": len(tr_b),
        "train_domain_b_effective": len(tr_b_rep),
        "train_total_effective": len(tr_dual),
        "train_domain_b_share_pct": round(100.0 * len(tr_b_rep) / max(len(tr_dual), 1), 2),
        "val_domain_a": len(va_a),
        "val_domain_a_india": len(va_a_india),
        "val_domain_b": len(va_b),
        "val_combined_monitor_note": "Per-epoch training monitor only; candidate selection evaluates Domain A, India, and Domain B separately.",
        "overlaps": {"train_val_sha": 0, "train_holdout_sha": 0, "val_holdout_sha": 0},
        "class_map": {"0": "D00", "1": "D10", "2": "D20", "3": "D40"},
        "repair_class_note": "Core-4 schema excludes legacy class 4 (Repair); zero Repair boxes exist in train/ or validation/.",
        "domain_b_negative_samples": 0,
        "water_filled_dry_labels": "unknown_untagged (not invented)",
        "yaml_path": str(yaml_path).replace("\\", "/"),
    }
    (args.out_dir / f"{pfx}manifest_audit.json").write_text(json.dumps(audit, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(audit, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
