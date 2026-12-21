"""Phase 1 real-inference verification script for RoadVision road-damage models.

Loads local pretrained YOLO weights (Candidate B YOLOv12s or Candidate C YOLOv8s),
runs genuine inference on real road images, logs class predictions, confidence
scores, bounding boxes, and timing metrics, and saves annotated output images plus
a JSON report.
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import sys
import time
from pathlib import Path
from typing import Any, Dict, List

import cv2
import numpy as np
import torch
import ultralytics
from huggingface_hub import hf_hub_download
from ultralytics import YOLO

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from model_info import MODEL_CANDIDATES, PROJECT_ROOT, WEIGHTS_DIR, get_model_info

DEFAULT_IMAGES_DIR = PROJECT_ROOT / "outputs" / "model_tests" / "original"
DEFAULT_OUTPUT_DIR = PROJECT_ROOT / "outputs" / "model_tests" / "annotated"
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def collect_environment_info() -> Dict[str, Any]:
    cuda_available = torch.cuda.is_available()
    env: Dict[str, Any] = {
        "os": platform.platform(),
        "python": platform.python_version(),
        "torch": torch.__version__,
        "ultralytics": ultralytics.__version__,
        "cuda_available": cuda_available,
        "cuda_version_torch": torch.version.cuda,
        "gpu_name": torch.cuda.get_device_name(0) if cuda_available else None,
        "gpu_vram_mb": (
            round(torch.cuda.get_device_properties(0).total_memory / (1024 ** 2), 1)
            if cuda_available
            else None
        ),
    }
    return env


def resolve_weights(model_key: str, weights_override: str | None = None) -> Path:
    if weights_override:
        path = Path(weights_override).resolve()
        if not path.is_file():
            raise FileNotFoundError(f"Weights file not found: {path}")
        return path

    info = get_model_info(model_key)
    local_file = info.get("local_weights_file")
    if not local_file:
        raise ValueError(
            f"Model '{model_key}' has no local weights (API-only). "
            "Use ROBOFLOW_API_KEY for hosted inference instead."
        )

    path = Path(local_file)
    if path.is_file():
        return path

    WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Downloading weights from Hugging Face: {info['repo_id']} / {info['weights_filename']}")
    downloaded = hf_hub_download(
        repo_id=info["repo_id"],
        filename=info["weights_filename"],
        local_dir=str(WEIGHTS_DIR),
    )
    return Path(downloaded)


def list_input_images(images_arg: str | None) -> List[Path]:
    target = Path(images_arg).resolve() if images_arg else DEFAULT_IMAGES_DIR
    if target.is_file():
        return [target]
    if not target.is_dir():
        raise FileNotFoundError(f"Image path does not exist: {target}")
    files = sorted(p for p in target.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS)
    if not files:
        raise FileNotFoundError(f"No image files found in: {target}")
    return files


def run_model_verification(
    model_key: str,
    image_paths: List[Path],
    output_dir: Path,
    conf: float,
    iou: float,
    imgsz: int,
    device: str,
    weights_override: str | None = None,
) -> Dict[str, Any]:
    info = get_model_info(model_key)
    weights_path = resolve_weights(model_key, weights_override)

    model_out_dir = output_dir / model_key
    model_out_dir.mkdir(parents=True, exist_ok=True)

    print(f"\n{'=' * 72}")
    print(f"MODEL  : {info['name']} ({model_key})")
    print(f"WEIGHTS: {weights_path} ({weights_path.stat().st_size:,} bytes)")
    print(f"DEVICE : {device} | conf={conf} | iou={iou} | imgsz={imgsz}")
    print(f"{'=' * 72}")

    t_load_start = time.perf_counter()
    model = YOLO(str(weights_path))
    load_time_ms = (time.perf_counter() - t_load_start) * 1000.0

    names: Dict[int, str] = {int(k): str(v) for k, v in model.names.items()}
    print(f"Model loaded in {load_time_ms:.1f} ms | Classes: {names}")

    # Warmup pass using first image size (or blank tensor) so steady-state timing is accurate
    warmup_img = np.zeros((imgsz, imgsz, 3), dtype=np.uint8)
    _ = model.predict(source=warmup_img, conf=conf, iou=iou, imgsz=imgsz, device=device, verbose=False)
    if device.startswith("cuda") and torch.cuda.is_available():
        torch.cuda.synchronize()

    per_image_results: List[Dict[str, Any]] = []
    total_detections = 0
    total_infer_ms = 0.0

    for img_path in image_paths:
        img = cv2.imread(str(img_path))
        if img is None:
            raise ValueError(f"Failed to read image with OpenCV: {img_path}")
        height, width = img.shape[:2]

        if device.startswith("cuda") and torch.cuda.is_available():
            torch.cuda.synchronize()
        t0 = time.perf_counter()
        results = model.predict(
            source=str(img_path),
            conf=conf,
            iou=iou,
            imgsz=imgsz,
            device=device,
            verbose=False,
        )
        if device.startswith("cuda") and torch.cuda.is_available():
            torch.cuda.synchronize()
        wall_ms = (time.perf_counter() - t0) * 1000.0
        total_infer_ms += wall_ms

        result = results[0]
        speed = result.speed or {}
        detections: List[Dict[str, Any]] = []
        boxes = result.boxes

        if boxes is not None and len(boxes) > 0:
            for box in boxes:
                x1, y1, x2, y2 = [round(float(v), 2) for v in box.xyxy[0].tolist()]
                cls_id = int(box.cls[0].item())
                score = round(float(box.conf[0].item()), 4)
                detections.append(
                    {
                        "class_id": cls_id,
                        "class_name": names.get(cls_id, str(cls_id)),
                        "confidence": score,
                        "bbox_xyxy": [x1, y1, x2, y2],
                        "width_px": round(x2 - x1, 2),
                        "height_px": round(y2 - y1, 2),
                    }
                )

        # Save annotated output image rendered by Ultralytics directly from model predictions
        annotated_bgr = result.plot(line_width=2, font_size=14)
        annotated_path = model_out_dir / f"{img_path.stem}_annotated.jpg"
        cv2.imwrite(str(annotated_path), annotated_bgr)

        total_detections += len(detections)
        print(
            f"\n[{img_path.name}] {width}x{height} | {wall_ms:.1f} ms "
            f"(pre={speed.get('preprocess', 0):.1f}, inf={speed.get('inference', 0):.1f}, "
            f"post={speed.get('postprocess', 0):.1f} ms) | {len(detections)} detection(s)"
        )
        for i, det in enumerate(detections, start=1):
            print(
                f"  #{i}: {det['class_name']} | conf={det['confidence']:.4f} "
                f"| xyxy={det['bbox_xyxy']}"
            )
        print(f"  Saved: {annotated_path}")

        per_image_results.append(
            {
                "image": img_path.name,
                "image_path": str(img_path),
                "image_size": {"width": width, "height": height},
                "annotated_path": str(annotated_path),
                "wall_time_ms": round(wall_ms, 2),
                "ultralytics_speed_ms": {k: round(float(v), 2) for k, v in speed.items()},
                "num_detections": len(detections),
                "detections": detections,
            }
        )

    avg_ms = total_infer_ms / len(image_paths)
    report: Dict[str, Any] = {
        "model_key": model_key,
        "model_name": info["name"],
        "source_url": info["source_url"],
        "architecture": info["architecture"],
        "license_weights": info["license_weights"],
        "license_runtime": info["license_runtime"],
        "weights_path": str(weights_path),
        "weights_bytes": weights_path.stat().st_size,
        "classes": names,
        "device": device,
        "conf_threshold": conf,
        "iou_threshold": iou,
        "imgsz": imgsz,
        "load_time_ms": round(load_time_ms, 2),
        "avg_wall_time_ms": round(avg_ms, 2),
        "total_detections": total_detections,
        "images_tested": len(image_paths),
        "results": per_image_results,
    }

    report_path = model_out_dir / "results.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"\nSaved JSON report: {report_path}")
    print(f"Summary: {total_detections} total detections across {len(image_paths)} images | avg {avg_ms:.1f} ms/img")
    return report


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Verify real road-damage detection inference.")
    parser.add_argument(
        "--model",
        default="candidate_b_hf_yolo12s",
        help="Model key from model_info.py, or 'all-local' to run Candidates B and C.",
    )
    parser.add_argument("--weights", default=None, help="Optional override path to .pt weights.")
    parser.add_argument("--images", default=None, help="Image file or directory (default: outputs/model_tests/original).")
    parser.add_argument("--output-dir", default=str(DEFAULT_OUTPUT_DIR), help="Directory for annotated outputs.")
    parser.add_argument("--conf", type=float, default=0.25, help="Confidence threshold.")
    parser.add_argument("--iou", type=float, default=0.45, help="NMS IoU threshold.")
    parser.add_argument("--imgsz", type=int, default=640, help="Inference image size.")
    parser.add_argument(
        "--device",
        default="cuda:0" if torch.cuda.is_available() else "cpu",
        help="PyTorch device (e.g., cuda:0 or cpu).",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    env = collect_environment_info()
    print("Environment:", json.dumps(env, indent=2))

    image_paths = list_input_images(args.images)
    output_dir = Path(args.output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)

    if args.model == "all-local":
        keys = [k for k, v in MODEL_CANDIDATES.items() if v.get("local_weights_file")]
    else:
        keys = [args.model]

    all_reports: List[Dict[str, Any]] = []
    for key in keys:
        rep = run_model_verification(
            model_key=key,
            image_paths=image_paths,
            output_dir=output_dir,
            conf=args.conf,
            iou=args.iou,
            imgsz=args.imgsz,
            device=args.device,
            weights_override=args.weights if len(keys) == 1 else None,
        )
        all_reports.append(rep)

    # Also write a combined comparison summary when running multiple models
    if len(all_reports) > 1:
        summary_path = output_dir / "comparison_summary.json"
        summary_path.write_text(
            json.dumps({"environment": env, "models": all_reports}, indent=2),
            encoding="utf-8",
        )
        print(f"\nSaved combined comparison report: {summary_path}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
