"""Strict four-class taxonomy normalization for RoadVision 2.0 (Phase 6D).

Core schema:
    0 = D00 = Longitudinal Crack
    1 = D10 = Transverse Crack
    2 = D20 = Alligator Crack
    3 = D40 = Pothole

Prohibited automatic mappings (explicitly rejected / left unmapped):
- generic `crack` / `cracks` -> NEVER mapped to D00, D10, or D20
- `patching` -> NEVER mapped to Repair without verified equivalence
- `edge cracking` -> NEVER mapped to D00
- `rutting` -> NEVER mapped to D40
"""

from __future__ import annotations

from dataclasses import dataclass

from . import CORE_CLASSES, CORE_CODE_TO_ID

# Exact verified mappings keyed by (source_dataset, normalized_lowercase_label).
APPROVED_LABEL_MAPS: dict[tuple[str, str], str] = {
    # RDD2022 native labels
    ("rdd2022", "d00"): "D00",
    ("rdd2022", "d10"): "D10",
    ("rdd2022", "d20"): "D20",
    ("rdd2022", "d40"): "D40",
    # Water-Filled and Dry Potholes (Mendeley tp95cdvgm8.1)
    ("water_filled_potholes", "pothole"): "D40",
    ("water_filled_potholes", "potholes"): "D40",
    ("water_filled_potholes", "water-filled pothole"): "D40",
    ("water_filled_potholes", "water_filled_pothole"): "D40",
    ("water_filled_potholes", "water filled pothole"): "D40",
    ("water_filled_potholes", "dry pothole"): "D40",
    ("water_filled_potholes", "dry_pothole"): "D40",
    ("water_filled_potholes", "0"): "D40",
    # BharatPotHole (only if license verified & pothole class verified in future)
    ("bharatpothole", "pothole"): "D40",
    ("bharatpothole", "0"): "D40",
}

# Labels explicitly preserved as auxiliary / non-core (NOT errors, NOT coerced into core 4).
NON_CORE_PRESERVED_LABELS: dict[tuple[str, str], str] = {
    ("rdd2022", "repair"): "Repair",
    ("rdd2022", "d01"): "D01_construction_joint_longitudinal",
    ("rdd2022", "d11"): "D11_construction_joint_transverse",
    ("rdd2022", "d43"): "D43_crosswalk_blur",
    ("rdd2022", "d44"): "D44_white_line_blur",
    ("rdd2022", "d50"): "D50_utility_hole",
    ("cracks_and_potholes", "crack"): "unspecified_crack_mask_only",
    ("cracks_and_potholes", "pothole"): "pothole_mask_only",
    ("cracks_and_potholes", "lane"): "road_lane_mask_only",
}

PROHIBITED_AUTO_MAP_TERMS = {
    "crack",
    "cracks",
    "edge cracking",
    "edge_cracking",
    "patching",
    "rutting",
}


@dataclass(frozen=True)
class MappingResult:
    original_label: str
    mapped_code: str | None
    mapped_class_id: int | None
    status: str  # "mapped_core4" | "preserved_non_core" | "unmapped_rejected"
    note: str


def map_label(source_dataset: str, raw_label: str) -> MappingResult:
    """Map an original dataset class label into RoadVision 2.0 core-4 taxonomy safely."""
    clean = str(raw_label).strip()
    key = (source_dataset.strip().lower(), clean.lower())

    if key in APPROVED_LABEL_MAPS:
        code = APPROVED_LABEL_MAPS[key]
        return MappingResult(
            original_label=clean,
            mapped_code=code,
            mapped_class_id=CORE_CODE_TO_ID[code],
            status="mapped_core4",
            note=f"Approved mapping to {code} ({CORE_CLASSES[CORE_CODE_TO_ID[code]][1]}).",
        )

    if key in NON_CORE_PRESERVED_LABELS:
        preserved = NON_CORE_PRESERVED_LABELS[key]
        return MappingResult(
            original_label=clean,
            mapped_code=None,
            mapped_class_id=None,
            status="preserved_non_core",
            note=f"Preserved as non-core label '{preserved}'; excluded from core-4 YOLO training.",
        )

    if clean.lower() in PROHIBITED_AUTO_MAP_TERMS:
        return MappingResult(
            original_label=clean,
            mapped_code=None,
            mapped_class_id=None,
            status="unmapped_rejected",
            note="Explicitly prohibited from automatic mapping to core-4 classes.",
        )

    return MappingResult(
        original_label=clean,
        mapped_code=None,
        mapped_class_id=None,
        status="unmapped_rejected",
        note=f"Unknown label '{clean}' for source '{source_dataset}'; not silently coerced.",
    )


def voc_bbox_to_yolo(
    xmin: float,
    ymin: float,
    xmax: float,
    ymax: float,
    img_width: int,
    img_height: int,
) -> tuple[float, float, float, float]:
    """Convert pixel `[xmin, ymin, xmax, ymax]` to normalized YOLO `(xc, yc, w, h)`."""
    bw = xmax - xmin
    bh = ymax - ymin
    xc = xmin + bw / 2.0
    yc = ymin + bh / 2.0
    return (
        xc / img_width,
        yc / img_height,
        bw / img_width,
        bh / img_height,
    )
