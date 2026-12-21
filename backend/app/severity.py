"""Rule-based prototype severity and priority-scoring engine for RoadVision.

IMPORTANT — PROTOTYPE DISCLAIMER & CONCEPTUAL DISTINCTION:
- This module is completely separate from the YOLOv12s object detection model.
- Its labels, weights, and score thresholds are preliminary prototype heuristics
  for college mini-project demonstration — NOT official road-engineering standards.
- **Confidence is NOT severity.**
  - *Confidence* (0.0–1.0) is the detector's statistical certainty that a bounding box
    actually contains a given damage class.
  - *Severity* (Low / Medium / High / Informational) is assigned solely from the
    detected damage category (e.g., a 0.95-confidence D00 longitudinal crack is still
    "Low" severity, while a D40 pothole is "High" severity regardless of confidence).
- The overall priority score blends category risk weights with detection confidence
  to rank which images merit human inspection first:
      score = min(100, round(sum(weight * confidence) * 25))
  It does NOT measure physical crack length, width, pothole depth, or structural failure.
"""

from __future__ import annotations

from typing import Any, Dict, List, Mapping, Sequence, Tuple

from .config import (
    CLASS_PRIORITY_WEIGHTS,
    CLASS_SEVERITY_LABELS,
    PRIORITY_LOW_MAX,
    PRIORITY_MEDIUM_MAX,
    PRIORITY_SCORE_SCALE,
)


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


def calculate_priority(
    detections: Sequence[Mapping[str, Any]],
    score_scale: float = PRIORITY_SCORE_SCALE,
    low_max: int = PRIORITY_LOW_MAX,
    medium_max: int = PRIORITY_MEDIUM_MAX,
) -> Tuple[int, str]:
    """Compute `(priority_score, overall_priority)` from severity-annotated detections.

    Uses each detection's `priority_weight` and detector `confidence`:
        score = min(100, round(sum(weight * confidence) * score_scale))
    """
    total = len(detections)
    if total == 0:
        return 0, "None"

    weighted_sum = 0.0
    has_active_damage = False

    for det in detections:
        weight = int(det.get("priority_weight", 0))
        confidence = float(det.get("confidence", 0.0))
        # Clamp confidence defensively in case callers pass unvalidated numbers.
        confidence = max(0.0, min(1.0, confidence))
        if weight > 0:
            has_active_damage = True
        weighted_sum += weight * confidence

    raw_score = round(weighted_sum * score_scale)
    priority_score = max(0, min(100, int(raw_score)))
    overall_priority = classify_overall_priority(
        priority_score=priority_score,
        total_detections=total,
        has_active_damage=has_active_damage,
        low_max=low_max,
        medium_max=medium_max,
    )
    return priority_score, overall_priority


def apply_severity_to_detections(
    raw_detections: Sequence[Dict[str, Any]],
    severity_map: Mapping[str, str] = CLASS_SEVERITY_LABELS,
    weight_map: Mapping[str, int] = CLASS_PRIORITY_WEIGHTS,
) -> Tuple[List[Dict[str, Any]], int, str]:
    """Attach category-based severity & weight to each detection and score the image."""
    enriched: List[Dict[str, Any]] = []
    for det in raw_detections:
        severity, weight = get_class_severity(
            class_code=str(det["class_code"]),
            severity_map=severity_map,
            weight_map=weight_map,
        )
        enriched.append(
            {
                **det,
                "severity": severity,
                "priority_weight": weight,
            }
        )

    score, overall = calculate_priority(enriched)
    return enriched, score, overall
