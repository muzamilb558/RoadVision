"""Reusable road-damage detection pipeline wrapping dual-local YOLO models and severity v2."""

from __future__ import annotations

from typing import Any, Dict, List

from .config import CLASS_DISPLAY_NAMES, V1_MODEL_VARIANT, Settings, settings
from .model_loader import ModelManager
from .preprocessing import DecodedImage, encode_bgr_to_jpeg_bytes
from .severity import apply_severity_v2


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
    variant: str = V1_MODEL_VARIANT,
    render_annotated: bool = True,
    config: Settings = settings,
) -> Dict[str, Any]:
    """Run real YOLO inference, score severity v2, optionally encode JPEG bytes in memory."""
    eff_conf = config.default_conf if conf is None else float(conf)
    eff_iou = config.default_iou if iou is None else float(iou)
    eff_imgsz = config.default_imgsz if imgsz is None else int(imgsz)

    slot = manager.get_slot(variant)
    result, pure_inference_ms = manager.predict_timed(
        image_bgr=decoded_image.image_bgr,
        conf=eff_conf,
        iou=eff_iou,
        imgsz=eff_imgsz,
        variant=variant,
    )

    class_names = slot.class_names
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

    detections, priority_score, overall_priority, raw_weighted_score, formula_version = (
        apply_severity_v2(
            raw_detections,
            image_width=decoded_image.width,
            image_height=decoded_image.height,
        )
    )

    annotated_bytes: bytes | None = None
    if render_annotated:
        annotated_bgr = result.plot(line_width=2, font_size=14)
        annotated_bytes = encode_bgr_to_jpeg_bytes(annotated_bgr, quality=92)

    return {
        "status": "success",
        "model_variant": slot.spec.variant,
        "model_id": slot.spec.model_id,
        "model_name": slot.spec.model_name,
        "model_version": slot.spec.model_version,
        "inspection_mode": slot.spec.inspection_mode,
        "image_name": decoded_image.filename,
        "image_width": decoded_image.width,
        "image_height": decoded_image.height,
        "total_detections": len(detections),
        "detections": detections,
        "priority_score": priority_score,
        "overall_priority": overall_priority,
        "raw_weighted_score": raw_weighted_score,
        "formula_version": formula_version,
        "inference_time_ms": pure_inference_ms,
        # Populated with persistent `/api/inspections/<id>/annotated-image` by the route handler.
        "annotated_image_url": "",
        "annotated_bytes": annotated_bytes,
    }
