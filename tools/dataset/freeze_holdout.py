"""Freeze the holdout test split with checksums, provenance, and access policy."""

from __future__ import annotations

import argparse
import csv
import json
import shutil
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from .hashing import sha256_file

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ROOT = PROJECT_ROOT / "datasets" / "roadvision_v2"

TEST_ACCESS_POLICY = """# RoadVision 2.0 — Frozen Holdout Test Access Policy

**Status:** IMMUTABLE / FROZEN
**Rule:** Zero training, augmentation, hyperparameter tuning, confidence-threshold selection,
or model-debugging scripts may read images or annotations inside `frozen/holdout_test/`.

1. **Allowed readers:** Final reproducible evaluation harnesses running *after* model selection
   and threshold calibration on `splits/validation/` are locked.
2. **Prohibited actions:**
   - Reading holdout images or labels during training, mosaic, oversampling, or early stopping.
   - Iteratively tweaking hyperparameters or prompts based on holdout failure cases.
   - Modifying, re-labeling, deleting, or adding files inside `frozen/holdout_test/` without
     cutting a new versioned benchmark (`holdout_test_v2`).
3. **Integrity check:** Before every formal evaluation run, verify `checksums.sha256`.
4. **Baseline Caveat:** Pre-existing `rezzzq/yolo12s-road-damage-rdd2022` was trained on
   RDD2022 training data; therefore Domain A RDD2022 holdout scores are strictly held-out for
   **newly trained RoadVision 2.0 models**, whereas Domain B (`water_filled_potholes`) is
   genuinely unseen for RDD2022-trained models.
"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Materialize immutable frozen/holdout_test bundle.")
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    args = parser.parse_args(argv)

    src_holdout = args.root / "splits" / "holdout_test"
    dst_frozen = args.root / "frozen" / "holdout_test"
    split_cfg_path = args.root / "interim" / "split_config.json"
    split_records_path = args.root / "interim" / "split_records.jsonl"

    if not src_holdout.is_dir() or not split_records_path.is_file():
        print("ERROR: splits/holdout_test not found. Run build_splits.py first.", file=sys.stderr)
        return 1

    records = [
        json.loads(ln)
        for ln in split_records_path.read_text(encoding="utf-8").splitlines()
        if ln.strip()
    ]
    holdout = [r for r in records if r.get("split") == "holdout_test"]
    split_cfg = json.loads(split_cfg_path.read_text(encoding="utf-8")) if split_cfg_path.is_file() else {}

    dst_frozen.mkdir(parents=True, exist_ok=True)
    # Copy holdout images + YOLO labels physically into frozen/holdout_test/
    for dom_dir in sorted(p for p in src_holdout.iterdir() if p.is_dir()):
        for sub in ("images", "labels"):
            src_sub = dom_dir / sub
            if not src_sub.is_dir():
                continue
            dst_sub = dst_frozen / dom_dir.name / sub
            dst_sub.mkdir(parents=True, exist_ok=True)
            for f in sorted(src_sub.iterdir()):
                if f.is_file():
                    target = dst_sub / f.name
                    if not target.exists():
                        shutil.copy2(f, target)

    # Frozen manifest CSV
    frozen_manifest = dst_frozen / "frozen_manifest.csv"
    with frozen_manifest.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(
            fh,
            fieldnames=[
                "image_id",
                "domain_type",
                "source_dataset",
                "source_dataset_version",
                "source_country",
                "group_id",
                "image_sha256",
                "image_dhash",
                "class_labels",
                "detection_count",
                "dataset_license",
                "matches_historical_fixture",
            ],
        )
        w.writeheader()
        for r in sorted(holdout, key=lambda x: (x["domain_type"], x["image_id"])):
            w.writerow(
                {
                    "image_id": r["image_id"],
                    "domain_type": r["domain_type"],
                    "source_dataset": r["source_dataset"],
                    "source_dataset_version": r["source_dataset_version"],
                    "source_country": r["source_country"],
                    "group_id": r["group_id"],
                    "image_sha256": r["image_sha256"],
                    "image_dhash": r["image_dhash"],
                    "class_labels": ";".join(r.get("class_labels", [])),
                    "detection_count": r.get("detection_count", 0),
                    "dataset_license": r["dataset_license"],
                    "matches_historical_fixture": r.get("matches_historical_fixture", ""),
                }
            )

    # Attribution summary
    sources_seen = sorted({(r["source_dataset"], r["source_dataset_version"], r["dataset_license"], r["source_attribution"]) for r in holdout})
    attr_lines = ["# Frozen Holdout Test Attribution", ""]
    for ds, ver, lic, attr in sources_seen:
        attr_lines.append(f"- **{ds}** (`{ver}`) — License: `{lic}`. Citation: {attr}")
    (dst_frozen / "ATTRIBUTION.md").write_text("\n".join(attr_lines) + "\n", encoding="utf-8")
    (dst_frozen / "TEST_ACCESS_POLICY.md").write_text(TEST_ACCESS_POLICY, encoding="utf-8")

    # Compute SHA-256 checksums for every file inside frozen/holdout_test/ (excluding checksums.sha256 itself)
    checksum_lines: list[str] = []
    for f in sorted(dst_frozen.rglob("*")):
        if not f.is_file() or f.name in {"checksums.sha256", "frozen_metadata.json"}:
            continue
        rel = f.relative_to(dst_frozen).as_posix()
        checksum_lines.append(f"{sha256_file(f)}  {rel}")
    checksums_path = dst_frozen / "checksums.sha256"
    checksums_path.write_text("\n".join(checksum_lines) + "\n", encoding="utf-8")
    checksum_file_sha = sha256_file(checksums_path)

    dom_counts = Counter(r["domain_type"] for r in holdout)
    src_counts = Counter(r["source_dataset"] for r in holdout)
    meta = {
        "frozen_version": "holdout_test_v1",
        "frozen_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "total_holdout_images": len(holdout),
        "by_domain": dict(sorted(dom_counts.items())),
        "by_source": dict(sorted(src_counts.items())),
        "source_versions": sorted({r["source_dataset_version"] for r in holdout}),
        "split_config": split_cfg,
        "checksum_entries": len(checksum_lines),
        "checksums_sha256_file_digest": checksum_file_sha,
        "frozen_manifest_sha256": sha256_file(frozen_manifest),
        "independence_note": (
            "Strictly independent for RoadVision 2.0 models trained from scratch/COCO on splits/train. "
            "NOT guaranteed unseen for pre-existing rezzzq/yolo12s-road-damage-rdd2022 on RDD2022 Domain A."
        ),
    }
    (dst_frozen / "frozen_metadata.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    print(f"Froze holdout_test_v1: {len(holdout)} images, {len(checksum_lines)} checksummed files, digest={checksum_file_sha}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
