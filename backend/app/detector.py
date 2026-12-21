"""Reusable road-damage detection pipeline wrapping YOLOv12s and severity scoring."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List

from .config import CLASS_DISPLAY_NAMES, Settings, settings
from .model_loader import ModelManager
from .preprocessing import DecodedImage, save_annotated_image
from .severity import apply_severity_to_detections


def _clamp_bbox_xyxy(
    raw_xyxy: List[float],
    image_width: int,
    image_height: int,
) -> List[int]:
    """Clamp predicted box coordinates to original-image pixel bounds `[0..W, 0..H]`."""
    x1, y1, x2, y2 = raw_xyxy
    cx1 = max(0, min(image_width, int(round(x1))))
    cy1 = max(0, min(image_height, int(round(y1))))
    cx2 = max(0, min(image_width, int(round(x2))))
    cy2 = max(0, min(image_height, int(round(y2))))
    if cx2 < cx1:
        cx1, cx2 = cx2, cx1
    if cy2 < cy1:
        cy1, cy2 = cy2, cy1
    return [cx1, cy1, cx2, cy2]


def detect_road_damage(
    manager: ModelManager,
    decoded_image: DecodedImage,
    conf: float | None = None,
    iou: float | None = None,
    imgsz: int | None = None,
    output_dir: Path | None = None,
    config: Settings = settings,
) -> Dict[str, Any]:
    """Run real YOLO inference, score severity, persist annotated output, and return JSON dict."""
    eff_conf = config.default_conf if conf is None else float(conf)
    eff_iou = config.default_iou if iou is None else float(iou)
    eff_imgsz = config.default_imgsz if imgsz is None else int(imgsz)

    result = manager.predict(
        image_bgr=decoded_image.image_bgr,
        conf=eff_conf,
        iou=eff_iou,
        imgsz=eff_imgsz,
    )

    class_names = manager.class_names
    raw_detections: List[Dict[str, Any]] = []
    boxes = result.boxes

    if boxes is not None and len(boxes) > 0:
        for box in boxes:
            cls_idx = int(box.cls[0].item())
            class_code = class_names.get(cls_idx, str(cls_idx))
            display_name = CLASS_DISPLAY_NAMES.get(class_code, class_code)
            confidence = round(float(box.conf[0].item()), 4)
            bbox_xyxy = _clamp_bbox_xyxy(
                raw_xyxy=[float(v) for v in box.xyxy[0].tolist()],
                image_width=decoded_image.width,
                image_height=decoded_image.height,
            )

            raw_detections.append(
                {
                    "class_index": cls_idx,
                    "class_code": class_code,
                    "class_name": display_name,
                    "confidence": confidence,
                    "bbox_xyxy": bbox_xyxy,
                }
            )

    # Sort descending by confidence for consistent presentation.
    raw_detections.sort(key=lambda item: item["confidence"], reverse=True)

    detections, priority_score, overall_priority = apply_severity_to_detections(raw_detections)

    # Render annotated image directly from actual model predictions.
    annotated_bgr = result.plot(line_width=2, font_size=14)
    saved_filename = save_annotated_image(
        annotated_bgr=annotated_bgr,
        original_filename=decoded_image.filename,
        output_dir=output_dir or config.output_dir,
    )

    return {
        "status": "success",
        "image_name": decoded_image.filename,
        "image_width": decoded_image.width,
        "image_height": decoded_image.height,
        "total_detections": len(detections),
        "detections": detections,
        "priority_score": priority_score,
        "overall_priority": overall_priority,
        "annotated_image_url": f"{config.output_url_prefix}/{saved_filename}",
    }
