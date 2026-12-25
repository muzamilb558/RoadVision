"""Generate ground-truth annotated contact sheets and verify YOLO/XML box parity."""

from __future__ import annotations

import argparse
import json
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ROOT = PROJECT_ROOT / "datasets" / "roadvision_v2"

CLASS_COLORS = {
    "D00": (56, 189, 248),   # sky
    "D10": (251, 191, 36),   # amber
    "D20": (172, 225, 175),  # eucalyptus
    "D40": (248, 113, 113),  # red
}


def _draw_sample_tile(
    root: Path,
    rec: dict,
    tile_w: int = 420,
    tile_h: int = 315,
) -> tuple[Image.Image, float]:
    """Render image thumbnail with ground-truth boxes drawn from both XML/source and YOLO TXT."""
    img_path = root / rec["relative_image_path"]
    with Image.open(img_path) as raw:
        img = ImageOps.exif_transpose(raw).convert("RGB")
    iw, ih = img.size

    # Scale while keeping aspect ratio
    scale = min(tile_w / iw, (tile_h - 32) / ih)
    nw, nh = max(1, int(iw * scale)), max(1, int(ih * scale))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGB", (tile_w, tile_h), (13, 23, 18))
    ox = (tile_w - nw) // 2
    oy = 28 + ((tile_h - 28 - nh) // 2)
    canvas.paste(resized, (ox, oy))
    draw = ImageDraw.Draw(canvas)

    # Check parity between stored pixel bbox_xyxy and converted bbox_yolo
    max_px_err = 0.0
    for box in rec.get("boxes", []):
        code = box.get("mapped_code") or "?"
        color = CLASS_COLORS.get(code, (200, 200, 200))
        yolo = box.get("bbox_yolo")
        if yolo:
            xc, yc, bw, bh = yolo
            x1 = (xc - bw / 2.0) * iw
            y1 = (yc - bh / 2.0) * ih
            x2 = (xc + bw / 2.0) * iw
            y2 = (yc + bh / 2.0) * ih
            if box.get("bbox_xyxy"):
                ox1, oy1, ox2, oy2 = box["bbox_xyxy"]
                max_px_err = max(max_px_err, abs(x1 - ox1), abs(y1 - oy1), abs(x2 - ox2), abs(y2 - oy2))
        else:
            x1, y1, x2, y2 = box["bbox_xyxy"]

        tx1, ty1 = ox + x1 * scale, oy + y1 * scale
        tx2, ty2 = ox + x2 * scale, oy + y2 * scale
        draw.rectangle([tx1, ty1, tx2, ty2], outline=color, width=2)
        draw.text((tx1 + 2, max(28, ty1 - 12)), code, fill=color)

    label = f"{rec['image_id']} ({rec.get('detection_count', 0)} box)"
    draw.text((6, 7), label[:58], fill=(241, 245, 240))
    return canvas, max_px_err


def _save_grid(
    root: Path,
    title: str,
    samples: list[dict],
    out_path: Path,
    cols: int = 3,
) -> dict:
    if not samples:
        return {"title": title, "count": 0, "file": None, "max_yolo_xml_px_error": 0.0, "image_ids": []}
    rows = (len(samples) + cols - 1) // cols
    tw, th = 420, 315
    pad = 12
    header_h = 40
    sheet = Image.new("RGB", (cols * tw + (cols + 1) * pad, header_h + rows * th + (rows + 1) * pad), (16, 29, 21))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 12), f"RoadVision 2.0 — {title} (n={len(samples)})", fill=(172, 225, 175))

    max_err = 0.0
    for idx, rec in enumerate(samples):
        r, c = divmod(idx, cols)
        tile, err = _draw_sample_tile(root, rec, tw, th)
        max_err = max(max_err, err)
        sheet.paste(tile, (pad + c * (tw + pad), header_h + pad + r * (th + pad)))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, format="JPEG", quality=90)
    return {
        "title": title,
        "count": len(samples),
        "file": out_path.relative_to(root).as_posix(),
        "max_yolo_xml_px_error": round(max_err, 6),
        "image_ids": [r["image_id"] for r in samples],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate ground-truth visual inspection contact sheets.")
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--per-sheet", type=int, default=9)
    args = parser.parse_args(argv)

    records_path = args.root / "interim" / "split_records.jsonl"
    if not records_path.is_file():
        print(f"ERROR: {records_path} missing.", file=sys.stderr)
        return 1

    records = [
        json.loads(ln)
        for ln in records_path.read_text(encoding="utf-8").splitlines()
        if ln.strip()
    ]
    valid = [r for r in records if r.get("validation_status") == "valid" and not r.get("is_exact_duplicate")]
    rng = random.Random(args.seed)

    def pick(pred, k=args.per_sheet):
        pool = [r for r in valid if pred(r)]
        rng.shuffle(pool)
        return pool[:k]

    out_dir = args.root / "audits" / "visual_samples"
    groups = [
        ("D00_longitudinal_crack", "D00 Longitudinal Crack", lambda r: "D00" in r.get("class_labels", [])),
        ("D10_transverse_crack", "D10 Transverse Crack", lambda r: "D10" in r.get("class_labels", [])),
        ("D20_alligator_crack", "D20 Alligator Crack", lambda r: "D20" in r.get("class_labels", [])),
        ("D40_pothole_rdd2022", "D40 Pothole (Domain A RDD2022)", lambda r: r["source_dataset"] == "rdd2022" and "D40" in r.get("class_labels", [])),
        ("water_filled_hint", "Water-Filled Potholes (Filename/Tag Check)", lambda r: r["source_dataset"] == "water_filled_potholes" and r.get("has_water_filled_pothole") == "yes_filename_hint"),
        ("dry_potholes_hint", "Dry Potholes (Filename/Tag Check)", lambda r: r["source_dataset"] == "water_filled_potholes" and r.get("has_water_filled_pothole") == "no_dry_hint"),
        ("india_forward_facing", "Indian Forward-Facing Roads (RDD2022 India)", lambda r: r["source_country"] == "India"),
        ("closeup_domain_b", "Domain B Close-Up Road Potholes", lambda r: r["domain_type"] == "domain_b_closeup"),
        ("empty_negative", "Empty / Negative Control Images", lambda r: r.get("detection_count", 0) == 0),
    ]

    summary = {"seed": args.seed, "per_sheet": args.per_sheet, "sheets": []}
    for slug, title, pred in groups:
        chosen = pick(pred)
        res = _save_grid(args.root, title, chosen, out_dir / f"{slug}.jpg")
        summary["sheets"].append(res)
        print(f"  [{slug}] count={res['count']} max_px_err={res['max_yolo_xml_px_error']}")

    (out_dir / "sample_selection.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
