"""Validate RDD2022/Mendeley Pascal VOC XML, YOLO TXT, and optional binary masks.

Never silently repairs invalid labels. Writes:
- `annotation_audit.csv`
- `class_distribution.csv`
- `invalid_annotations.csv`
- `quarantine_manifest.csv`
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image

from .normalize_labels import map_label, voc_bbox_to_yolo

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ROOT = PROJECT_ROOT / "datasets" / "roadvision_v2"


def validate_voc_xml(
    xml_path: Path,
    source_dataset: str,
    img_width: int,
    img_height: int,
) -> dict:
    """Validate one Pascal VOC XML file without altering it."""
    issues: list[str] = []
    valid_boxes: list[dict] = []
    seen_boxes: set[tuple] = set()
    duplicate_boxes = 0
    raw_labels: list[str] = []
    mapped_counts: Counter[str] = Counter()

    try:
        tree = ET.parse(xml_path)
        root = tree.getroot()
    except ET.ParseError as exc:
        return {
            "status": "invalid_xml",
            "issues": [f"XML parse error: {exc}"],
            "boxes": [],
            "raw_labels": [],
            "duplicate_boxes": 0,
            "mapped_counts": {},
        }

    size_node = root.find("size")
    if size_node is not None:
        w_txt = (size_node.findtext("width") or "").strip()
        h_txt = (size_node.findtext("height") or "").strip()
        if w_txt.isdigit() and h_txt.isdigit():
            xw, xh = int(w_txt), int(h_txt)
            if xw > 0 and xh > 0 and (xw != img_width or xh != img_height):
                issues.append(f"size_mismatch:xml={xw}x{xh},img={img_width}x{img_height}")

    objects = root.findall("object")
    if not objects:
        return {
            "status": "empty_annotation",
            "issues": [],
            "boxes": [],
            "raw_labels": [],
            "duplicate_boxes": 0,
            "mapped_counts": {},
        }

    for obj in objects:
        name = (obj.findtext("name") or "").strip()
        if not name:
            issues.append("missing_class_name")
            continue
        raw_labels.append(name)

        bnd = obj.find("bndbox")
        if bnd is None:
            issues.append(f"missing_bndbox:{name}")
            continue

        try:
            xmin = float(bnd.findtext("xmin", ""))
            ymin = float(bnd.findtext("ymin", ""))
            xmax = float(bnd.findtext("xmax", ""))
            ymax = float(bnd.findtext("ymax", ""))
        except ValueError:
            issues.append(f"non_numeric_bbox:{name}")
            continue

        if xmax <= xmin or ymax <= ymin:
            issues.append(f"non_positive_bbox:{name}:[{xmin},{ymin},{xmax},{ymax}]")
            continue
        if xmin < 0 or ymin < 0 or xmax > img_width + 1.0 or ymax > img_height + 1.0:
            issues.append(
                f"out_of_bounds_bbox:{name}:[{xmin},{ymin},{xmax},{ymax}]_img={img_width}x{img_height}"
            )
            continue

        # Small 0..1 px rounding overhang logged explicitly if clamped to edge
        clamped_xmax = min(float(img_width), xmax)
        clamped_ymax = min(float(img_height), ymax)
        clamped_xmin = max(0.0, xmin)
        clamped_ymin = max(0.0, ymin)
        clamp_note = ""
        if clamped_xmax != xmax or clamped_ymax != ymax:
            clamp_note = f"explicit_1px_edge_clamp:{xmax},{ymax}->{clamped_xmax},{clamped_ymax}"

        mapping = map_label(source_dataset, name)
        sig = (name, round(clamped_xmin, 1), round(clamped_ymin, 1), round(clamped_xmax, 1), round(clamped_ymax, 1))
        if sig in seen_boxes:
            duplicate_boxes += 1
            issues.append(f"duplicate_bbox:{name}:{sig}")
            continue
        seen_boxes.add(sig)

        if mapping.status == "unmapped_rejected":
            issues.append(f"invalid_or_prohibited_class:{name}")

        yolo = voc_bbox_to_yolo(clamped_xmin, clamped_ymin, clamped_xmax, clamped_ymax, img_width, img_height)
        if mapping.mapped_code:
            mapped_counts[mapping.mapped_code] += 1

        valid_boxes.append(
            {
                "original_label": name,
                "mapped_code": mapping.mapped_code,
                "mapped_class_id": mapping.mapped_class_id,
                "mapping_status": mapping.status,
                "bbox_xyxy": [clamped_xmin, clamped_ymin, clamped_xmax, clamped_ymax],
                "bbox_yolo": list(yolo),
                "correction_note": clamp_note,
            }
        )

    status = "valid"
    if any(i.startswith(("missing_class", "missing_bndbox", "non_numeric", "non_positive", "out_of_bounds", "invalid_or_prohibited")) for i in issues):
        status = "quarantine"
    elif any(i.startswith("size_mismatch") for i in issues):
        status = "quarantine"

    return {
        "status": status,
        "issues": issues,
        "boxes": valid_boxes,
        "raw_labels": raw_labels,
        "duplicate_boxes": duplicate_boxes,
        "mapped_counts": dict(mapped_counts),
    }


def validate_yolo_txt(
    txt_path: Path,
    source_dataset: str,
    allowed_ids: set[int] | None = None,
) -> dict:
    """Validate normalized YOLO TXT labels `(class_id xc yc w h)`."""
    issues: list[str] = []
    boxes: list[dict] = []
    seen: set[tuple] = set()
    dup_count = 0
    raw_labels: list[str] = []
    mapped_counts: Counter[str] = Counter()

    try:
        lines = txt_path.read_text(encoding="utf-8", errors="strict").splitlines()
    except Exception as exc:
        return {
            "status": "quarantine",
            "issues": [f"read_error:{exc}"],
            "boxes": [],
            "raw_labels": [],
            "duplicate_boxes": 0,
            "mapped_counts": {},
        }

    non_empty = [ln.strip() for ln in lines if ln.strip()]
    if not non_empty:
        return {
            "status": "empty_annotation",
            "issues": [],
            "boxes": [],
            "raw_labels": [],
            "duplicate_boxes": 0,
            "mapped_counts": {},
        }

    for idx, line in enumerate(non_empty, start=1):
        parts = line.split()
        if len(parts) != 5:
            issues.append(f"malformed_line_{idx}:expected_5_cols_got_{len(parts)}")
            continue
        cid_s, xc_s, yc_s, w_s, h_s = parts
        if not cid_s.isdigit():
            issues.append(f"invalid_class_id_line_{idx}:{cid_s}")
            continue
        cid = int(cid_s)
        if allowed_ids is not None and cid not in allowed_ids:
            issues.append(f"unexpected_class_id_line_{idx}:{cid}")
            continue
        try:
            xc, yc, w, h = map(float, (xc_s, yc_s, w_s, h_s))
        except ValueError:
            issues.append(f"non_numeric_line_{idx}")
            continue
        if w <= 0 or h <= 0:
            issues.append(f"non_positive_dims_line_{idx}")
            continue
        if not (0.0 <= xc <= 1.0 and 0.0 <= yc <= 1.0 and 0.0 < w <= 1.0 and 0.0 < h <= 1.0):
            issues.append(f"out_of_range_norm_line_{idx}:{xc},{yc},{w},{h}")
            continue
        if xc - w / 2.0 < -0.005 or yc - h / 2.0 < -0.005 or xc + w / 2.0 > 1.005 or yc + h / 2.0 > 1.005:
            issues.append(f"box_exceeds_bounds_line_{idx}:{xc},{yc},{w},{h}")
            continue
        sig = (cid, round(xc, 4), round(yc, 4), round(w, 4), round(h, 4))
        if sig in seen:
            dup_count += 1
            issues.append(f"duplicate_box_line_{idx}")
            continue
        seen.add(sig)
        raw_labels.append(str(cid))
        mapping = map_label(source_dataset, str(cid))
        if mapping.mapped_code:
            mapped_counts[mapping.mapped_code] += 1
        boxes.append(
            {
                "original_label": str(cid),
                "mapped_code": mapping.mapped_code,
                "mapped_class_id": mapping.mapped_class_id,
                "mapping_status": mapping.status,
                "bbox_yolo": [xc, yc, w, h],
            }
        )

    status = "quarantine" if any(not i.startswith("duplicate_box") for i in issues) else "valid"
    return {
        "status": status,
        "issues": issues,
        "boxes": boxes,
        "raw_labels": raw_labels,
        "duplicate_boxes": dup_count,
        "mapped_counts": dict(mapped_counts),
    }


def validate_binary_mask(mask_path: Path, img_width: int, img_height: int) -> dict:
    """Validate optional binary segmentation mask PNG (e.g. Passos et al.)."""
    try:
        with Image.open(mask_path) as m:
            arr = np.array(m.convert("L"))
    except Exception as exc:
        return {"status": "quarantine", "issues": [f"mask_read_error:{exc}"], "unique_values": []}
    mh, mw = arr.shape[:2]
    issues = []
    if mw != img_width or mh != img_height:
        issues.append(f"mask_size_mismatch:{mw}x{mh}_vs_{img_width}x{img_height}")
    uniq = sorted({int(v) for v in np.unique(arr)})
    non_binary = [v for v in uniq if v not in (0, 255)]
    if non_binary and len(uniq) > 2:
        issues.append(f"non_binary_values_count:{len(uniq)}")
    return {
        "status": "quarantine" if issues else "valid",
        "issues": issues,
        "unique_values": uniq[:10],
        "foreground_fraction": round(float((arr > 127).mean()), 6),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate inventory annotations into audits CSVs.")
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    parser.add_argument("--inventory", type=Path, default=None)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    inv_path = args.inventory or (args.root / "interim" / "inventory.jsonl")
    if not inv_path.is_file():
        print(f"ERROR: inventory not found at {inv_path}", file=sys.stderr)
        return 1

    audits_dir = args.root / "audits"
    interim_dir = args.root / "interim"
    audits_dir.mkdir(parents=True, exist_ok=True)
    interim_dir.mkdir(parents=True, exist_ok=True)

    audit_rows: list[dict] = []
    invalid_rows: list[dict] = []
    quarantine_rows: list[dict] = []
    validated_records: list[dict] = []

    raw_class_counter: Counter[tuple[str, str]] = Counter()
    core_class_counter: Counter[tuple[str, str]] = Counter()

    records = [json.loads(line) for line in inv_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    for rec in records:
        if rec.get("read_error"):
            q_reason = f"corrupted_image:{rec['read_error']}"
            invalid_rows.append({"image_id": rec["image_id"], "path": rec["relative_image_path"], "reason": q_reason})
            quarantine_rows.append({"image_id": rec["image_id"], "source_dataset": rec["source_dataset"], "path": rec["relative_image_path"], "reason": q_reason})
            rec["validation_status"] = "quarantine"
            rec["quarantine_reason"] = q_reason
            rec["boxes"] = []
            rec["class_labels"] = []
            rec["detection_count"] = 0
            validated_records.append(rec)
            continue

        ann_rel = rec.get("annotation_path", "")
        fmt = rec.get("annotation_format", "none")
        if not ann_rel or fmt == "none":
            rec["validation_status"] = "missing_annotation"
            rec["quarantine_reason"] = "missing_annotation_file"
            rec["boxes"] = []
            rec["class_labels"] = []
            rec["detection_count"] = 0
            quarantine_rows.append({"image_id": rec["image_id"], "source_dataset": rec["source_dataset"], "path": rec["relative_image_path"], "reason": "missing_annotation_file"})
            validated_records.append(rec)
            continue

        ann_abs = args.root / ann_rel
        if not ann_abs.is_file():
            rec["validation_status"] = "missing_annotation"
            rec["quarantine_reason"] = "annotation_file_not_found"
            rec["boxes"] = []
            rec["class_labels"] = []
            rec["detection_count"] = 0
            quarantine_rows.append({"image_id": rec["image_id"], "source_dataset": rec["source_dataset"], "path": rec["relative_image_path"], "reason": "annotation_file_not_found"})
            validated_records.append(rec)
            continue

        if fmt == "voc_xml":
            res = validate_voc_xml(ann_abs, rec["source_dataset"], rec["image_width"], rec["image_height"])
        elif fmt == "yolo_txt":
            res = validate_yolo_txt(ann_abs, rec["source_dataset"])
        else:
            res = {"status": "quarantine", "issues": [f"unsupported_format:{fmt}"], "boxes": [], "raw_labels": [], "duplicate_boxes": 0, "mapped_counts": {}}

        status = res["status"]
        issues_str = "; ".join(res["issues"])
        for lbl in res["raw_labels"]:
            raw_class_counter[(rec["source_dataset"], lbl)] += 1
        for code, cnt in res["mapped_counts"].items():
            core_class_counter[(rec["domain_type"], code)] += cnt

        audit_rows.append(
            {
                "image_id": rec["image_id"],
                "source_dataset": rec["source_dataset"],
                "domain_type": rec["domain_type"],
                "annotation_format": fmt,
                "annotation_path": ann_rel,
                "validation_status": status,
                "box_count": len(res["boxes"]),
                "duplicate_boxes": res["duplicate_boxes"],
                "issues": issues_str,
            }
        )

        if status in ("quarantine", "invalid_xml"):
            invalid_rows.append({"image_id": rec["image_id"], "path": ann_rel, "reason": issues_str})
            quarantine_rows.append({"image_id": rec["image_id"], "source_dataset": rec["source_dataset"], "path": rec["relative_image_path"], "reason": issues_str})

        # Store explicit mapping/box info for downstream normalization & contact sheets
        core_boxes = [b for b in res["boxes"] if b.get("mapped_class_id") is not None]
        rec["validation_status"] = "valid" if status in ("valid", "empty_annotation") else "quarantine"
        rec["is_empty_annotation"] = status == "empty_annotation" or (status == "valid" and len(core_boxes) == 0)
        rec["quarantine_reason"] = issues_str if rec["validation_status"] == "quarantine" else ""
        rec["raw_labels"] = sorted(set(res["raw_labels"]))
        rec["class_labels"] = sorted({b["mapped_code"] for b in core_boxes if b["mapped_code"]})
        rec["detection_count"] = len(core_boxes)
        rec["boxes"] = core_boxes
        rec["non_core_boxes"] = [b for b in res["boxes"] if b.get("mapped_class_id") is None]
        rec["annotation_issues"] = issues_str
        validated_records.append(rec)

    if args.dry_run:
        valid_n = sum(1 for r in validated_records if r["validation_status"] == "valid")
        quar_n = sum(1 for r in validated_records if r["validation_status"] != "valid")
        print(f"[DRY-RUN] total={len(validated_records)} valid={valid_n} quarantine={quar_n}")
        return 0

    def write_csv(path: Path, fieldnames: list[str], rows: list[dict]) -> None:
        with path.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=fieldnames)
            w.writeheader()
            w.writerows(rows)

    write_csv(
        audits_dir / "annotation_audit.csv",
        ["image_id", "source_dataset", "domain_type", "annotation_format", "annotation_path", "validation_status", "box_count", "duplicate_boxes", "issues"],
        audit_rows,
    )
    write_csv(
        audits_dir / "invalid_annotations.csv",
        ["image_id", "path", "reason"],
        invalid_rows,
    )
    write_csv(
        audits_dir / "quarantine_manifest.csv",
        ["image_id", "source_dataset", "path", "reason"],
        quarantine_rows,
    )

    dist_rows = [
        {"group_type": "raw_source_label", "scope": ds, "label": lbl, "bbox_count": cnt}
        for (ds, lbl), cnt in sorted(raw_class_counter.items())
    ] + [
        {"group_type": "core4_by_domain", "scope": dom, "label": code, "bbox_count": cnt}
        for (dom, code), cnt in sorted(core_class_counter.items())
    ]
    write_csv(
        audits_dir / "class_distribution.csv",
        ["group_type", "scope", "label", "bbox_count"],
        dist_rows,
    )

    out_jsonl = interim_dir / "validated_records.jsonl"
    with out_jsonl.open("w", encoding="utf-8") as fh:
        for rec in validated_records:
            fh.write(json.dumps(rec) + "\n")

    valid_n = sum(1 for r in validated_records if r["validation_status"] == "valid")
    quar_n = sum(1 for r in validated_records if r["validation_status"] != "valid")
    empty_n = sum(1 for r in validated_records if r["validation_status"] == "valid" and r["detection_count"] == 0)
    print(f"Annotation validation complete: total={len(validated_records)}, valid={valid_n} (incl. {empty_n} empty/neg), quarantine={quar_n}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
