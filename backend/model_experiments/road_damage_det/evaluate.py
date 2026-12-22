"""Phase 5A isolated side-by-side benchmark runner: Local YOLOv12s vs Cloud Road Damage DET.

Run from project root using the main `.venv`:
    .\\.venv\\Scripts\\python.exe -m backend.model_experiments.road_damage_det.evaluate

- Never modifies production backend modules or existing `outputs/model_tests/` artifacts.
- Never substitutes annotated images for missing unannotated originals.
- Invokes `.venv-roboflow\\Scripts\\python.exe` cleanly for `inference-sdk` so `.venv`
  keeps its exact verified PyTorch/CUDA/Ultralytics/NumPy/OpenCV versions.
- Stops cloud inference cleanly if `ROBOFLOW_API_KEY` is absent (no fabricated predictions).
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path
from typing import Any, Dict, List

import cv2
import numpy as np
import torch
from ultralytics import YOLO

from .config import (
    ANNOTATED_DIR,
    BONUS_MACRO_POTHOLE_IMAGES,
    COMPARISONS_DIR,
    DEFAULT_CONFIDENCE,
    DEFAULT_IMGSZ,
    DEFAULT_IOU,
    ENV_FILE_PATH,
    EVALUATION_SLOTS,
    LOCAL_MODEL_ID,
    LOCAL_WEIGHTS_PATH,
    MAX_CLOUD_REQUESTS_DEFAULT,
    ORIGINALS_DIR,
    RAW_DIR,
    ROBOFLOW_API_KEY_ENV,
    ROBOFLOW_API_URL,
    ROBOFLOW_MODEL_ID,
    ROBOFLOW_PYTHON,
    resolve_slot_image,
)
from .normalize_results import normalize_roboflow_prediction, normalize_yolo_detections
from .visualize import draw_detections, save_comparison_strip


def _is_api_key_configured() -> bool:
    if os.getenv(ROBOFLOW_API_KEY_ENV, "").strip():
        return True
    if not ENV_FILE_PATH.is_file():
        return False
    for line in ENV_FILE_PATH.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key, val = stripped.split("=", 1)
        if key.strip() == ROBOFLOW_API_KEY_ENV and val.strip().strip('"').strip("'"):
            return True
    return False


def _run_local_yolo(
    image_paths: List[Path],
    conf: float,
    iou: float,
    imgsz: int,
) -> Dict[str, Any]:
    if not LOCAL_WEIGHTS_PATH.is_file():
        raise FileNotFoundError(f"Local baseline weights missing: {LOCAL_WEIGHTS_PATH}")

    device = "cuda:0" if torch.cuda.is_available() else "cpu"
    t_load = time.perf_counter()
    model = YOLO(str(LOCAL_WEIGHTS_PATH))
    load_ms = (time.perf_counter() - t_load) * 1000.0
    names = {int(k): str(v) for k, v in model.names.items()}

    # Warmup so steady-state timing is accurate.
    dummy = np.zeros((imgsz, imgsz, 3), dtype=np.uint8)
    _ = model.predict(source=dummy, conf=conf, iou=iou, imgsz=imgsz, device=device, verbose=False)
    if device.startswith("cuda"):
        torch.cuda.synchronize()

    per_image: List[Dict[str, Any]] = []
    for img_path in image_paths:
        img = cv2.imread(str(img_path))
        if img is None:
            raise ValueError(f"Failed to read image: {img_path}")
        h, w = img.shape[:2]

        if device.startswith("cuda"):
            torch.cuda.synchronize()
        t0 = time.perf_counter()
        results = model.predict(
            source=img, conf=conf, iou=iou, imgsz=imgsz, device=device, verbose=False
        )
        if device.startswith("cuda"):
            torch.cuda.synchronize()
        wall_ms = (time.perf_counter() - t0) * 1000.0

        res = results[0]
        raw_dets: List[Dict[str, Any]] = []
        if res.boxes is not None and len(res.boxes) > 0:
            for box in res.boxes:
                cls_id = int(box.cls[0].item())
                raw_dets.append(
                    {
                        "class_id": cls_id,
                        "class_name": names.get(cls_id, str(cls_id)),
                        "confidence": round(float(box.conf[0].item()), 4),
                        "bbox_xyxy": [round(float(v), 2) for v in box.xyxy[0].tolist()],
                    }
                )

        norm_dets = normalize_yolo_detections(raw_dets, w, h)
        annotated = draw_detections(img, norm_dets)
        out_path = ANNOTATED_DIR / f"{img_path.stem}_yolo12s.jpg"
        cv2.imwrite(str(out_path), annotated, [cv2.IMWRITE_JPEG_QUALITY, 92])

        per_image.append(
            {
                "image": img_path.name,
                "image_path": str(img_path),
                "image_size": {"width": w, "height": h},
                "wall_time_ms": round(wall_ms, 2),
                "ultralytics_speed_ms": {k: round(float(v), 2) for k, v in (res.speed or {}).items()},
                "num_detections": len(norm_dets),
                "raw_detections": raw_dets,
                "normalized_detections": norm_dets,
                "annotated_path": str(out_path),
            }
        )

    payload = {
        "model_id": LOCAL_MODEL_ID,
        "device": device,
        "conf_threshold": conf,
        "iou_threshold": iou,
        "imgsz": imgsz,
        "load_time_ms": round(load_ms, 2),
        "classes": names,
        "results": per_image,
    }
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    (RAW_DIR / "local_yolo12s_raw.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload


def _run_cloud_subprocess(
    image_paths: List[Path],
    conf: float,
    iou: float,
    max_requests: int,
) -> Dict[str, Any]:
    out_json = RAW_DIR / "cloud_road_damage_det_raw.json"
    if not ROBOFLOW_PYTHON.is_file():
        raise FileNotFoundError(
            f"Isolated Roboflow environment not found at {ROBOFLOW_PYTHON}. "
            "Install requirements-experiment.txt into .venv-roboflow first."
        )

    cmd = [
        str(ROBOFLOW_PYTHON),
        "-m",
        "backend.model_experiments.road_damage_det.roboflow_client",
        "--images",
        *[str(p) for p in image_paths],
        "--output-json",
        str(out_json),
        "--model-id",
        ROBOFLOW_MODEL_ID,
        "--api-url",
        ROBOFLOW_API_URL,
        "--confidence-threshold",
        str(conf),
        "--iou",
        str(iou),
        "--max-requests",
        str(max_requests),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.stdout.strip():
        print(proc.stdout.strip())
    if proc.stderr.strip():
        print(proc.stderr.strip(), file=sys.stderr)
    if not out_json.is_file():
        raise RuntimeError(f"Cloud client exited with code {proc.returncode} without producing JSON.")
    return json.loads(out_json.read_text(encoding="utf-8"))


def _validated_confidence(raw: str) -> float:
    val = float(raw)
    if not (0.0 < val <= 1.0):
        raise argparse.ArgumentTypeError(
            f"confidence threshold must be in (0, 1], got {val}."
        )
    return val


def main() -> int:
    parser = argparse.ArgumentParser(description="Benchmark Local YOLOv12s vs Cloud Road Damage DET.")
    parser.add_argument(
        "--confidence-threshold",
        "--conf",
        dest="conf",
        type=_validated_confidence,
        default=DEFAULT_CONFIDENCE,
        help="Confidence threshold in (0, 1] forwarded to both local YOLO and Roboflow SDK (default: 0.25).",
    )
    parser.add_argument("--iou", type=float, default=DEFAULT_IOU)
    parser.add_argument("--imgsz", type=int, default=DEFAULT_IMGSZ)
    parser.add_argument("--max-requests", type=int, default=MAX_CLOUD_REQUESTS_DEFAULT)
    parser.add_argument("--include-bonus", action="store_true", help="Also run bonus macro pothole photos.")
    parser.add_argument("--local-only", action="store_true", help="Skip cloud inference explicitly.")
    args = parser.parse_args()

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    ANNOTATED_DIR.mkdir(parents=True, exist_ok=True)
    COMPARISONS_DIR.mkdir(parents=True, exist_ok=True)

    present_paths: List[Path] = []
    missing_slots: List[Dict[str, str]] = []
    slot_map: Dict[str, Dict[str, str]] = {}

    for slot in EVALUATION_SLOTS:
        resolved = resolve_slot_image(slot, ORIGINALS_DIR)
        if resolved is None:
            missing_slots.append(
                {
                    "slot_id": slot.slot_id,
                    "expected_filename": slot.filename,
                    "description": slot.description,
                    "notes": slot.notes,
                }
            )
            print(f"[MISSING ORIGINAL] {slot.slot_id}: {slot.filename} — {slot.notes}")
        else:
            present_paths.append(resolved)
            slot_map[resolved.name] = {"slot_id": slot.slot_id, "description": slot.description}

    if args.include_bonus:
        for fname in BONUS_MACRO_POTHOLE_IMAGES:
            p = ORIGINALS_DIR / fname
            if p.is_file() and p not in present_paths:
                present_paths.append(p)
                slot_map[p.name] = {"slot_id": f"bonus_{p.stem}", "description": f"Bonus image {fname}"}

    if not present_paths:
        print("ERROR: No unannotated original images found.", file=sys.stderr)
        return 1

    print(f"\nRunning Local YOLOv12s baseline on {len(present_paths)} unannotated image(s)...")
    local_payload = _run_local_yolo(present_paths, conf=args.conf, iou=args.iou, imgsz=args.imgsz)
    local_by_name = {r["image"]: r for r in local_payload["results"]}

    cloud_status = "skipped_flag"
    cloud_by_name: Dict[str, Dict[str, Any]] = {}
    if args.local_only:
        print("\nCloud inference skipped (--local-only).")
    elif not _is_api_key_configured():
        cloud_status = "missing_api_key"
        print(
            "\n[CLOUD STOPPED] ROBOFLOW_API_KEY is not set in environment or root .env.\n"
            "  1. Copy `.env.example` to `.env` in the project root.\n"
            "  2. Set `ROBOFLOW_API_KEY=<your_private_key>` inside `.env` (never commit `.env` or paste in chat).\n"
            "  3. Re-run this command to execute real Cloud Road Damage DET inference."
        )
    else:
        print(
            f"\nRunning Cloud Road Damage DET ({ROBOFLOW_MODEL_ID}) on {len(present_paths)} image(s) "
            f"(max_requests={args.max_requests})..."
        )
        try:
            cloud_payload = _run_cloud_subprocess(
                present_paths, conf=args.conf, iou=args.iou, max_requests=args.max_requests
            )
            cloud_status = "executed"
            for rec in cloud_payload.get("results", []):
                if rec.get("status") == "success":
                    local_rec = local_by_name[rec["image"]]
                    w = local_rec["image_size"]["width"]
                    h = local_rec["image_size"]["height"]
                    norm = normalize_roboflow_prediction(rec["raw_response"], w, h)
                    rec["normalized_detections"] = norm
                    rec["num_detections"] = len(norm)
                    img = cv2.imread(str(local_rec["image_path"]))
                    ann = draw_detections(img, norm)
                    ann_path = ANNOTATED_DIR / f"{Path(rec['image']).stem}_road_damage_det.jpg"
                    cv2.imwrite(str(ann_path), ann, [cv2.IMWRITE_JPEG_QUALITY, 92])
                    rec["annotated_path"] = str(ann_path)
                cloud_by_name[rec["image"]] = rec
        except Exception as exc:
            cloud_status = "error"
            print(f"[CLOUD ERROR] {exc}", file=sys.stderr)

    # Generate 3-panel comparisons for every evaluated unannotated original.
    comparison_rows: List[Dict[str, Any]] = []
    for img_path in present_paths:
        lrec = local_by_name[img_path.name]
        crec = cloud_by_name.get(img_path.name)

        orig_bgr = cv2.imread(str(img_path))
        local_ann_bgr = cv2.imread(lrec["annotated_path"])
        local_summary = f"{lrec['num_detections']} det | {lrec['wall_time_ms']:.1f} ms ({local_payload['device']})"

        cloud_ann_bgr = None
        if crec and crec.get("status") == "success":
            cloud_ann_bgr = cv2.imread(crec["annotated_path"])
            cloud_summary = f"{crec['num_detections']} det | {crec['wall_time_ms']:.1f} ms (cloud RTT)"
        elif crec and crec.get("status") == "error":
            cloud_summary = f"API error: {crec.get('error', 'unknown')[:40]}"
        elif cloud_status == "missing_api_key":
            cloud_summary = "Skipped (ROBOFLOW_API_KEY missing)"
        else:
            cloud_summary = f"Not run ({cloud_status})"

        comp_path = COMPARISONS_DIR / f"{img_path.stem}_comparison.jpg"
        save_comparison_strip(
            original_bgr=orig_bgr,
            local_annotated_bgr=local_ann_bgr,
            local_summary=local_summary,
            cloud_annotated_bgr=cloud_ann_bgr,
            cloud_summary=cloud_summary,
            output_path=comp_path,
        )

        comparison_rows.append(
            {
                "slot": slot_map[img_path.name]["slot_id"],
                "description": slot_map[img_path.name]["description"],
                "image": img_path.name,
                "image_size": lrec["image_size"],
                "local_yolo12s": {
                    "num_detections": lrec["num_detections"],
                    "wall_time_ms": lrec["wall_time_ms"],
                    "detections": lrec["normalized_detections"],
                    "annotated_path": lrec["annotated_path"],
                },
                "cloud_road_damage_det": (
                    {
                        "status": crec["status"],
                        "num_detections": crec.get("num_detections"),
                        "wall_time_ms": crec.get("wall_time_ms"),
                        "detections": crec.get("normalized_detections"),
                        "annotated_path": crec.get("annotated_path"),
                        "error": crec.get("error"),
                    }
                    if crec
                    else {"status": cloud_status}
                ),
                "comparison_path": str(comp_path),
            }
        )

    summary = {
        "local_model_id": LOCAL_MODEL_ID,
        "cloud_model_id": ROBOFLOW_MODEL_ID,
        "cloud_api_url": ROBOFLOW_API_URL,
        "cloud_status": cloud_status,
        "conf_threshold": args.conf,
        "iou_threshold": args.iou,
        "missing_slots": missing_slots,
        "comparisons": comparison_rows,
    }
    summary_path = RAW_DIR / "comparison_summary.json"
    summary_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"\nSaved summary: {summary_path}")
    print(f"Saved {len(comparison_rows)} comparison strip(s) in {COMPARISONS_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
