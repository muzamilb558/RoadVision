"""RoadVision 2.0 isolated dataset engineering package (Phase 6D).

Uses Python standard library plus existing Pillow/OpenCV/NumPy packages.
Never trains models, never alters production `.venv/`, and never touches `backend/data/`.
"""

CORE_CLASSES: dict[int, tuple[str, str]] = {
    0: ("D00", "Longitudinal Crack"),
    1: ("D10", "Transverse Crack"),
    2: ("D20", "Alligator Crack"),
    3: ("D40", "Pothole"),
}

CORE_CODE_TO_ID: dict[str, int] = {code: cid for cid, (code, _) in CORE_CLASSES.items()}
