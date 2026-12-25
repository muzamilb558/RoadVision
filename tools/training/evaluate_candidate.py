"""Evaluate a Phase 6F candidate checkpoint separately per domain using Phase 6E math.

Modes:
- `validation` (default): Evaluates ONLY on `datasets/roadvision_v2/splits/validation/`
  (Domain A 3,156 + India Slice 1,156 + Domain B 99 D40-only) — NEVER touches holdout.
- `final-holdout-locked`: One-time final benchmark against `frozen/holdout_test/` AFTER
  candidate selection on validation is locked. Re-verifies `checksums.sha256` first.
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import torch
from PIL import Image, ImageOps
from ultralytics import YOLO

from tools.evaluation.evaluate_baseline import (
    CORE4_NAMES,
    eval_class_ap,
    eval_operating_point,
    load_yolo_gt,
    sha256_file,
    verify_frozen_checksums,
)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_ROOT = PROJECT_ROOT / "datasets" / "roadvision_v2"


def _eval_split(
    model: YOLO,
    rows: list[dict],
    img_dir: Path,
    lbl_dir: Path,
    device: str,
    imgsz: int,
    iou_nms: float,
    conf_raw: float,
    domain_name: str,
) -> tuple[list[dict], dict]:
    if device.startswith("cuda"):
        torch.cuda.empty_cache()
        torch.cuda.reset_peak_memory_stats()

    for wr in rows[: min(5, len(rows))]:
        img_p = next(img_dir.glob(f"{wr['image_id']}.*"))
        model.predict(source=str(img_p), conf=conf_raw, iou=iou_nms, imgsz=imgsz, device=device, verbose=False)
    if device.startswith("cuda"):
        torch.cuda.synchronize()
        torch.cuda.reset_peak_memory_stats()

    out: list[dict] = []
    lat: list[float] = []
    for idx, row in enumerate(rows):
        iid = row["image_id"]
        img_p = next(img_dir.glob(f"{iid}.*"))
        lbl_p = lbl_dir / f"{iid}.txt"
        with Image.open(img_p) as im:
            w, h = ImageOps.exif_transpose(im).size
        gt = load_yolo_gt(lbl_p, w, h)

        if device.startswith("cuda"):
            torch.cuda.synchronize()
        t0 = time.perf_counter()
        res = model.predict(
            source=str(img_p), conf=conf_raw, iou=iou_nms, imgsz=imgsz, device=device, verbose=False
        )[0]
        if device.startswith("cuda"):
            torch.cuda.synchronize()
        dt = (time.perf_counter() - t0) * 1000.0
        lat.append(dt)

        preds = []
        if res.boxes is not None and len(res.boxes) > 0:
            for b, cv, cid in zip(
                res.boxes.xyxy.cpu().numpy(),
                res.boxes.conf.cpu().numpy(),
                res.boxes.cls.cpu().numpy().astype(int),
            ):
                preds.append(
                    {
                        "class_id": int(cid),
                        "class_name": str(model.names[int(cid)]),
                        "conf": round(float(cv), 6),
                        "bbox_xyxy": [round(float(v), 2) for v in b],
                    }
                )
        out.append(
            {
                "image_id": iid,
                "source_country": row["source_country"],
                "matches_historical_fixture": row.get("matches_historical_fixture", ""),
                "width": w,
                "height": h,
                "gt": gt,
                "preds": preds,
            }
        )
        if (idx + 1) % 1000 == 0 or (idx + 1) == len(rows):
            print(f"  [{domain_name}] {idx + 1}/{len(rows)} ({dt:.1f} ms)", flush=True)

    arr = np.array(lat, dtype=np.float64)
    rt = {
        "image_count": len(rows),
        "p50_ms": round(float(np.percentile(arr, 50)), 2) if len(arr) else 0.0,
        "p95_ms": round(float(np.percentile(arr, 95)), 2) if len(arr) else 0.0,
        "mean_ms": round(float(np.mean(arr)), 2) if len(arr) else 0.0,
        "total_wall_s": round(float(np.sum(arr)) / 1000.0, 2),
        "peak_vram_allocated_mib": round(torch.cuda.max_memory_allocated() / (1024**2), 2) if device.startswith("cuda") else 0.0,
        "peak_vram_reserved_mib": round(torch.cuda.max_memory_reserved() / (1024**2), 2) if device.startswith("cuda") else 0.0,
    }
    return out, rt


def _summarize(recs: list[dict], eval_classes: list[int], conf_op: float, imgsz: int) -> dict:
    op = eval_operating_point(recs, eval_classes, conf_thr=conf_op, match_iou=0.50, imgsz=imgsz)
    ap = {CORE4_NAMES[c]: eval_class_ap(recs, c) for c in eval_classes}
    ap50s = [v["ap50"] for v in ap.values() if v["ap50"] is not None]
    ap95s = [v["ap50_95"] for v in ap.values() if v["ap50_95"] is not None]
    return {
        "operating_point_conf025": op,
        "ap_conf001_iou_nms045": {
            "per_class": ap,
            "mAP50": round(float(np.mean(ap50s)), 4) if ap50s else None,
            "mAP50_95": round(float(np.mean(ap95s)), 4) if ap95s else None,
        },
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Evaluate Phase 6F candidate checkpoint per domain.")
    parser.add_argument("--weights", type=Path, required=True)
    parser.add_argument("--output-json", type=Path, required=True)
    parser.add_argument("--mode", choices=["validation", "final-holdout-locked"], default="validation")
    parser.add_argument("--conf-op", type=float, default=0.25)
    parser.add_argument("--conf-raw", type=float, default=0.001)
    parser.add_argument("--iou-nms", type=float, default=0.45)
    parser.add_argument("--imgsz", type=int, default=640)
    args = parser.parse_args(argv)

    device = "cuda:0" if torch.cuda.is_available() else "cpu"
    model = YOLO(str(args.weights))
    ckpt_sha = sha256_file(args.weights)

    if args.mode == "validation":
        base_dir = DATA_ROOT / "splits" / "validation"
        rows = list(csv.DictReader((base_dir / "split_index.csv").open(encoding="utf-8")))
        chk_info = None
    else:
        base_dir = DATA_ROOT / "frozen" / "holdout_test"
        n_chk, digest = verify_frozen_checksums(base_dir)
        rows = list(csv.DictReader((base_dir / "frozen_manifest.csv").open(encoding="utf-8")))
        chk_info = {"checksums_verified": n_chk, "mismatches": 0, "digest": digest}
        print(f"Verified frozen holdout: {n_chk} files, 0 mismatches.", flush=True)

    rows_a = [r for r in rows if r["domain_type"] == "domain_a_forward_facing"]
    rows_b = [r for r in rows if r["domain_type"] == "domain_b_closeup"]

    res_a, rt_a = _eval_split(
        model,
        rows_a,
        base_dir / "domain_a_forward_facing" / "images",
        base_dir / "domain_a_forward_facing" / "labels",
        device,
        args.imgsz,
        args.iou_nms,
        args.conf_raw,
        f"{args.mode}:domain_a",
    )
    res_b, rt_b = _eval_split(
        model,
        rows_b,
        base_dir / "domain_b_closeup" / "images",
        base_dir / "domain_b_closeup" / "labels",
        device,
        args.imgsz,
        args.iou_nms,
        args.conf_raw,
        f"{args.mode}:domain_b",
    )

    res_india = [r for r in res_a if r["source_country"] == "India"]
    report = {
        "evaluated_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "mode": args.mode,
        "weights_path": str(args.weights.name),
        "weights_sha256": ckpt_sha,
        "weights_size_bytes": args.weights.stat().st_size,
        "model_names": model.names,
        "frozen_verification": chk_info,
        "settings": {"batch": 1, "imgsz": args.imgsz, "iou_nms": args.iou_nms, "conf_op": args.conf_op, "conf_raw": args.conf_raw},
        "runtime": {"domain_a": rt_a, "domain_b": rt_b},
        "domain_a_all": _summarize(res_a, [0, 1, 2, 3], args.conf_op, args.imgsz),
        "domain_a_india": _summarize(res_india, [0, 1, 2, 3], args.conf_op, args.imgsz),
        "domain_b_d40_only": _summarize(res_b, [3], args.conf_op, args.imgsz),
    }

    args.output_json.parent.mkdir(parents=True, exist_ok=True)
    args.output_json.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {args.output_json}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
