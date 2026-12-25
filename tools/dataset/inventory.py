"""Inventory immutable raw RoadVision 2.0 datasets into JSONL records.

Walks:
- `datasets/roadvision_v2/raw/rdd2022/<Country>/train/images/*` + `annotations/xmls/*.xml`
- `datasets/roadvision_v2/raw/water_filled_potholes/**` (images + Pascal VOC XML / YOLO TXT)

Uses dataset-root-relative paths ONLY (no absolute Windows paths persisted).
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from .hashing import compute_dhash64, read_image_size, sha256_file

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ROOT = PROJECT_ROOT / "datasets" / "roadvision_v2"
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def _infer_rdd2022_group(country: str, stem: str) -> str:
    """Assign conservative grouping prefix for RDD2022 (no video IDs released)."""
    # RDD2022 lacks explicit video/route IDs; sequential IDs are NOT guaranteed same video,
    # so we rely on SHA-256 + 64-bit dHash clustering for cross-frame grouping and record uncertainty.
    return f"rdd2022_{country.lower()}_img_{stem}"


def _infer_mendeley_group(stem: str) -> str:
    """Assign conservative grouping key for Mendeley WFP filenames.

    Generic single-word sequential names like `Pothole-001`..`Pothole-713` carry
    no capture-session metadata, so each image starts with its own ID; actual exact
    duplicates and `dHash <= 4` near-duplicates are merged later by `deduplicate.py`.
    """
    generic_prefixes = {"pothole", "potholes", "img", "image", "photo", "frame", "pic", "road"}
    m = re.match(r"^(.*?)[_\- ]?\d{1,5}$", stem)
    prefix = (m.group(1) if m else stem).strip("_- ").lower()
    if not prefix or prefix.isdigit() or prefix in generic_prefixes:
        return f"wfp_img_{stem.lower()}"
    return f"wfp_series_{prefix}"


def _to_rel(path: Path, root: Path) -> str:
    return path.resolve().relative_to(root.resolve()).as_posix()


def inventory_rdd2022(root: Path, records: list[dict], limit_per_country: int | None = None) -> int:
    rdd_root = root / "raw" / "rdd2022"
    if not rdd_root.is_dir():
        return 0
    added = 0
    for country_dir in sorted(p for p in rdd_root.iterdir() if p.is_dir()):
        country = country_dir.name
        img_dir = country_dir / "train" / "images"
        xml_dir = country_dir / "train" / "annotations" / "xmls"
        if not img_dir.is_dir():
            # Handle nested RDD2022/<Country>/train/images if extracted with top folder
            nested = country_dir / country / "train" / "images"
            if nested.is_dir():
                img_dir = nested
                xml_dir = country_dir / country / "train" / "annotations" / "xmls"
            else:
                continue

        images = sorted(p for p in img_dir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS)
        if limit_per_country:
            images = images[:limit_per_country]

        for img_path in images:
            stem = img_path.stem
            xml_path = xml_dir / f"{stem}.xml"
            rec: dict = {
                "image_id": f"rdd2022_{country.lower()}_{stem}",
                "original_filename": img_path.name,
                "source_dataset": "rdd2022",
                "source_dataset_version": "figshare_21431547_v1",
                "source_country": country,
                "original_source_split": "train",
                "domain_type": "domain_a_forward_facing",
                "relative_image_path": _to_rel(img_path, root),
                "annotation_format": "voc_xml" if xml_path.is_file() else "none",
                "annotation_path": _to_rel(xml_path, root) if xml_path.is_file() else "",
                "group_id": _infer_rdd2022_group(country, stem),
                "video_id": "",
                "has_water_filled_pothole": "unknown",
                "dataset_license": "CC BY 4.0 (Figshare) / CC BY-SA 4.0 (sekilab README)",
                "source_attribution": "Arya et al. (2022/2024), RDD2022 CRDDC'2022, DOI:10.6084/m9.figshare.21431547.v1",
            }
            try:
                w, h = read_image_size(img_path)
                rec["image_width"] = w
                rec["image_height"] = h
                rec["image_sha256"] = sha256_file(img_path)
                rec["image_dhash"] = compute_dhash64(img_path)
                rec["read_error"] = ""
            except Exception as exc:
                rec["image_width"] = 0
                rec["image_height"] = 0
                rec["image_sha256"] = sha256_file(img_path) if img_path.is_file() else ""
                rec["image_dhash"] = ""
                rec["read_error"] = str(exc)

            records.append(rec)
            added += 1
            if added % 500 == 0:
                print(f"  [rdd2022] inventoried {added} images...", flush=True)
    return added


def inventory_water_filled(root: Path, records: list[dict], limit: int | None = None) -> int:
    wfp_root = root / "raw" / "water_filled_potholes"
    if not wfp_root.is_dir():
        return 0

    all_images = sorted(p for p in wfp_root.rglob("*") if p.is_file() and p.suffix.lower() in IMAGE_EXTS)
    if limit:
        all_images = all_images[:limit]

    # Index XML and TXT annotations by stem (case-insensitive) for flexible folder layouts
    xml_by_stem: dict[str, Path] = {}
    txt_by_stem: dict[str, Path] = {}
    for p in wfp_root.rglob("*"):
        if not p.is_file():
            continue
        suf = p.suffix.lower()
        if suf == ".xml":
            xml_by_stem[p.stem.lower()] = p
        elif suf == ".txt" and p.name.lower() not in {"readme.txt", "classes.txt", "train.txt", "valid.txt", "test.txt"}:
            txt_by_stem[p.stem.lower()] = p

    added = 0
    for img_path in all_images:
        stem_l = img_path.stem.lower()
        xml_path = xml_by_stem.get(stem_l)
        txt_path = txt_by_stem.get(stem_l)
        if xml_path is not None:
            ann_fmt, ann_path = "voc_xml", _to_rel(xml_path, root)
        elif txt_path is not None:
            ann_fmt, ann_path = "yolo_txt", _to_rel(txt_path, root)
        else:
            ann_fmt, ann_path = "none", ""

        # Check filename/parent hint for water-filled vs dry (kept honest: "unknown" if unmarked)
        hint = f"{img_path.parent.name} {img_path.stem}".lower()
        if any(k in hint for k in ("water", "wet", "flood", "rain", "puddle")):
            water_flag = "yes_filename_hint"
        elif "dry" in hint:
            water_flag = "no_dry_hint"
        else:
            water_flag = "unknown_untagged"

        rec: dict = {
            "image_id": f"wfp_{img_path.stem}",
            "original_filename": img_path.name,
            "source_dataset": "water_filled_potholes",
            "source_dataset_version": "mendeley_tp95cdvgm8_v1",
            "source_country": "United_Kingdom",
            "original_source_split": "unsplit",
            "domain_type": "domain_b_closeup",
            "relative_image_path": _to_rel(img_path, root),
            "annotation_format": ann_fmt,
            "annotation_path": ann_path,
            "secondary_yolo_txt_path": _to_rel(txt_path, root) if txt_path is not None else "",
            "group_id": _infer_mendeley_group(img_path.stem),
            "video_id": "",
            "has_water_filled_pothole": water_flag,
            "dataset_license": "CC BY 4.0",
            "source_attribution": "Mendeley Data — An Annotated Water-Filled, and Dry Potholes Dataset, DOI:10.17632/tp95cdvgm8.1",
        }
        try:
            w, h = read_image_size(img_path)
            rec["image_width"] = w
            rec["image_height"] = h
            rec["image_sha256"] = sha256_file(img_path)
            rec["image_dhash"] = compute_dhash64(img_path)
            rec["read_error"] = ""
        except Exception as exc:
            rec["image_width"] = 0
            rec["image_height"] = 0
            rec["image_sha256"] = sha256_file(img_path) if img_path.is_file() else ""
            rec["image_dhash"] = ""
            rec["read_error"] = str(exc)

        records.append(rec)
        added += 1
        if added % 250 == 0:
            print(f"  [water_filled_potholes] inventoried {added} images...", flush=True)
    return added


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Inventory raw RoadVision 2.0 datasets.")
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    parser.add_argument("--limit-per-country", type=int, default=None)
    parser.add_argument("--limit-wfp", type=int, default=None)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    records: list[dict] = []
    n_rdd = inventory_rdd2022(args.root, records, limit_per_country=args.limit_per_country)
    n_wfp = inventory_water_filled(args.root, records, limit=args.limit_wfp)
    print(f"Inventoried total={len(records)} (rdd2022={n_rdd}, water_filled_potholes={n_wfp})")

    if args.dry_run:
        return 0

    out_path = args.root / "interim" / "inventory.jsonl"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8") as fh:
        for rec in records:
            fh.write(json.dumps(rec) + "\n")
    print(f"Wrote {out_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
