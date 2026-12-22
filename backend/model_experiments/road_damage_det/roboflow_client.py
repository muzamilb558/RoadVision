"""Secure Roboflow Serverless Cloud API client using official `inference-sdk`.

Designed to run inside the isolated `.venv-roboflow` environment so the main
`.venv` (PyTorch/CUDA/Ultralytics/NumPy/OpenCV) is never altered or downgraded.

SECURITY:
- Reads `ROBOFLOW_API_KEY` from process environment or root `.env`.
- Sends credentials via HTTP header (`api_key_transport="header"`), never in URLs.
- Never prints, logs, or writes the API key into exceptions or raw JSON outputs.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path
from typing import Any, Dict, List

# Allow running both as a module and as a standalone script inside .venv-roboflow.
if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

from backend.model_experiments.road_damage_det.config import (
    DEFAULT_CONFIDENCE,
    DEFAULT_IOU,
    ENV_FILE_PATH,
    MAX_CLOUD_REQUESTS_DEFAULT,
    ROBOFLOW_API_KEY_ENV,
    ROBOFLOW_API_URL,
    ROBOFLOW_MODEL_ID,
)


def _load_dotenv_if_present(env_path: Path = ENV_FILE_PATH) -> None:
    if not env_path.is_file():
        return
    try:
        from dotenv import load_dotenv

        load_dotenv(dotenv_path=env_path, override=False)
    except ImportError:
        for line in env_path.read_text(encoding="utf-8").splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or "=" not in stripped:
                continue
            key, value = stripped.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value


def get_api_key() -> str | None:
    _load_dotenv_if_present()
    key = os.getenv(ROBOFLOW_API_KEY_ENV, "").strip()
    return key if key else None


def _redact_secrets(obj: Any, secret: str) -> Any:
    """Recursively scrub the API key string if it ever appeared in a response payload."""
    if not secret:
        return obj
    if isinstance(obj, str):
        return obj.replace(secret, "[REDACTED]")
    if isinstance(obj, list):
        return [_redact_secrets(item, secret) for item in obj]
    if isinstance(obj, dict):
        return {k: _redact_secrets(v, secret) for k, v in obj.items()}
    return obj


def _sanitize_error(exc: Exception, secret: str) -> str:
    msg = f"{type(exc).__name__}: {exc}"
    return msg.replace(secret, "[REDACTED]") if secret else msg


def run_cloud_batch(
    image_paths: List[Path],
    output_json: Path,
    model_id: str = ROBOFLOW_MODEL_ID,
    api_url: str = ROBOFLOW_API_URL,
    confidence: float = DEFAULT_CONFIDENCE,
    iou: float = DEFAULT_IOU,
    max_requests: int = MAX_CLOUD_REQUESTS_DEFAULT,
) -> Dict[str, Any]:
    """Run real Roboflow Serverless Cloud inference and write redacted JSON results."""
    api_key = get_api_key()
    if not api_key:
        raise RuntimeError(
            "ROBOFLOW_API_KEY is not configured. Copy .env.example to .env at the project root "
            "and set ROBOFLOW_API_KEY=<your_private_key> (do not share it in chat or commit .env)."
        )

    if len(image_paths) > max_requests:
        raise ValueError(
            f"Refusing to send {len(image_paths)} cloud requests (limit max_requests={max_requests}). "
            "Reduce image count or explicitly raise --max-requests."
        )

    from inference_sdk import InferenceConfiguration, InferenceHTTPClient

    client = InferenceHTTPClient(api_url=api_url, api_key=api_key)
    # Keep API key strictly in HTTP headers, never in query strings or URL logs.
    client.configure(
        InferenceConfiguration(
            api_key_transport="header",
            confidence_threshold=confidence,
            iou_threshold=iou,
        )
    )

    records: List[Dict[str, Any]] = []
    for img_path in image_paths:
        if not img_path.is_file():
            records.append(
                {
                    "image": img_path.name,
                    "image_path": str(img_path),
                    "status": "missing_image",
                    "error": "Original unannotated image file was not found.",
                }
            )
            continue

        t0 = time.perf_counter()
        try:
            raw = client.infer(str(img_path), model_id=model_id)
            rtt_ms = (time.perf_counter() - t0) * 1000.0
            safe_raw = _redact_secrets(raw, api_key)
            records.append(
                {
                    "image": img_path.name,
                    "image_path": str(img_path),
                    "status": "success",
                    "api_url": api_url,
                    "model_id": model_id,
                    "confidence_threshold": confidence,
                    "iou_threshold": iou,
                    "wall_time_ms": round(rtt_ms, 2),
                    "raw_response": safe_raw,
                }
            )
        except Exception as exc:
            rtt_ms = (time.perf_counter() - t0) * 1000.0
            records.append(
                {
                    "image": img_path.name,
                    "image_path": str(img_path),
                    "status": "error",
                    "wall_time_ms": round(rtt_ms, 2),
                    "error": _sanitize_error(exc, api_key),
                }
            )

    payload = {
        "api_url": api_url,
        "model_id": model_id,
        "confidence_threshold": confidence,
        "iou_threshold": iou,
        "requests_attempted": len([r for r in records if r["status"] != "missing_image"]),
        "results": records,
    }
    output_json.parent.mkdir(parents=True, exist_ok=True)
    output_json.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload


def _validated_confidence(raw: str) -> float:
    val = float(raw)
    if not (0.0 < val <= 1.0):
        raise argparse.ArgumentTypeError(
            f"confidence threshold must be in (0, 1], got {val}."
        )
    return val


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Roboflow Serverless Cloud inference batch.")
    parser.add_argument("--images", nargs="+", required=True, help="Image paths to infer.")
    parser.add_argument("--output-json", required=True, help="Output JSON file path.")
    parser.add_argument("--model-id", default=ROBOFLOW_MODEL_ID)
    parser.add_argument("--api-url", default=ROBOFLOW_API_URL)
    parser.add_argument(
        "--confidence-threshold",
        "--conf",
        dest="confidence_threshold",
        type=_validated_confidence,
        default=DEFAULT_CONFIDENCE,
        help="Actual SDK confidence_threshold in (0, 1] (default: 0.25).",
    )
    parser.add_argument("--iou", type=float, default=DEFAULT_IOU)
    parser.add_argument("--max-requests", type=int, default=MAX_CLOUD_REQUESTS_DEFAULT)
    args = parser.parse_args()

    try:
        payload = run_cloud_batch(
            image_paths=[Path(p).resolve() for p in args.images],
            output_json=Path(args.output_json).resolve(),
            model_id=args.model_id,
            api_url=args.api_url,
            confidence=args.confidence_threshold,
            iou=args.iou,
            max_requests=args.max_requests,
        )
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    ok = sum(1 for r in payload["results"] if r["status"] == "success")
    print(f"Cloud batch complete: {ok}/{len(payload['results'])} succeeded -> {args.output_json}")
    return 0 if ok == len(payload["results"]) else 2


if __name__ == "__main__":
    raise SystemExit(main())
