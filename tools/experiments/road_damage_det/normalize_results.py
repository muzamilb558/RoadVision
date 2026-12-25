"""Normalize raw YOLOv12s and Roboflow Road Damage DET outputs without losing raw labels."""

from __future__ import annotations

from typing import Any, Dict, List

from .config import CLASS_EQUIVALENCE_MAP


def normalize_class_label(raw_label: str) -> tuple[str, bool]:
    """Return `(canonical_label, is_direct_equivalent)` while keeping raw label untouched."""
    key = raw_label.strip().lower()
    if key in CLASS_EQUIVALENCE_MAP:
        canonical = CLASS_EQUIVALENCE_MAP[key]
        is_equiv = "(Cloud-only)" not in canonical and "non-identical" not in canonical
        return canonical, is_equiv
    return f"{raw_label} (Unmapped)", False


def clamp_xyxy(
    x1: float, y1: float, x2: float, y2: float, img_width: int, img_height: int
) -> List[int]:
    """Clamp bounding box coordinates to integer pixel bounds `[0..W, 0..H]`."""
    cx1 = max(0, min(img_width, int(round(x1))))
    cy1 = max(0, min(img_height, int(round(y1))))
    cx2 = max(0, min(img_width, int(round(x2))))
    cy2 = max(0, min(img_height, int(round(y2))))
    if cx2 < cx1:
        cx1, cx2 = cx2, cx1
    if cy2 < cy1:
        cy1, cy2 = cy2, cy1
    return [cx1, cy1, cx2, cy2]


def normalize_roboflow_prediction(
    raw_response: Dict[str, Any],
    image_width: int,
    image_height: int,
) -> List[Dict[str, Any]]:
    """Convert Roboflow center-based `(x, y, width, height)` predictions to normalized dicts."""
    normalized: List[Dict[str, Any]] = []
    for pred in raw_response.get("predictions", []) or []:
        cx = float(pred["x"])
        cy = float(pred["y"])
        w = float(pred["width"])
        h = float(pred["height"])
        x1, y1, x2, y2 = cx - (w / 2.0), cy - (h / 2.0), cx + (w / 2.0), cy + (h / 2.0)

        raw_label = str(pred.get("class", "unknown"))
        canonical, is_equiv = normalize_class_label(raw_label)
        normalized.append(
            {
                "raw_label": raw_label,
                "raw_class_id": pred.get("class_id"),
                "canonical_label": canonical,
                "is_direct_equivalent": is_equiv,
                "confidence": round(float(pred.get("confidence", 0.0)), 4),
                "bbox_xyxy": clamp_xyxy(x1, y1, x2, y2, image_width, image_height),
                "bbox_center_wh": {
                    "x": round(cx, 2),
                    "y": round(cy, 2),
                    "width": round(w, 2),
                    "height": round(h, 2),
                },
            }
        )
    normalized.sort(key=lambda item: item["confidence"], reverse=True)
    return normalized


def normalize_yolo_detections(
    raw_detections: List[Dict[str, Any]],
    image_width: int,
    image_height: int,
) -> List[Dict[str, Any]]:
    """Normalize local YOLOv12s detections while preserving original `D00/D10/D20/D40/Repair`."""
    normalized: List[Dict[str, Any]] = []
    for det in raw_detections:
        raw_label = str(det["class_name"])
        x1, y1, x2, y2 = [float(v) for v in det["bbox_xyxy"]]
        canonical, is_equiv = normalize_class_label(raw_label)
        normalized.append(
            {
                "raw_label": raw_label,
                "raw_class_id": det.get("class_id"),
                "canonical_label": canonical,
                "is_direct_equivalent": is_equiv,
                "confidence": round(float(det["confidence"]), 4),
                "bbox_xyxy": clamp_xyxy(x1, y1, x2, y2, image_width, image_height),
            }
        )
    normalized.sort(key=lambda item: item["confidence"], reverse=True)
    return normalized
