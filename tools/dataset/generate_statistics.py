"""Generate comprehensive RoadVision 2.0 dataset statistics (JSON + Markdown)."""

from __future__ import annotations

import argparse
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ROOT = PROJECT_ROOT / "datasets" / "roadvision_v2"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compute RoadVision 2.0 dataset statistics.")
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    args = parser.parse_args(argv)

    records_path = args.root / "interim" / "split_records.jsonl"
    if not records_path.is_file():
        print(f"ERROR: {records_path} missing.", file=sys.stderr)
        return 1
    records = [json.loads(ln) for ln in records_path.read_text(encoding="utf-8").splitlines() if ln.strip()]

    audits_dir = args.root / "audits"
    exact_dups_count = 0
    near_dup_review = 0
    near_dup_cluster = 0
    cluster_count = 0
    if (audits_dir / "exact_duplicates.csv").is_file():
        with (audits_dir / "exact_duplicates.csv").open(encoding="utf-8") as fh:
            exact_dups_count = sum(1 for _ in csv.DictReader(fh))
    if (audits_dir / "near_duplicates.csv").is_file():
        with (audits_dir / "near_duplicates.csv").open(encoding="utf-8") as fh:
            for row in csv.DictReader(fh):
                if row["action"] == "cluster_together":
                    near_dup_cluster += 1
                else:
                    near_dup_review += 1
    if (audits_dir / "duplicate_clusters.csv").is_file():
        with (audits_dir / "duplicate_clusters.csv").open(encoding="utf-8") as fh:
            cluster_count = sum(1 for _ in csv.DictReader(fh))

    by_status = Counter(r.get("validation_status", "unknown") for r in records)
    by_source = Counter(r["source_dataset"] for r in records)
    by_country = Counter(r["source_country"] for r in records)
    by_domain = Counter(r["domain_type"] for r in records)
    by_split = Counter(r.get("split", "unassigned") for r in records)
    by_domain_split: dict[str, Counter] = defaultdict(Counter)
    by_domain_boxes: dict[str, Counter] = defaultdict(Counter)
    by_split_boxes: dict[str, Counter] = defaultdict(Counter)
    total_boxes = Counter()
    img_with_class = Counter()
    water_counts = Counter()

    for r in records:
        dom = r["domain_type"]
        sp = r.get("split", "unassigned")
        by_domain_split[dom][sp] += 1
        if r.get("source_dataset") == "water_filled_potholes":
            water_counts[r.get("has_water_filled_pothole", "unknown_untagged")] += 1
        if sp in ("train", "validation", "holdout_test"):
            seen_cls = set()
            for b in r.get("boxes", []):
                code = b.get("mapped_code")
                if not code:
                    continue
                total_boxes[code] += 1
                by_domain_boxes[dom][code] += 1
                by_split_boxes[sp][code] += 1
                seen_cls.add(code)
            for c in seen_cls:
                img_with_class[c] += 1

    # Class imbalance ratio among non-zero classes
    nz = [v for v in total_boxes.values() if v > 0]
    imbalance_ratio = round(max(nz) / min(nz), 2) if len(nz) >= 2 else None

    stats = {
        "total_inventoried_images": len(records),
        "valid_images": by_status["valid"],
        "invalid_or_quarantined_images": sum(v for k, v in by_status.items() if k != "valid"),
        "exact_duplicate_images": exact_dups_count,
        "near_duplicate_pairs_clustered_le4": near_dup_cluster,
        "near_duplicate_pairs_manual_review_5_8": near_dup_review,
        "duplicate_clusters": cluster_count,
        "by_source": dict(sorted(by_source.items())),
        "by_country": dict(sorted(by_country.items())),
        "by_domain": dict(sorted(by_domain.items())),
        "by_split": dict(sorted(by_split.items())),
        "by_domain_split": {d: dict(sorted(c.items())) for d, c in sorted(by_domain_split.items())},
        "core4_bbox_counts_eligible_unique": dict(sorted(total_boxes.items())),
        "core4_image_counts_eligible_unique": dict(sorted(img_with_class.items())),
        "core4_bbox_counts_by_domain": {d: dict(sorted(c.items())) for d, c in sorted(by_domain_boxes.items())},
        "core4_bbox_counts_by_split": {s: dict(sorted(c.items())) for s, c in sorted(by_split_boxes.items())},
        "class_imbalance_ratio_max_min": imbalance_ratio,
        "water_filled_potholes_label_breakdown": dict(sorted(water_counts.items())),
    }

    (audits_dir / "dataset_statistics.json").write_text(json.dumps(stats, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(stats, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
