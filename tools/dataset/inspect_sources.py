"""Verify official RoadVision 2.0 dataset source metadata and licenses.

Read-only network checks (no dataset downloads). Writes JSON summary under
`datasets/roadvision_v2/attribution/source_inspection.json`.
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUT = PROJECT_ROOT / "datasets" / "roadvision_v2" / "attribution" / "source_inspection.json"


def _fetch_json(url: str) -> tuple[int, dict | list | str]:
    req = urllib.request.Request(url, headers={"User-Agent": "RoadVision-DatasetInspector/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8", errors="replace")[:400]
    except Exception as exc:  # pragma: no cover - network dependent
        return -1, str(exc)


def inspect_all() -> dict:
    report: dict = {
        "inspected_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "sources": {},
    }

    # 1. RDD2022 official Figshare API
    st, data = _fetch_json("https://api.figshare.com/v2/articles/21431547")
    if st == 200 and isinstance(data, dict):
        report["sources"]["rdd2022"] = {
            "status": "accessible",
            "doi": data.get("doi"),
            "version": data.get("version"),
            "title": data.get("title"),
            "api_license_field": data.get("license"),
            "documented_license_note": (
                "Figshare landing page displays CC BY 4.0 (v1 API returns null license object). "
                "Upstream sekilab/RoadDamageDetector README lists CC BY-SA 4.0 for images. "
                "Treat derived public redistributions under CC BY-SA 4.0 caution."
            ),
            "files": [
                {
                    "name": f["name"],
                    "size_bytes": f["size"],
                    "md5": f.get("computed_md5"),
                    "download_url": f.get("download_url"),
                }
                for f in data.get("files", [])
            ],
        }
    else:
        report["sources"]["rdd2022"] = {"status": "error", "http_status": st, "detail": str(data)}

    # 2. Water-Filled & Dry Potholes official Mendeley Public API
    st, data = _fetch_json("https://data.mendeley.com/public-api/datasets/tp95cdvgm8?version=1")
    st_f, files = _fetch_json(
        "https://data.mendeley.com/public-api/datasets/tp95cdvgm8/files?version=1&folder_id=root"
    )
    if st == 200 and isinstance(data, dict):
        report["sources"]["water_filled_potholes"] = {
            "status": "accessible",
            "doi": (data.get("doi") or {}).get("id"),
            "version": data.get("version"),
            "name": data.get("name"),
            "license": (data.get("data_licence") or {}).get("short_name"),
            "license_url": (data.get("data_licence") or {}).get("url"),
            "files": [
                {
                    "filename": f.get("filename"),
                    "size_bytes": (f.get("content_details") or {}).get("size"),
                    "content_type": (f.get("content_details") or {}).get("content_type"),
                    "sha256": (f.get("content_details") or {}).get("sha256_hash"),
                    "download_url": (f.get("content_details") or {}).get("download_url"),
                }
                for f in (files if st_f == 200 and isinstance(files, list) else [])
            ],
        }
    else:
        report["sources"]["water_filled_potholes"] = {"status": "error", "http_status": st}

    # 3. BharatPotHole research repo + Kaggle metadata check
    st_gh, gh = _fetch_json("https://api.github.com/repos/pathmanaban86/bharatpothole-leakage")
    st_kg, kg = _fetch_json(
        "https://www.kaggle.com/api/v1/datasets/view/surbhisaswatimohanty/bharatpothole"
    )
    report["sources"]["bharatpothole"] = {
        "status": "BLOCKED",
        "reason": (
            "License conflict between Kaggle API card (CC BY-SA 4.0) and upstream "
            "smlab-niser/iWatchRoad README (CC BY-NC-SA 4.0), plus Kaggle download requires "
            "authenticated account credentials."
        ),
        "research_repo_license": (
            ((gh.get("license") or {}).get("spdx_id")) if st_gh == 200 and isinstance(gh, dict) else None
        ),
        "kaggle_api_status": st_kg,
        "kaggle_reported_license": (
            kg.get("licenseNameNullable") if st_kg == 200 and isinstance(kg, dict) else None
        ),
        "kaggle_version": (
            kg.get("currentVersionNumberNullable") if st_kg == 200 and isinstance(kg, dict) else None
        ),
        "kaggle_total_bytes": (
            kg.get("totalBytesNullable") if st_kg == 200 and isinstance(kg, dict) else None
        ),
    }

    # 4. Optional Brazil Cracks & Potholes (Mendeley t576ydh9v8 v4)
    st, data = _fetch_json("https://data.mendeley.com/public-api/datasets/t576ydh9v8?version=4")
    if st == 200 and isinstance(data, dict):
        report["sources"]["cracks_and_potholes"] = {
            "status": "accessible_optional_not_downloaded",
            "doi": (data.get("doi") or {}).get("id"),
            "version": data.get("version"),
            "name": data.get("name"),
            "license": (data.get("data_licence") or {}).get("short_name"),
            "note": (
                "Segmentation mask resource (lane, generic cracks, potholes). "
                "Deferred during core 4-class object detection pilot."
            ),
        }
    else:
        report["sources"]["cracks_and_potholes"] = {"status": "error", "http_status": st}

    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Inspect official RoadVision 2.0 dataset sources.")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--dry-run", action="store_true", help="Print JSON without writing file.")
    args = parser.parse_args(argv)

    report = inspect_all()
    payload = json.dumps(report, indent=2)
    if args.dry_run:
        print(payload)
        return 0

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(payload + "\n", encoding="utf-8")
    print(f"Wrote source inspection report to {args.output}")
    for key, info in report["sources"].items():
        print(f"  - {key}: {info.get('status')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
