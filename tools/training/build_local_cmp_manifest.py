"""Build a realistic RTX-3050-feasible stratified dual-domain manifest (train/val only).

Preserves exact country/negative proportions of Domain A (~1,800 imgs) paired with
2x Domain B (459 x 2 = 918 imgs -> 2,718 effective imgs/epoch, 33.8% Domain B).
Uses a fast 499-image per-epoch validation monitor (400 Domain A + 99 Domain B) so
training completes quickly on 4 GB laptop GPUs, while post-training candidate
selection evaluates on FULL `splits/validation/` (3,156 A + 1,156 India + 99 B).
"""

from __future__ import annotations

import csv
import json
import random
from collections import defaultdict
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_ROOT = PROJECT_ROOT / "datasets" / "roadvision_v2"
OUT_DIR = PROJECT_ROOT / "experiments" / "phase_6f" / "manifests"


def _read_rows(csv_path: Path) -> list[dict]:
    with csv_path.open(encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def _img_path(split: str, domain: str, iid: str) -> Path:
    d = DATA_ROOT / "splits" / split / domain / "images"
    return next(d.glob(f"{iid}.*")).resolve()


def main(seed: int = 42, dom_a_train: int = 1800, dom_b_repeat: int = 2, dom_a_mon: int = 400) -> None:
    rng = random.Random(seed)
    tr_rows = _read_rows(DATA_ROOT / "splits" / "train" / "split_index.csv")
    va_rows = _read_rows(DATA_ROOT / "splits" / "validation" / "split_index.csv")
    ho_rows = _read_rows(DATA_ROOT / "frozen" / "holdout_test" / "frozen_manifest.csv")

    ho_shas = {r["image_sha256"] for r in ho_rows}
    va_shas = {r["image_sha256"] for r in va_rows}
    tr_shas = {r["image_sha256"] for r in tr_rows}
    assert not (tr_shas & ho_shas) and not (va_shas & ho_shas) and not (tr_shas & va_shas)

    # Stratified sample of Domain A train by (source_country, has_damage)
    by_stratum: dict[tuple[str, int], list[dict]] = defaultdict(list)
    tr_b = []
    for r in tr_rows:
        if r["domain_type"] == "domain_a_forward_facing":
            has_dmg = 1 if int(r["detection_count"]) > 0 else 0
            by_stratum[(r["source_country"], has_dmg)].append(r)
        elif r["domain_type"] == "domain_b_closeup":
            tr_b.append(r)

    tot_a = sum(len(v) for v in by_stratum.values())
    chosen_a: list[dict] = []
    for key in sorted(by_stratum):
        pool = list(by_stratum[key])
        rng.shuffle(pool)
        take = max(1, round(dom_a_train * len(pool) / tot_a))
        chosen_a.extend(pool[:take])

    tr_paths = [_img_path("train", "domain_a_forward_facing", r["image_id"]) for r in chosen_a]
    tr_b_paths = [_img_path("train", "domain_b_closeup", r["image_id"]) for r in tr_b]
    tr_all = tr_paths + tr_b_paths * dom_b_repeat
    rng.shuffle(tr_all)

    # Fast balanced validation monitor (400 stratified Domain A + all 99 Domain B)
    va_by_stratum: dict[tuple[str, int], list[dict]] = defaultdict(list)
    va_b = []
    for r in va_rows:
        if r["domain_type"] == "domain_a_forward_facing":
            va_by_stratum[(r["source_country"], 1 if int(r["detection_count"]) > 0 else 0)].append(r)
        elif r["domain_type"] == "domain_b_closeup":
            va_b.append(r)

    tot_va_a = sum(len(v) for v in va_by_stratum.values())
    mon_a: list[dict] = []
    for key in sorted(va_by_stratum):
        pool = list(va_by_stratum[key])
        rng.shuffle(pool)
        take = max(1, round(dom_a_mon * len(pool) / tot_va_a))
        mon_a.extend(pool[:take])
    mon_paths = [_img_path("validation", "domain_a_forward_facing", r["image_id"]) for r in mon_a] + [
        _img_path("validation", "domain_b_closeup", r["image_id"]) for r in va_b
    ]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    p_tr = OUT_DIR / "local_cmp_train.txt"
    p_mon = OUT_DIR / "local_cmp_val_monitor.txt"
    p_tr.write_text("\n".join(str(p).replace("\\", "/") for p in tr_all) + "\n", encoding="utf-8")
    p_mon.write_text("\n".join(str(p).replace("\\", "/") for p in mon_paths) + "\n", encoding="utf-8")

    p_yaml = OUT_DIR / "local_cmp_dataset.yaml"
    p_yaml.write_text(
        "\n".join(
            [
                f"train: {str(p_tr).replace(chr(92), '/')}",
                f"val: {str(p_mon).replace(chr(92), '/')}",
                "nc: 4",
                "names:",
                "  0: D00",
                "  1: D10",
                "  2: D20",
                "  3: D40",
                "",
            ]
        ),
        encoding="utf-8",
    )

    audit = {
        "seed": seed,
        "train_domain_a_stratified": len(chosen_a),
        "train_domain_a_country_counts": {c: sum(1 for r in chosen_a if r["source_country"] == c) for c in sorted({r["source_country"] for r in chosen_a})},
        "train_domain_a_clean_negatives": sum(1 for r in chosen_a if int(r["detection_count"]) == 0),
        "train_domain_b_unique": len(tr_b),
        "train_domain_b_repeat": dom_b_repeat,
        "train_domain_b_effective": len(tr_b) * dom_b_repeat,
        "train_total_effective": len(tr_all),
        "train_domain_b_share_pct": round(100.0 * len(tr_b) * dom_b_repeat / len(tr_all), 2),
        "val_monitor_domain_a": len(mon_a),
        "val_monitor_domain_b": len(va_b),
        "full_val_evaluated_separately": {"domain_a": 3156, "india": 1156, "domain_b": 99},
        "yaml_path": str(p_yaml).replace("\\", "/"),
    }
    (OUT_DIR / "local_cmp_manifest_audit.json").write_text(json.dumps(audit, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(audit, indent=2))


if __name__ == "__main__":
    main()
