"""Rule-based prototype severity and priority-scoring engine for RoadVision.

IMPORTANT — PROTOTYPE DISCLAIMER & CONCEPTUAL DISTINCTION:
- This module is completely separate from the local YOLO object detection models.
- Its labels, weights, and score thresholds are preliminary prototype heuristics
  for college mini-project demonstration — NOT official road-engineering standards.
- **Confidence is NOT severity.**
  - *Confidence* (0.0–1.0) is the detector's statistical certainty that a bounding box
    actually contains a given damage class.
  - *Severity* (Low / Medium / High / Informational) is assigned solely from the
    detected damage category (e.g., a 0.95-confidence D00 longitudinal crack is still
    "Low" severity, while a D40 pothole is "High" severity regardless of confidence).
- Severity v2 (`v2_area_smooth`) decouples confidence from dominating the score,
  scales each box by its relative image area (`area_ratio`), and applies smooth
  exponential saturation so severe multi-damage scenes rank smoothly in `[1..100]`:
      area_ratio  = max(0.0, ((x2 - x1) * (y2 - y1)) / (image_width * image_height))
      size_factor = min(1.5, 1.0 + sqrt(area_ratio) * 1.2)
      conf_factor = 0.7 + 0.3 * confidence
      term        = weight * conf_factor * size_factor   (0.0 if weight == 0)
      score       = min(100, max(1, round(100 * (1 - exp(-0.22 * sum(term))))))
  It handles both `nc=5` (`v1_dashcam`, includes `Repair`) and `nc=4` (`v2_closeup`,
  no `Repair` class) seamlessly.
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Mapping, Sequence, Tuple

from .config import (
    CLASS_PRIORITY_WEIGHTS,
    CLASS_SEVERITY_LABELS,
    PRIORITY_LOW_MAX,
    PRIORITY_MEDIUM_MAX,
    SEVERITY_CONF_BASE,
    SEVERITY_CONF_SCALE,
    SEVERITY_FORMULA_VERSION,
    SEVERITY_SATURATION_K,
    SEVERITY_SIZE_AREA_COEFF,
    SEVERITY_SIZE_MAX,
)


def compute_area_ratio(
    bbox_xyxy: Sequence[float | int] | None,
    image_width: int = 0,
    image_height: int = 0,
) -> float:
    """Compute relative bounding-box area in `[0.0, 1.0]` (returns `0.0` if dims missing)."""
    if bbox_xyxy is None or len(bbox_xyxy) != 4:
        return 0.0
    if image_width <= 0 or image_height <= 0:
        return 0.0
    x1, y1, x2, y2 = bbox_xyxy
    box_w = max(0.0, float(x2) - float(x1))
    box_h = max(0.0, float(y2) - float(y1))
    img_area = float(image_width) * float(image_height)
    if img_area <= 0.0:
        return 0.0
    return max(0.0, min(1.0, (box_w * box_h) / img_area))


def get_class_severity(
    class_code: str,
    severity_map: Mapping[str, str] = CLASS_SEVERITY_LABELS,
    weight_map: Mapping[str, int] = CLASS_PRIORITY_WEIGHTS,
) -> Tuple[str, int]:
    """Return `(severity_label, priority_weight)` for a model class code.

    Unknown classes fall back to `("Unknown", 0)` so new/unexpected labels never crash scoring.
    """
    severity = severity_map.get(class_code, "Unknown")
    weight = int(weight_map.get(class_code, 0))
    return severity, weight


def classify_overall_priority(
    priority_score: int,
    total_detections: int,
    has_active_damage: bool,
    low_max: int = PRIORITY_LOW_MAX,
    medium_max: int = PRIORITY_MEDIUM_MAX,
) -> str:
    """Map a priority score and detection summary to an overall priority tier.

    - No detections -> `"None"` (kept separate from `"Low"` damage).
    - Only `Repair` / zero-weight informational detections -> `"Informational"`.
    - Active damage detections:
        - `0–30`   -> `"Low"`
        - `31–65`  -> `"Medium"`
        - `66–100` -> `"High"`
    """
    if total_detections == 0:
        return "None"
    if not has_active_damage:
        return "Informational"
    if priority_score <= low_max:
        return "Low"
    if priority_score <= medium_max:
        return "Medium"
    return "High"


def calculate_priority_details(
    detections: Sequence[Mapping[str, Any]],
    image_width: int = 0,
    image_height: int = 0,
    low_max: int = PRIORITY_LOW_MAX,
    medium_max: int = PRIORITY_MEDIUM_MAX,
    conf_base: float = SEVERITY_CONF_BASE,
    conf_scale: float = SEVERITY_CONF_SCALE,
    size_area_coeff: float = SEVERITY_SIZE_AREA_COEFF,
    size_max: float = SEVERITY_SIZE_MAX,
    saturation_k: float = SEVERITY_SATURATION_K,
) -> Tuple[int, str, float]:
    """Compute `(priority_score, overall_priority, raw_weighted_score)` using `v2_area_smooth`."""
    total = len(detections)
    if total == 0:
        return 0, "None", 0.0

    raw_weighted = 0.0
    has_active_damage = False

    for det in detections:
        weight = int(det.get("priority_weight", 0))
        if weight > 0:
            has_active_damage = True
        if weight <= 0:
            continue

        # Clamp confidence defensively in case callers pass unvalidated numbers.
        confidence = max(0.0, min(1.0, float(det.get("confidence", 0.0))))
        conf_factor = conf_base + conf_scale * confidence

        if "area_ratio" in det and det["area_ratio"] is not None:
            area_ratio = max(0.0, min(1.0, float(det["area_ratio"])))
        else:
            area_ratio = compute_area_ratio(
                bbox_xyxy=det.get("bbox_xyxy"),
                image_width=image_width,
                image_height=image_height,
            )
        size_factor = min(size_max, 1.0 + math.sqrt(area_ratio) * size_area_coeff)
        raw_weighted += weight * conf_factor * size_factor

    raw_rounded = round(raw_weighted, 4)
    if not has_active_damage or raw_weighted <= 0.0:
        priority_score = 0
    else:
        priority_score = min(100, max(1, round(100.0 * (1.0 - math.exp(-saturation_k * raw_weighted)))))

    overall_priority = classify_overall_priority(
        priority_score=priority_score,
        total_detections=total,
        has_active_damage=has_active_damage,
        low_max=low_max,
        medium_max=medium_max,
    )
    return priority_score, overall_priority, raw_rounded


def calculate_priority(
    detections: Sequence[Mapping[str, Any]],
    image_width: int = 0,
    image_height: int = 0,
    low_max: int = PRIORITY_LOW_MAX,
    medium_max: int = PRIORITY_MEDIUM_MAX,
) -> Tuple[int, str]:
    """Backward-compatible wrapper returning `(priority_score, overall_priority)`."""
    score, overall, _ = calculate_priority_details(
        detections=detections,
        image_width=image_width,
        image_height=image_height,
        low_max=low_max,
        medium_max=medium_max,
    )
    return score, overall


def apply_severity_v2(
    raw_detections: Sequence[Dict[str, Any]],
    image_width: int = 0,
    image_height: int = 0,
    severity_map: Mapping[str, str] = CLASS_SEVERITY_LABELS,
    weight_map: Mapping[str, int] = CLASS_PRIORITY_WEIGHTS,
) -> Tuple[List[Dict[str, Any]], int, str, float, str]:
    """Attach category severity, weight, and `area_ratio`; return full `v2_area_smooth` summary."""
    enriched: List[Dict[str, Any]] = []
    for det in raw_detections:
        severity, weight = get_class_severity(
            class_code=str(det["class_code"]),
            severity_map=severity_map,
            weight_map=weight_map,
        )
        area_ratio = compute_area_ratio(
            bbox_xyxy=det.get("bbox_xyxy"),
            image_width=image_width,
            image_height=image_height,
        )
        enriched.append(
            {
                **det,
                "severity": severity,
                "priority_weight": weight,
                "area_ratio": round(area_ratio, 6),
            }
        )

    score, overall, raw_weighted = calculate_priority_details(
        enriched,
        image_width=image_width,
        image_height=image_height,
    )
    return enriched, score, overall, raw_weighted, SEVERITY_FORMULA_VERSION


def apply_severity_to_detections(
    raw_detections: Sequence[Dict[str, Any]],
    image_width: int = 0,
    image_height: int = 0,
    severity_map: Mapping[str, str] = CLASS_SEVERITY_LABELS,
    weight_map: Mapping[str, int] = CLASS_PRIORITY_WEIGHTS,
) -> Tuple[List[Dict[str, Any]], int, str]:
    """Attach category-based severity, weight, and `area_ratio`; return `(detections, score, tier)`."""
    enriched, score, overall, _, _ = apply_severity_v2(
        raw_detections=raw_detections,
        image_width=image_width,
        image_height=image_height,
        severity_map=severity_map,
        weight_map=weight_map,
    )
    return enriched, score, overall
