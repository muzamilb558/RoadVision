"""Unit tests for the `v2_area_smooth` prototype severity and priority engine."""

from __future__ import annotations

import math

import pytest

from app.severity import (
    apply_severity_to_detections,
    apply_severity_v2,
    calculate_priority,
    calculate_priority_details,
    classify_overall_priority,
    compute_area_ratio,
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


def test_compute_area_ratio_and_fallback() -> None:
    assert compute_area_ratio([0, 0, 100, 100], 1000, 1000) == pytest.approx(0.01)
    assert compute_area_ratio([0, 0, 500, 400], 1000, 1000) == pytest.approx(0.20)
    # Missing dimensions safely fall back to 0.0.
    assert compute_area_ratio([0, 0, 100, 100], 0, 1000) == 0.0
    assert compute_area_ratio(None, 1000, 1000) == 0.0


def test_area_weighted_scoring_and_size_cap() -> None:
    small_pothole = [{"class_code": "D40", "confidence": 0.80, "bbox_xyxy": [10, 10, 60, 60]}]
    large_pothole = [{"class_code": "D40", "confidence": 0.80, "bbox_xyxy": [0, 0, 500, 400]}]
    huge_pothole = [{"class_code": "D40", "confidence": 0.80, "bbox_xyxy": [0, 0, 1000, 1000]}]

    s_det, s_score, _, s_raw, ver = apply_severity_v2(small_pothole, 1000, 1000)
    l_det, l_score, _, l_raw, _ = apply_severity_v2(large_pothole, 1000, 1000)
    h_det, h_score, _, h_raw, _ = apply_severity_v2(huge_pothole, 1000, 1000)

    assert ver == "v2_area_smooth"
    assert s_det[0]["area_ratio"] == pytest.approx(0.0025)
    assert l_det[0]["area_ratio"] == pytest.approx(0.2)
    assert h_det[0]["area_ratio"] == pytest.approx(1.0)
    # Larger damage strictly scores higher than small damage of identical class & confidence.
    assert l_raw > s_raw
    assert l_score > s_score
    # size_factor caps at 1.5 -> max single D40 (conf=0.80) raw = 4 * (0.7 + 0.24) * 1.5 = 5.64.
    assert h_raw == pytest.approx(4 * (0.7 + 0.3 * 0.80) * 1.5, rel=1e-4)
    assert h_score == round(100 * (1 - math.exp(-0.22 * h_raw)))


def test_confidence_is_decoupled_from_category_severity() -> None:
    # A very high-confidence longitudinal crack (D00) stays "Low" category severity.
    low_crack = [{"class_code": "D00", "confidence": 0.98, "bbox_xyxy": [0, 0, 100, 100]}]
    enriched_low, score_low, overall_low, raw_low, _ = apply_severity_v2(low_crack, 1000, 1000)
    expected_low_raw = 1 * (0.7 + 0.3 * 0.98) * min(1.5, 1.0 + math.sqrt(0.01) * 1.2)
    assert enriched_low[0]["severity"] == "Low"
    assert enriched_low[0]["priority_weight"] == 1
    assert raw_low == pytest.approx(expected_low_raw, abs=1e-4)
    assert score_low == round(100 * (1 - math.exp(-0.22 * expected_low_raw)))
    assert overall_low == "Low"

    # A moderate-confidence pothole (D40) stays "High" category severity and outranks D00@0.98.
    pothole = [{"class_code": "D40", "confidence": 0.40, "bbox_xyxy": [0, 0, 100, 100]}]
    enriched_pothole, score_pothole, overall_pothole, raw_pothole, _ = apply_severity_v2(
        pothole, 1000, 1000
    )
    assert enriched_pothole[0]["severity"] == "High"
    assert enriched_pothole[0]["priority_weight"] == 4
    assert raw_pothole > raw_low
    assert score_pothole > score_low
    assert overall_pothole == "Medium"


def test_smooth_saturation_distinguishes_severity_without_hard_cap_at_three_boxes() -> None:
    mild = [{"class_code": "D00", "confidence": 0.65, "bbox_xyxy": [0, 0, 80, 80]}]
    three_severe = [
        {"class_code": "D40", "confidence": 0.95, "bbox_xyxy": [0, 0, 300, 200]},
        {"class_code": "D40", "confidence": 0.85, "bbox_xyxy": [200, 200, 500, 400]},
        {"class_code": "D20", "confidence": 0.90, "bbox_xyxy": [500, 400, 800, 600]},
    ]
    four_severe = three_severe + [
        {"class_code": "D40", "confidence": 0.90, "bbox_xyxy": [0, 500, 400, 800]},
    ]

    _, mild_score, mild_tier, mild_raw, _ = apply_severity_v2(mild, 1000, 1000)
    _, s3, tier3, raw3, _ = apply_severity_v2(three_severe, 1000, 1000)
    _, s4, tier4, raw4, _ = apply_severity_v2(four_severe, 1000, 1000)

    # Smooth saturation stays below 100 for 3 typical boxes and still ranks 4 > 3 > mild.
    assert 66 <= s3 < 100
    assert s3 <= s4 <= 100
    assert raw4 > raw3 > mild_raw
    assert s3 > mild_score
    assert mild_tier == "Low"
    assert tier3 == "High"
    assert tier4 == "High"


def test_no_detections_and_repair_only() -> None:
    enriched, score, overall, raw, ver = apply_severity_v2([], 640, 640)
    assert enriched == []
    assert score == 0
    assert raw == 0.0
    assert overall == "None"
    assert ver == "v2_area_smooth"

    repairs = [{"class_code": "Repair", "confidence": 0.92, "bbox_xyxy": [0, 0, 300, 300]}]
    enriched_r, score_r, overall_r, raw_r, _ = apply_severity_v2(repairs, 640, 640)
    assert enriched_r[0]["severity"] == "Informational"
    assert enriched_r[0]["priority_weight"] == 0
    assert score_r == 0
    assert raw_r == 0.0
    assert overall_r == "Informational"


def test_nc4_model_without_repair_class_scores_cleanly() -> None:
    nc4_dets = [
        {"class_code": "D00", "confidence": 0.70, "bbox_xyxy": [10, 10, 110, 60]},
        {"class_code": "D10", "confidence": 0.75, "bbox_xyxy": [10, 100, 210, 140]},
        {"class_code": "D20", "confidence": 0.80, "bbox_xyxy": [200, 200, 450, 350]},
        {"class_code": "D40", "confidence": 0.85, "bbox_xyxy": [300, 350, 520, 490]},
    ]
    enriched, score, overall, raw, ver = apply_severity_v2(nc4_dets, 640, 640)
    assert ver == "v2_area_smooth"
    assert len(enriched) == 4
    assert all(d["severity"] in ("Low", "Medium", "High") for d in enriched)
    assert all(0.0 < d["area_ratio"] <= 1.0 for d in enriched)
    assert 66 <= score <= 100
    assert overall == "High"
    assert raw > 0.0


def test_backward_compatible_wrappers_match_v2() -> None:
    dets = [
        {"class_code": "D00", "confidence": 0.8192, "bbox_xyxy": [0, 0, 100, 100]},
        {"class_code": "D10", "confidence": 0.7982, "bbox_xyxy": [100, 100, 250, 200]},
    ]
    enriched, score, overall = apply_severity_to_detections(dets, image_width=640, image_height=640)
    score_w, overall_w = calculate_priority(enriched, image_width=640, image_height=640)
    score_d, overall_d, raw_d = calculate_priority_details(
        enriched, image_width=640, image_height=640
    )
    assert score == score_w == score_d
    assert overall == overall_w == overall_d
    assert raw_d > 0.0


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
    score_high, overall_high = calculate_priority([{"priority_weight": 4, "confidence": 1.5}])
    score_one, _ = calculate_priority([{"priority_weight": 4, "confidence": 1.0}])
    assert score_high == score_one
    assert overall_high == "Medium"

    score_neg, overall_neg = calculate_priority([{"priority_weight": 1, "confidence": -0.2}])
    score_zero, _ = calculate_priority([{"priority_weight": 1, "confidence": 0.0}])
    assert score_neg == score_zero
    assert overall_neg == "Low"
