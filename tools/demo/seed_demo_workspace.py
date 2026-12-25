"""Reproducible live GPU demo workspace seeder for RoadVision v2.

Populates a running local FastAPI backend (`http://127.0.0.1:8000`) with a curated
10-image Bengaluru/Karnataka road corridor survey sourced EXCLUSIVELY from the
non-holdout validation split (`datasets/roadvision_v2/splits/validation/`).

Never reads from `frozen/holdout_test/` and never invokes Roboflow Cloud.

Usage (from project root):
    .\\.venv\\Scripts\\python.exe tools\\demo\\seed_demo_workspace.py --reset
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import sys
import urllib.error
import urllib.request
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import List, Tuple

PROJECT_ROOT = Path(__file__).resolve().parents[2]
VAL_DOMAIN_A = (
    PROJECT_ROOT
    / "datasets"
    / "roadvision_v2"
    / "splits"
    / "validation"
    / "domain_a_forward_facing"
    / "images"
)
VAL_DOMAIN_B = (
    PROJECT_ROOT
    / "datasets"
    / "roadvision_v2"
    / "splits"
    / "validation"
    / "domain_b_closeup"
    / "images"
)


@dataclass(frozen=True)
class SeedEntry:
    image_path: Path
    model_variant: str
    location_name: str
    latitude: float
    longitude: float
    expected_bucket: str


SEED_ENTRIES: List[SeedEntry] = [
    # 2 clean forward-facing Domain A roads (v1_dashcam -> 0 detections, None)
    SeedEntry(
        VAL_DOMAIN_A / "rdd2022_czech_Czech_000007.jpg",
        "v1_dashcam",
        "Indiranagar 100ft Rd",
        12.9784,
        77.6408,
        "Clean",
    ),
    SeedEntry(
        VAL_DOMAIN_A / "rdd2022_czech_Czech_000009.jpg",
        "v1_dashcam",
        "Whitefield Main Rd",
        12.9698,
        77.7000,
        "Clean",
    ),
    # 2 mild/low-severity Domain A roads (v1_dashcam -> D00 cracks, Low)
    SeedEntry(
        VAL_DOMAIN_A / "rdd2022_czech_Czech_000095.jpg",
        "v1_dashcam",
        "MG Road — Trinity Circle",
        12.9732,
        77.6164,
        "Low",
    ),
    SeedEntry(
        VAL_DOMAIN_A / "rdd2022_czech_Czech_000115.jpg",
        "v1_dashcam",
        "Mysuru Rd Corridor",
        12.9507,
        77.5439,
        "Low",
    ),
    # 3 moderate-to-high Domain A roads (v1_dashcam -> D10/D20/D40, Medium/High)
    SeedEntry(
        VAL_DOMAIN_A / "rdd2022_czech_Czech_000081.jpg",
        "v1_dashcam",
        "Tumakuru Hwy Km 12",
        13.0285,
        77.5409,
        "Medium",
    ),
    SeedEntry(
        VAL_DOMAIN_A / "rdd2022_czech_Czech_000645.jpg",
        "v1_dashcam",
        "Hosur Rd Service Ln",
        12.9279,
        77.6271,
        "Medium",
    ),
    SeedEntry(
        VAL_DOMAIN_A / "rdd2022_india_India_000274.jpg",
        "v1_dashcam",
        "Outer Ring Rd — Bellandur",
        12.9255,
        77.6762,
        "High",
    ),
    # 3 close-up Domain B potholes (v2_closeup -> YOLO11s v2 catches large potholes, High)
    SeedEntry(
        VAL_DOMAIN_B / "wfp_Pothole-046.jpg",
        "v2_closeup",
        "NH-44 Airport Flyover",
        13.0358,
        77.5970,
        "High (v2)",
    ),
    SeedEntry(
        VAL_DOMAIN_B / "wfp_Pothole-519.jpg",
        "v2_closeup",
        "Hebbal Ring Rd",
        13.0354,
        77.5891,
        "High (v2)",
    ),
    SeedEntry(
        VAL_DOMAIN_B / "wfp_Pothole-581.jpg",
        "v2_closeup",
        "Electronic City Phase 1",
        12.9212,
        77.6615,
        "High (v2)",
    ),
]


def _encode_multipart(
    fields: List[Tuple[str, str]],
    file_field: str,
    file_path: Path,
) -> Tuple[bytes, str]:
    boundary = f"----RoadVisionSeed{uuid.uuid4().hex}"
    chunks: List[bytes] = []
    for name, value in fields:
        chunks.append(
            (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="{name}"\r\n\r\n'
                f"{value}\r\n"
            ).encode("utf-8")
        )

    mime = mimetypes.guess_type(file_path.name)[0] or "image/jpeg"
    chunks.append(
        (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="{file_field}"; filename="{file_path.name}"\r\n'
            f"Content-Type: {mime}\r\n\r\n"
        ).encode("utf-8")
    )
    chunks.append(file_path.read_bytes())
    chunks.append(f"\r\n--{boundary}--\r\n".encode("utf-8"))
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def _http_json(url: str, method: str = "GET", body: bytes | None = None, content_type: str | None = None) -> dict:
    headers = {}
    if content_type:
        headers["Content-Type"] = content_type
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code} on {method} {url}: {detail}") from exc


def reset_existing(api_url: str) -> int:
    removed = 0
    while True:
        listing = _http_json(f"{api_url}/api/inspections?page=1&page_size=100")
        items = listing.get("items", [])
        if not items:
            break
        for item in items:
            iid = item["id"]
            _http_json(f"{api_url}/api/inspections/{iid}", method="DELETE")
            removed += 1
    return removed


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed RoadVision v2 with 10 real validation GPU inspections.")
    parser.add_argument("--api-url", default="http://127.0.0.1:8000", help="Running FastAPI base URL.")
    parser.add_argument("--reset", action="store_true", help="Delete existing inspections via REST API before seeding.")
    parser.add_argument("--conf", type=float, default=0.25, help="Confidence threshold passed to /api/predict.")
    args = parser.parse_args()

    api_url = args.api_url.rstrip("/")

    # Fail fast if any path points into frozen/holdout_test or is missing.
    for entry in SEED_ENTRIES:
        if "holdout_test" in str(entry.image_path).lower():
            print(f"ABORT: Refusing to read holdout image: {entry.image_path}", file=sys.stderr)
            return 2
        if not entry.image_path.is_file():
            print(f"ERROR: Missing validation image: {entry.image_path}", file=sys.stderr)
            return 1

    health = _http_json(f"{api_url}/api/health")
    if health.get("status") != "ok":
        print(f"ERROR: Backend not healthy: {health}", file=sys.stderr)
        return 1
    models = health.get("models", {})
    if not models.get("v1_dashcam", {}).get("ready") or not models.get("v2_closeup", {}).get("ready"):
        print("ERROR: Both v1_dashcam and v2_closeup must be ready on the backend.", file=sys.stderr)
        return 1

    if args.reset:
        deleted = reset_existing(api_url)
        print(f"Reset complete: deleted {deleted} existing inspection(s) via DELETE API.")

    rows = []
    for idx, entry in enumerate(SEED_ENTRIES, start=1):
        body, ctype = _encode_multipart(
            fields=[
                ("model_variant", entry.model_variant),
                ("location_name", entry.location_name),
                ("latitude", str(entry.latitude)),
                ("longitude", str(entry.longitude)),
            ],
            file_field="file",
            file_path=entry.image_path,
        )
        res = _http_json(
            f"{api_url}/api/predict?conf={args.conf}",
            method="POST",
            body=body,
            content_type=ctype,
        )
        rows.append(
            (
                idx,
                str(res.get("inspection_id", ""))[:8],
                entry.model_variant,
                entry.image_path.name,
                entry.location_name,
                int(res.get("total_detections", 0)),
                int(res.get("priority_score", 0)),
                str(res.get("overall_priority", "None")),
                float(res.get("inference_time_ms") or 0.0),
            )
        )

    print("\nSeeded 10-image live GPU road survey:")
    print(f"{'#':>2}  {'ID':<8}  {'Variant':<10}  {'Location':<26}  {'Dets':>4}  {'Score':>5}  {'Priority':<6}  {'GPU ms':>7}")
    print("-" * 86)
    for num, sid, var, _fn, loc, dets, score, prio, gms in rows:
        print(f"{num:>2}  {sid:<8}  {var:<10}  {loc:<26}  {dets:>4}  {score:>5}  {prio:<6}  {gms:>7.2f}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
