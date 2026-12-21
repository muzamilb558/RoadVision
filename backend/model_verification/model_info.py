"""Metadata registry for RoadVision Phase 1 road-damage detection candidates."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List

PROJECT_ROOT = Path(__file__).resolve().parents[2]
WEIGHTS_DIR = Path(__file__).resolve().parent / "weights"

MODEL_CANDIDATES: Dict[str, dict] = {
    "candidate_a_roboflow_yolo12": {
        "name": "Roboflow YOLOv12 Road Damages Detection",
        "source_url": "https://universe.roboflow.com/yolo-sfvlm/road-damages-detection-9gt0k",
        "inference_endpoint": "https://detect.roboflow.com/road-damages-detection-9gt0k/1",
        "provider": "Roboflow Universe (hosted API)",
        "architecture": "YOLOv12 (version 1)",
        "license_weights": "MIT / CC BY (reported via search; Universe HTML returned HTTP 403)",
        "license_runtime": "Roboflow Inference API / Terms of Service",
        "requires_api_key": True,
        "api_key_env": "ROBOFLOW_API_KEY",
        "local_weights_file": None,
        "classes": {
            "D00": "Longitudinal Crack",
            "D10": "Transverse Crack",
            "D20": "Alligator Crack",
            "D40": "Pothole",
            "D43": "Damaged Crosswalk",
            "D44": "Damaged Paint",
            "D50": "Manhole Cover",
        },
        "notes": (
            "Hosted endpoint responded HTTP 401 Unauthorized without ROBOFLOW_API_KEY. "
            "No API key is present in this environment. Universe web page returned HTTP 403 "
            "to automated HTTP requests, so class/license details were checked via web search."
        ),
    },
    "candidate_b_hf_yolo12s": {
        "name": "Hugging Face YOLOv12s Road Damage (RDD2022)",
        "source_url": "https://huggingface.co/rezzzq/yolo12s-road-damage-rdd2022",
        "repo_id": "rezzzq/yolo12s-road-damage-rdd2022",
        "weights_filename": "yolo12s_RDD2022_best.pt",
        "local_weights_file": str(WEIGHTS_DIR / "yolo12s_RDD2022_best.pt"),
        "provider": "Hugging Face (local .pt weights)",
        "architecture": "YOLOv12-small (A2C2f attention modules)",
        "input_size": 640,
        "license_weights": "MIT (declared in Hugging Face model card YAML)",
        "license_runtime": "AGPL-3.0 (Ultralytics / sunsmarterjie/yolov12 framework)",
        "requires_api_key": False,
        "api_key_env": None,
        "classes": {
            "D00": "Longitudinal Crack",
            "D10": "Transverse Crack",
            "D20": "Alligator Crack",
            "D40": "Pothole",
            "Repair": "Repaired Area",
        },
        "notes": (
            "Public, ungated repository with 18.97 MB PyTorch checkpoint "
            "(yolo12s_RDD2022_best.pt). Repo handler.py pins sunsmarterjie/yolov12, "
            "and we verify native Ultralytics compatibility locally."
        ),
    },
    "candidate_c_hf_yolov8s": {
        "name": "Hugging Face YOLOv8s Road Damage (RDD2022 / DetectionBench)",
        "source_url": "https://huggingface.co/dronefreak/rdd2022-yolov8s",
        "repo_id": "dronefreak/rdd2022-yolov8s",
        "weights_filename": "best.pt",
        "local_weights_file": str(WEIGHTS_DIR / "rdd2022_yolov8s_best.pt"),
        "provider": "Hugging Face (local .pt weights)",
        "architecture": "YOLOv8-small",
        "input_size": 640,
        "license_weights": "AGPL-3.0 (declared in Hugging Face model card YAML)",
        "license_runtime": "AGPL-3.0 (Ultralytics framework)",
        "requires_api_key": False,
        "api_key_env": None,
        "classes": {
            "0": "longitudinal_crack",
            "1": "transverse_crack",
            "2": "alligator_crack",
            "3": "pothole",
        },
        "notes": (
            "Public, ungated fallback/comparison model trained on dronefreak/RDD2022 "
            "with standard Ultralytics YOLOv8 architecture (22.52 MB best.pt)."
        ),
    },
}

DEFAULT_MODEL_KEY = "candidate_b_hf_yolo12s"


@dataclass
class ModelSummary:
    key: str
    name: str
    architecture: str
    source_url: str
    license_weights: str
    license_runtime: str
    requires_api_key: bool
    weights_path: str | None
    weights_exists: bool
    classes: List[str] = field(default_factory=list)


def get_model_info(key: str = DEFAULT_MODEL_KEY) -> dict:
    if key not in MODEL_CANDIDATES:
        raise ValueError(f"Unknown model key '{key}'. Available: {list(MODEL_CANDIDATES)}")
    return MODEL_CANDIDATES[key]


def summarize_models() -> List[ModelSummary]:
    summaries: List[ModelSummary] = []
    for key, info in MODEL_CANDIDATES.items():
        wpath = info.get("local_weights_file")
        summaries.append(
            ModelSummary(
                key=key,
                name=info["name"],
                architecture=info["architecture"],
                source_url=info["source_url"],
                license_weights=info["license_weights"],
                license_runtime=info["license_runtime"],
                requires_api_key=info["requires_api_key"],
                weights_path=wpath,
                weights_exists=bool(wpath and Path(wpath).is_file()),
                classes=list(info["classes"].keys()),
            )
        )
    return summaries


def print_model_report() -> None:
    print("RoadVision — Phase 1 Model Candidates")
    print("=" * 60)
    for s in summarize_models():
        status = "DOWNLOADED" if s.weights_exists else ("API KEY REQUIRED" if s.requires_api_key else "NOT DOWNLOADED")
        print(f"\n[{s.key}] {s.name}")
        print(f"  Architecture   : {s.architecture}")
        print(f"  Source         : {s.source_url}")
        print(f"  Weights license: {s.license_weights}")
        print(f"  Runtime license: {s.license_runtime}")
        print(f"  API key needed : {s.requires_api_key}")
        print(f"  Local weights  : {s.weights_path or 'N/A'} ({status})")
        print(f"  Classes ({len(s.classes)})   : {', '.join(s.classes)}")


if __name__ == "__main__":
    print_model_report()
