"""Build leakage-resistant, group-disjoint splits separately per domain.

Guarantees:
1. Domain A (`domain_a_forward_facing`) and Domain B (`domain_b_closeup`) are split separately.
2. No `group_id` (duplicate cluster, series, or exact/dHash<=4 family) spans two splits.
3. Any record matching an existing Phase 1 / Phase 5 benchmark fixture is NEVER placed in `train/`
   (assigned to `holdout_test` so historical tests remain uncontaminated).
4. Exact duplicates (`is_exact_duplicate == True`) and quarantined records are excluded from splits.
5. Deterministic seeded group shuffling (`--seed 42`) targeting 70/15/15 (grouping takes precedence).
6. Writes normalized YOLO core-4 label TXT files (`0=D00, 1=D10, 2=D20, 3=D40`) into split folders
   and writes `datasets/roadvision_v2/audits/leakage_audit.md`.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import random
import shutil
import sys
from collections import Counter, defaultdict
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ROOT = PROJECT_ROOT / "datasets" / "roadvision_v2"


def _write_yolo_label(path: Path, boxes: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = []
    for b in boxes:
        cid = b.get("mapped_class_id")
        yolo = b.get("bbox_yolo")
        if cid is None or not yolo:
            continue
        xc, yc, w, h = yolo
        lines.append(f"{cid} {xc:.6f} {yc:.6f} {w:.6f} {h:.6f}")
    path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")


def _place_file(src: Path, dst: Path, mode: str) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.exists():
        return
    if mode == "hardlink":
        try:
            os.link(src, dst)
            return
        except OSError:
            pass
    shutil.copy2(src, dst)


def _assign_groups(
    eligible: list[dict],
    seed: int,
    train_ratio: float,
    val_ratio: float,
) -> dict[str, str]:
    """Assign each `group_id` to `train`, `validation`, or `holdout_test`."""
    groups: dict[str, list[dict]] = defaultdict(list)
    for rec in eligible:
        groups[rec["group_id"]].append(rec)

    # First lock any group containing a historical Phase 1/5 fixture into holdout_test (never train)
    assignment: dict[str, str] = {}
    free_groups: list[str] = []
    total_imgs = len(eligible)
    counts = Counter()

    # Stratify loosely by (source_country, primary_class_hint) for balanced domain coverage
    strata: dict[str, list[str]] = defaultdict(list)
    for gid, members in sorted(groups.items()):
        if any(m.get("matches_historical_fixture") for m in members):
            assignment[gid] = "holdout_test"
            counts["holdout_test"] += len(members)
            continue
        country = members[0].get("source_country", "unknown")
        has_d40 = any("D40" in m.get("class_labels", []) for m in members)
        strata[f"{country}|d40={int(has_d40)}"].append(gid)

    rng = random.Random(seed)
    target_train = total_imgs * train_ratio
    target_val = total_imgs * val_ratio
    target_test = total_imgs - target_train - target_val

    for skey in sorted(strata):
        glist = strata[skey]
        rng.shuffle(glist)
        # Keep large groups packed first inside stratum for tighter proportions
        glist.sort(key=lambda g: len(groups[g]), reverse=True)
        for gid in glist:
            sz = len(groups[gid])
            # Score deficits relative to global targets
            deficits = {
                "train": (target_train - counts["train"]) / max(target_train, 1.0),
                "validation": (target_val - counts["validation"]) / max(target_val, 1.0),
                "holdout_test": (target_test - counts["holdout_test"]) / max(target_test, 1.0),
            }
            chosen = max(deficits.items(), key=lambda kv: kv[1])[0]
            assignment[gid] = chosen
            counts[chosen] += sz
    return assignment


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create group-disjoint per-domain train/val/holdout splits.")
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--train-ratio", type=float, default=0.70)
    parser.add_argument("--val-ratio", type=float, default=0.15)
    parser.add_argument("--copy-mode", choices=["hardlink", "copy"], default="hardlink")
    parser.add_argument("--skip-materialize", action="store_true", help="Assign splits without copying/linking files.")
    args = parser.parse_args(argv)

    in_path = args.root / "interim" / "deduped_records.jsonl"
    if not in_path.is_file():
        print(f"ERROR: {in_path} missing. Run deduplicate.py first.", file=sys.stderr)
        return 1

    records = [json.loads(ln) for ln in in_path.read_text(encoding="utf-8").splitlines() if ln.strip()]

    # Cross-domain safety: if a duplicate cluster spans both Domain A & Domain B, force it into ONE split!
    eligible_by_domain: dict[str, list[dict]] = defaultdict(list)
    for r in records:
        if r.get("validation_status") != "valid":
            r["split"] = "quarantined"
        elif r.get("is_exact_duplicate"):
            r["split"] = "excluded_duplicate"
        else:
            eligible_by_domain[r["domain_type"]].append(r)

    group_to_split_global: dict[str, str] = {}
    domain_summaries: dict[str, Counter] = {}
    for domain in sorted(eligible_by_domain):
        elig = eligible_by_domain[domain]
        # Respect any global group already locked by a previous domain (cross-domain dup guard)
        locked = [r for r in elig if r["group_id"] in group_to_split_global]
        unlocked = [r for r in elig if r["group_id"] not in group_to_split_global]
        assignment = _assign_groups(unlocked, seed=args.seed, train_ratio=args.train_ratio, val_ratio=args.val_ratio)
        assignment.update({r["group_id"]: group_to_split_global[r["group_id"]] for r in locked})
        group_to_split_global.update(assignment)

        dc: Counter = Counter()
        for r in elig:
            sp = assignment[r["group_id"]]
            r["split"] = sp
            dc[sp] += 1
        domain_summaries[domain] = dc

    # Verify zero group overlap, zero SHA-256 overlap, and zero historical fixture leakage in train
    sha_splits: dict[str, set[str]] = defaultdict(set)
    grp_splits: dict[str, set[str]] = defaultdict(set)
    train_fixture_hits = 0
    for r in records:
        sp = r.get("split")
        if sp not in ("train", "validation", "holdout_test"):
            continue
        sha_splits[r["image_sha256"]].add(sp)
        grp_splits[r["group_id"]].add(sp)
        if sp == "train" and r.get("matches_historical_fixture"):
            train_fixture_hits += 1

    sha_leaks = sum(1 for s in sha_splits.values() if len(s) > 1)
    grp_leaks = sum(1 for s in grp_splits.values() if len(s) > 1)
    if sha_leaks or grp_leaks or train_fixture_hits:
        raise RuntimeError(
            f"LEAKAGE CHECK FAILED: sha_leaks={sha_leaks}, grp_leaks={grp_leaks}, train_fixture_hits={train_fixture_hits}"
        )

    # Materialize split directories
    splits_root = args.root / "splits"
    if not args.skip_materialize:
        for r in records:
            sp = r.get("split")
            if sp not in ("train", "validation", "holdout_test"):
                continue
            dom = r["domain_type"]
            src_img = args.root / r["relative_image_path"]
            ext = src_img.suffix.lower()
            dst_img = splits_root / sp / dom / "images" / f"{r['image_id']}{ext}"
            dst_lbl = splits_root / sp / dom / "labels" / f"{r['image_id']}.txt"
            # Always physically copy holdout_test for strict isolation
            mode = "copy" if sp == "holdout_test" else args.copy_mode
            _place_file(src_img, dst_img, mode)
            _write_yolo_label(dst_lbl, r.get("boxes", []))

        # Write per-split CSV index files
        for sp in ("train", "validation", "holdout_test"):
            sp_rows = [r for r in records if r.get("split") == sp]
            csv_path = splits_root / sp / "split_index.csv"
            csv_path.parent.mkdir(parents=True, exist_ok=True)
            with csv_path.open("w", newline="", encoding="utf-8") as fh:
                w = csv.DictWriter(
                    fh,
                    fieldnames=["image_id", "domain_type", "source_dataset", "source_country", "group_id", "image_sha256", "class_labels", "detection_count"],
                )
                w.writeheader()
                for r in sp_rows:
                    w.writerow(
                        {
                            "image_id": r["image_id"],
                            "domain_type": r["domain_type"],
                            "source_dataset": r["source_dataset"],
                            "source_country": r["source_country"],
                            "group_id": r["group_id"],
                            "image_sha256": r["image_sha256"],
                            "class_labels": ";".join(r.get("class_labels", [])),
                            "detection_count": r.get("detection_count", 0),
                        }
                    )

    # Save split configuration + records
    cfg = {
        "seed": args.seed,
        "target_ratios": {"train": args.train_ratio, "validation": args.val_ratio, "holdout_test": round(1.0 - args.train_ratio - args.val_ratio, 4)},
        "copy_mode": args.copy_mode,
        "sha_leaks": sha_leaks,
        "group_leaks": grp_leaks,
        "train_fixture_hits": train_fixture_hits,
    }
    (args.root / "interim" / "split_config.json").write_text(json.dumps(cfg, indent=2) + "\n", encoding="utf-8")
    with (args.root / "interim" / "split_records.jsonl").open("w", encoding="utf-8") as fh:
        for r in records:
            fh.write(json.dumps(r) + "\n")

    # Leakage audit markdown
    lines = [
        "# RoadVision 2.0 — Leakage Prevention & Split Strategy Audit",
        "",
        f"- **Random seed:** `{args.seed}`",
        f"- **Target ratios (grouping takes precedence):** train `{args.train_ratio:.0%}` / val `{args.val_ratio:.0%}` / holdout `{1 - args.train_ratio - args.val_ratio:.0%}`",
        f"- **Exact SHA-256 overlaps across splits:** `{sha_leaks}`",
        f"- **Group/cluster (`group_id`) overlaps across splits:** `{grp_leaks}`",
        f"- **Historical Phase 1/5 fixtures placed in `train/`:** `{train_fixture_hits}`",
        "",
        "## Per-Domain Split Counts",
        "",
        "| Domain | Train | Validation | Holdout Test | Total Eligible |",
        "| --- | ---: | ---: | ---: | ---: |",
    ]
    for dom, dc in sorted(domain_summaries.items()):
        tr, va, te = dc["train"], dc["validation"], dc["holdout_test"]
        lines.append(f"| `{dom}` | {tr} | {va} | {te} | {tr + va + te} |")
    lines += [
        "",
        "## Unresolved Grouping Uncertainty (Documented Honestly)",
        "",
        "- **RDD2022 (`India`, `Japan`, `Czech`):** Upstream CRDDC'2022 does **not** release source video/route/session IDs. Sequential filenames do not guarantee identical capture sessions, so grouping relies on exact `SHA-256` plus 64-bit `dHash <= 4` clustering (with `5–8` flagged for manual review in `near_duplicates.csv`). Distant frames from the same driving route could theoretically remain across splits if visual overlap dropped below `dHash <= 8`.",
        "- **Water-Filled & Dry Potholes (`tp95cdvgm8/1`):** No official capture-session manifest is bundled; filenames are grouped conservatively by filename prefix series plus `dHash <= 4` clustering. Unmarked video/burst frames with large camera-angle shifts could still create subtle correlation unless visually reviewed.",
        "- **Pre-existing baseline training overlap (`YOLOv12s`):** Because `rezzzq/yolo12s-road-damage-rdd2022` was trained on RDD2022 `train/` (exact split unknown, though Phase 5A confirmed `rdd2022_india_001884.jpg` came from `train/`), **RDD2022 `holdout_test` is strictly independent for newly trained RoadVision 2.0 models**, NOT strictly unseen for the pre-existing `YOLOv12s` checkpoint. This caveat must be stated in every baseline comparison!",
    ]
    audits_dir = args.root / "audits"
    audits_dir.mkdir(parents=True, exist_ok=True)
    (audits_dir / "leakage_audit.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    print(f"Splits complete: sha_leaks={sha_leaks}, grp_leaks={grp_leaks}, train_fixture_hits={train_fixture_hits}")
    for dom, dc in sorted(domain_summaries.items()):
        print(f"  {dom}: train={dc['train']} val={dc['validation']} holdout_test={dc['holdout_test']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
