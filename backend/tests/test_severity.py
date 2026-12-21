"""Unit tests for the rule-based prototype severity and priority engine."""

from __future__ import annotations

import pytest

from app.severity import (
    apply_severity_to_detections,
    calculate_priority,
    classify_overall_priority,
    get_class_severity,
)


@pytest.mark.parametrize(
    ("class_code", "expected_severity", "expected_weight"),
    [
        ("D00", "Low", 1),
        ("D10", "Medium", 2),
        ("D20", "High", 3),
        ("D40", "High", 4),
        ("Repair", "Informational", 0),
        ("UNKNOWN_CLASS", "Unknown", 0),
    ],
)
def test_get_class_severity_mapping(
    class_code: str, expected_severity: str, expected_weight: int
) -> None:
    severity, weight = get_class_severity(class_code)
    assert severity == expected_severity
    assert weight == expected_weight


def test_confidence_is_distinct_from_category_severity() -> None:
    # A very high-confidence longitudinal crack (D00) must still be "Low" severity.
    low_crack = [{"class_code": "D00", "confidence": 0.98}]
    enriched_low, score_low, overall_low = apply_severity_to_detections(low_crack)
    assert enriched_low[0]["severity"] == "Low"
    assert enriched_low[0]["priority_weight"] == 1
    assert score_low == round(1 * 0.98 * 25)  # 24
    assert overall_low == "Low"

    # A moderate-confidence pothole (D40) must still carry "High" category severity.
    pothole = [{"class_code": "D40", "confidence": 0.40}]
    enriched_pothole, score_pothole, overall_pothole = apply_severity_to_detections(pothole)
    assert enriched_pothole[0]["severity"] == "High"
    assert enriched_pothole[0]["priority_weight"] == 4
    assert score_pothole == round(4 * 0.40 * 25)  # 40
    assert overall_pothole == "Medium"


def test_no_detections_handled_separately() -> None:
    enriched, score, overall = apply_severity_to_detections([])
    assert enriched == []
    assert score == 0
    assert overall == "None"


def test_repair_only_is_informational() -> None:
    repairs = [{"class_code": "Repair", "confidence": 0.92}]
    enriched, score, overall = apply_severity_to_detections(repairs)
    assert enriched[0]["severity"] == "Informational"
    assert enriched[0]["priority_weight"] == 0
    assert score == 0
    assert overall == "Informational"


def test_score_formula_and_cap_at_100() -> None:
    # Single pothole matching the illustrative prompt example: 4 * 0.91 * 25 = 91.0 -> 91
    _, score_single, overall_single = apply_severity_to_detections(
        [{"class_code": "D40", "confidence": 0.91}]
    )
    assert score_single == 91
    assert overall_single == "High"

    # Multiple severe detections must cap at 100.
    many_severe = [
        {"class_code": "D40", "confidence": 0.95},
        {"class_code": "D40", "confidence": 0.85},
        {"class_code": "D20", "confidence": 0.90},
    ]
    _, score_capped, overall_capped = apply_severity_to_detections(many_severe)
    assert score_capped == 100
    assert overall_capped == "High"


def test_multiple_mixed_detections_sum_correctly() -> None:
    # Using real Phase 1-style numbers: D00 (0.8192) + D10 (0.7982)
    # weighted sum = 1*0.8192 + 2*0.7982 = 2.4156; * 25 = 60.39 -> round = 60 (Medium)
    detections = [
        {"class_code": "D00", "confidence": 0.8192},
        {"class_code": "D10", "confidence": 0.7982},
    ]
    _, score, overall = apply_severity_to_detections(detections)
    assert score == 60
    assert overall == "Medium"


@pytest.mark.parametrize(
    ("score", "expected_tier"),
    [
        (0, "Low"),
        (30, "Low"),
        (31, "Medium"),
        (65, "Medium"),
        (66, "High"),
        (100, "High"),
    ],
)
def test_priority_threshold_boundaries(score: int, expected_tier: str) -> None:
    assert classify_overall_priority(score, total_detections=1, has_active_damage=True) == expected_tier


def test_calculate_priority_clamps_out_of_range_confidence() -> None:
    score, overall = calculate_priority([{"priority_weight": 4, "confidence": 1.5}])
    assert score == 100
    assert overall == "High"

    score_neg, overall_neg = calculate_priority([{"priority_weight": 1, "confidence": -0.2}])
    assert score_neg == 0
    assert overall_neg == "Low"
