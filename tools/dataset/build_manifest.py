"""Build `master_manifest.csv` and schema documentation after splitting."""

from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ROOT = PROJECT_ROOT / "datasets" / "roadvision_v2"

MASTER_COLUMNS = [
    "image_id",
    "original_filename",
    "source_dataset",
    "source_dataset_version",
    "source_country",
    "domain_type",
    "image_width",
    "image_height",
    "annotation_format",
    "annotation_path",
    "class_labels",
    "detection_count",
    "image_sha256",
    "image_dhash",
    "group_id",
    "video_id",
    "split",
    "dataset_license",
    "source_attribution",
    "validation_status",
    "quarantine_reason",
]

SCHEMA_DOC = """# `master_manifest.csv` Schema Documentation

All paths are relative to `datasets/roadvision_v2/` (no local absolute Windows paths).

| Column | Type | Description |
| --- | --- | --- |
| `image_id` | string | Unique canonical identifier (`<source>_<country?>_<stem>`). |
| `original_filename` | string | Original filename inside the immutable source archive. |
| `source_dataset` | enum | `rdd2022`, `water_filled_potholes`, `bharatpothole`, `cracks_and_potholes`. |
| `source_dataset_version` | string | Exact official release/version identifier. |
| `source_country` | string | Country/region from source metadata. |
| `domain_type` | enum | `domain_a_forward_facing` or `domain_b_closeup`. |
| `image_width` | int | Decoded pixel width after EXIF orientation transpose. |
| `image_height` | int | Decoded pixel height after EXIF orientation transpose. |
| `annotation_format` | enum | `voc_xml`, `yolo_txt`, `binary_mask`, or `none`. |
| `annotation_path` | string | Relative path to unmodified original annotation file. |
| `class_labels` | string | Semicolon-separated normalized core-4 codes (`D00;D10;D20;D40`) or empty. |
| `detection_count` | int | Valid core-4 bounding-box count (`0` for clean/negative images). |
| `image_sha256` | hex64 | Exact SHA-256 digest of raw image bytes. |
| `image_dhash` | hex16 | 64-bit horizontal difference hash (`dHash`) for perceptual dedup. |
| `group_id` | string | Leakage-prevention grouping key (duplicate cluster `CL_XXXXXX`, series, or image). |
| `video_id` | string | Video/sequence ID where provided by source (blank if unavailable). |
| `split` | enum | `train`, `validation`, `holdout_test`, `excluded_duplicate`, `quarantined`. |
| `dataset_license` | string | Verified source license string (notes conflicts honestly). |
| `source_attribution` | string | Formal citation/DOI attribution string. |
| `validation_status` | enum | `valid`, `quarantine`, or `missing_annotation`. |
| `quarantine_reason` | string | Explicit reason if quarantined (blank when valid). |
"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Write master_manifest.csv from split records.")
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    parser.add_argument("--input", type=Path, default=None)
    args = parser.parse_args(argv)

    in_path = args.input or (args.root / "interim" / "split_records.jsonl")
    if not in_path.is_file():
        in_path = args.root / "interim" / "deduped_records.jsonl"
    if not in_path.is_file():
        print(f"ERROR: No records JSONL found at {args.root / 'interim'}", file=sys.stderr)
        return 1

    records = [json.loads(ln) for ln in in_path.read_text(encoding="utf-8").splitlines() if ln.strip()]
    out_dir = args.root / "manifests"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_csv = out_dir / "master_manifest.csv"

    with out_csv.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=MASTER_COLUMNS)
        w.writeheader()
        for r in records:
            split_val = r.get("split", "")
            if not split_val:
                if r.get("validation_status") != "valid":
                    split_val = "quarantined"
                elif r.get("is_exact_duplicate"):
                    split_val = "excluded_duplicate"
                else:
                    split_val = "unassigned"
            w.writerow(
                {
                    "image_id": r["image_id"],
                    "original_filename": r["original_filename"],
                    "source_dataset": r["source_dataset"],
                    "source_dataset_version": r["source_dataset_version"],
                    "source_country": r["source_country"],
                    "domain_type": r["domain_type"],
                    "image_width": r["image_width"],
                    "image_height": r["image_height"],
                    "annotation_format": r["annotation_format"],
                    "annotation_path": r.get("annotation_path", ""),
                    "class_labels": ";".join(r.get("class_labels", [])),
                    "detection_count": r.get("detection_count", 0),
                    "image_sha256": r.get("image_sha256", ""),
                    "image_dhash": r.get("image_dhash", ""),
                    "group_id": r.get("group_id", ""),
                    "video_id": r.get("video_id", ""),
                    "split": split_val,
                    "dataset_license": r.get("dataset_license", ""),
                    "source_attribution": r.get("source_attribution", ""),
                    "validation_status": r.get("validation_status", ""),
                    "quarantine_reason": r.get("quarantine_reason", ""),
                }
            )

    (out_dir / "SCHEMA.md").write_text(SCHEMA_DOC, encoding="utf-8")
    print(f"Wrote {out_csv} ({len(records)} rows) and SCHEMA.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
