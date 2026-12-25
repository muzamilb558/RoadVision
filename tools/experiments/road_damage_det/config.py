"""Configuration for the isolated Phase 5A Road Damage DET benchmark."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List

PROJECT_ROOT = Path(__file__).resolve().parents[3]
ENV_FILE_PATH = PROJECT_ROOT / ".env"

LOCAL_PYTHON = PROJECT_ROOT / ".venv" / "Scripts" / "python.exe"
ROBOFLOW_PYTHON = PROJECT_ROOT / ".venv-roboflow" / "Scripts" / "python.exe"

# Existing local baseline (read-only — never modified by experiments)
LOCAL_MODEL_ID = "rezzzq/yolo12s-road-damage-rdd2022"
LOCAL_WEIGHTS_PATH = (
    PROJECT_ROOT / "backend" / "model_verification" / "weights" / "yolo12s_RDD2022_best.pt"
)

# Experimental cloud candidate
ROBOFLOW_API_URL = "https://serverless.roboflow.com"
ROBOFLOW_MODEL_ID = "road-damage-det-us3xf/1"
ROBOFLOW_MODEL_PAGE = "https://universe.roboflow.com/roof-test-19wtm/road-damage-det-us3xf"
ROBOFLOW_API_KEY_ENV = "ROBOFLOW_API_KEY"

# Matching baseline inference parameters (kept configurable)
DEFAULT_CONFIDENCE = 0.25
DEFAULT_IOU = 0.45
DEFAULT_IMGSZ = 640
MAX_CLOUD_REQUESTS_DEFAULT = 5

# Isolated experiment outputs
ORIGINALS_DIR = PROJECT_ROOT / "outputs" / "model_tests" / "original"
EXPERIMENT_OUTPUT_DIR = PROJECT_ROOT / "outputs" / "model_experiments" / "road_damage_det"
RAW_DIR = EXPERIMENT_OUTPUT_DIR / "raw"
ANNOTATED_DIR = EXPERIMENT_OUTPUT_DIR / "annotated"
COMPARISONS_DIR = EXPERIMENT_OUTPUT_DIR / "comparisons"


@dataclass(frozen=True)
class EvaluationSlot:
    """One of the 5 representative photographs requested for Phase 5A."""

    slot_id: str
    description: str
    filename: str
    notes: str


# Exact existing unannotated original images in outputs/model_tests/original/.
# NOTE: `istockphoto-929942316-612x612.*` (two large water-filled potholes) currently exists
# only as an ANNOTATED output in `outputs/inference/`; we NEVER substitute an annotated image.
EVALUATION_SLOTS: List[EvaluationSlot] = [
    EvaluationSlot(
        slot_id="water_filled_potholes",
        description="Original large water-filled potholes photograph (difficult baseline case)",
        filename="istockphoto-929942316-612x612.jpg",
        notes=(
            "Place the unannotated original image into outputs/model_tests/original/ "
            "(accepts .jpg, .jpeg, or .png matching stem 'istockphoto-929942316-612x612')."
        ),
    ),
    EvaluationSlot(
        slot_id="indian_road",
        description="Indian road photograph (RDD2022 train split sample)",
        filename="rdd2022_india_001884.jpg",
        notes=(
            "From dronefreak/RDD2022 data/images/train/shard_002 (NOT a held-out test image; "
            "YOLOv12s may have seen it during training)."
        ),
    ),
    EvaluationSlot(
        slot_id="japanese_road",
        description="RDD2022 Japanese road photograph (test split)",
        filename="rdd2022_japan_006265.jpg",
        notes="Clear dashcam alligator cracking (D20) plus subtle transverse crack (D10).",
    ),
    EvaluationSlot(
        slot_id="clean_road",
        description="Clean road photograph without visible damage (negative control)",
        filename="rdd2022_czech_000013.jpg",
        notes="Evaluates false-positive rate on undamaged road surface.",
    ),
    EvaluationSlot(
        slot_id="multi_damage",
        description="Road photograph containing multiple damage categories",
        filename="rdd2022_japan_006266.jpg",
        notes="Longitudinal crack (D00) and transverse crack (D10) in forward dashcam view.",
    ),
]

# Supplementary unannotated original images in outputs/model_tests/original/ (optional extra run)
BONUS_MACRO_POTHOLE_IMAGES: List[str] = [
    "pothole_kyiv_cc0.jpg",
    "pothole_potomac_ccbysa.jpg",
    "pothole_montreal_pd.jpg",
    "rdd2022_czech_000010.jpg",
]

# Equivalent canonical class names (preserve raw labels separately!).
# Non-equivalent categories (Edge cracking, Rutting, Patching) stay distinct.
CLASS_EQUIVALENCE_MAP: Dict[str, str] = {
    # Local YOLOv12s RDD2022 labels
    "d00": "Longitudinal Crack",
    "d10": "Transverse Crack",
    "d20": "Alligator Crack",
    "d40": "Pothole",
    "repair": "Repair (RDD2022)",
    # Cloud Road Damage DET publisher-reported labels (verified dynamically against raw output)
    "pothole": "Pothole",
    "potholes": "Pothole",
    "alligator cracking": "Alligator Crack",
    "alligator_cracking": "Alligator Crack",
    "alligator crack": "Alligator Crack",
    "longitudinal cracking": "Longitudinal Crack",
    "longitudinal_cracking": "Longitudinal Crack",
    "longitudinal crack": "Longitudinal Crack",
    "transverse cracking": "Transverse Crack",
    "transverse_cracking": "Transverse Crack",
    "transverse crack": "Transverse Crack",
    "edge cracking": "Edge Cracking (Cloud-only)",
    "edge_cracking": "Edge Cracking (Cloud-only)",
    "patching": "Patching (Related to Repair; non-identical taxonomy)",
    "rutting": "Rutting (Cloud-only)",
}


def resolve_slot_image(slot: EvaluationSlot, originals_dir: Path = ORIGINALS_DIR) -> Path | None:
    """Resolve an unannotated original image for a slot (supports .jpg/.jpeg/.png for same stem)."""
    exact = originals_dir / slot.filename
    if exact.is_file():
        return exact
    stem = Path(slot.filename).stem
    for ext in (".jpg", ".jpeg", ".png", ".webp"):
        candidate = originals_dir / f"{stem}{ext}"
        if candidate.is_file():
            return candidate
    return None
