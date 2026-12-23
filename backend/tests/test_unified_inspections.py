"""Automated tests for Phase 6B Unified Inspection History, Persistence, Overview & Exports.

All tests run against isolated temporary SQLite databases and mocked cloud responses.
Zero live Roboflow requests are executed.
"""

from __future__ import annotations

import csv
import io
import sqlite3
from pathlib import Path
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.cloud_config import CloudSettings
from app.cloud_providers import RoboflowServerlessProvider, get_cloud_provider
from app.database import DatabaseManager, StorageConfig
from app.inspection_service import InspectionService, get_inspection_service
from app.main import app
from app.preprocessing import DecodedImage, validate_and_decode_image

FAKE_SECRET_KEY = "rf_test_DO_NOT_LEAK_unified_12345"


def _make_jpeg_bytes(width: int = 320, height: int = 240, color: tuple[int, int, int] = (80, 90, 100)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color).save(buf, format="JPEG", quality=90)
    return buf.getvalue()


def _make_decoded(filename: str, img_bytes: bytes) -> DecodedImage:
    return validate_and_decode_image(img_bytes, filename, "image/jpeg")


def _seed_local_and_cloud(service: InspectionService) -> tuple[str, str]:
    local_bytes = _make_jpeg_bytes(600, 600)
    local_decoded = _make_decoded("rdd2022_japan_006265.jpg", local_bytes)
    local_pred = {
        "image_width": 600,
        "image_height": 600,
        "total_detections": 2,
        "priority_score": 80,
        "overall_priority": "High",
        "detections": [
            {
                "class_index": 2,
                "class_code": "D20",
                "class_name": "Alligator Crack",
                "confidence": 0.8969,
                "bbox_xyxy": [260, 427, 474, 594],
                "severity": "High",
                "priority_weight": 3,
            },
            {
                "class_index": 1,
                "class_code": "D10",
                "class_name": "Transverse Crack",
                "confidence": 0.262,
                "bbox_xyxy": [103, 427, 253, 452],
                "severity": "Medium",
                "priority_weight": 2,
            },
        ],
    }
    local_saved = service.save_local_inspection(
        decoded_image=local_decoded,
        original_bytes=local_bytes,
        annotated_bytes=local_bytes,
        prediction=local_pred,
        conf=0.25,
        iou=0.45,
        inference_time_ms=31.4,
    )

    cloud_bytes = _make_jpeg_bytes(960, 540, (110, 100, 95))
    cloud_decoded = _make_decoded("pothole_kyiv_cc0.jpg", cloud_bytes)
    cloud_res = {
        "provider": "roboflow_serverless",
        "model_id": "road-damage-det-us3xf/1",
        "model_name": "Road Damage DET",
        "model_architecture": "YOLOv8n (Roboflow 3.0 Object Detection Fast)",
        "image_width": 960,
        "image_height": 540,
        "confidence_threshold": 0.25,
        "iou_threshold": 0.45,
        "total_detections": 3,
        "inference_time_ms": 63.36,
        "wall_time_ms": 2759.75,
        "warning": "Experimental close-up model.",
        "detections": [
            {"class_id": 4, "class_name": "pothole", "confidence": 0.828, "bbox_xyxy": [102, 105, 698, 377]},
            {"class_id": 3, "class_name": "patching", "confidence": 0.584, "bbox_xyxy": [34, 342, 910, 539]},
            {"class_id": 1, "class_name": "edge cracking", "confidence": 0.491, "bbox_xyxy": [10, 20, 80, 90]},
        ],
    }
    cloud_saved = service.save_cloud_inspection(
        decoded_image=cloud_decoded,
        original_bytes=cloud_bytes,
        annotated_bytes=cloud_bytes,
        cloud_result=cloud_res,
        cloud_consent_timestamp="2026-12-23T14:00:00Z",
    )
    return local_saved["id"], cloud_saved["id"]


def test_database_initialization_and_schema_version(tmp_path: Path) -> None:
    cfg = StorageConfig(db_path=tmp_path / "init.db", inspections_dir=tmp_path / "media")
    db = DatabaseManager(cfg)
    db.initialize()
    assert db.get_schema_version() == 1
    assert cfg.db_path.is_file()
    assert cfg.inspections_dir.is_dir()

    # Re-initializing must be idempotent.
    db.initialize()
    assert db.get_schema_version() == 1


def test_foreign_key_enforcement_rejects_orphan_detection(tmp_path: Path) -> None:
    cfg = StorageConfig(db_path=tmp_path / "fk.db", inspections_dir=tmp_path / "media")
    db = DatabaseManager(cfg)
    db.initialize()

    conn = db.connect()
    try:
        with pytest.raises(sqlite3.IntegrityError):
            with conn:
                conn.execute(
                    """
                    INSERT INTO detections (
                        id, inspection_id, original_class_id, original_class_name,
                        display_class_name, normalized_class_name, confidence,
                        bbox_x1, bbox_y1, bbox_x2, bbox_y2, severity_level, priority_weight
                    ) VALUES ('d1', 'nonexistent-parent', 3, 'pothole', 'pothole', NULL, 0.8, 1, 2, 3, 4, NULL, NULL)
                    """
                )
    finally:
        conn.close()


def test_persistence_across_reconnection_and_service_restart(tmp_path: Path) -> None:
    cfg = StorageConfig(db_path=tmp_path / "persist.db", inspections_dir=tmp_path / "media")
    service_1 = InspectionService(cfg)
    local_id, cloud_id = _seed_local_and_cloud(service_1)

    # Simulate backend restart with a brand-new InspectionService instance.
    service_2 = InspectionService(cfg)
    local_loaded = service_2.repo.get_inspection(local_id)
    cloud_loaded = service_2.repo.get_inspection(cloud_id)

    assert local_loaded is not None
    assert local_loaded["severity_status"] == "assessed_prototype"
    assert local_loaded["priority_score"] == 80
    assert local_loaded["priority_label"] == "High"
    assert len(local_loaded["detections"]) == 2

    assert cloud_loaded is not None
    assert cloud_loaded["severity_status"] == "not_assessed_experimental"
    assert cloud_loaded["priority_score"] is None
    assert cloud_loaded["priority_label"] is None
    assert cloud_loaded["cloud_consent_timestamp"] == "2026-12-23T14:00:00Z"
    assert [d["original_class_name"] for d in cloud_loaded["detections"]] == [
        "pothole",
        "patching",
        "edge cracking",
    ]
    assert all(d["normalized_class_name"] is None for d in cloud_loaded["detections"])
    assert all(d["severity_level"] is None for d in cloud_loaded["detections"])
    assert all(d["priority_weight"] is None for d in cloud_loaded["detections"])


def test_orphan_media_cleanup_on_db_failure(tmp_path: Path) -> None:
    cfg = StorageConfig(db_path=tmp_path / "cleanup.db", inspections_dir=tmp_path / "media")
    service = InspectionService(cfg)
    img_bytes = _make_jpeg_bytes()
    decoded = _make_decoded("boom.jpg", img_bytes)

    with patch.object(service.repo, "create_inspection", side_effect=sqlite3.OperationalError("disk full")):
        with pytest.raises(sqlite3.OperationalError):
            service.save_local_inspection(
                decoded_image=decoded,
                original_bytes=img_bytes,
                annotated_bytes=img_bytes,
                prediction={
                    "image_width": 320,
                    "image_height": 240,
                    "total_detections": 0,
                    "priority_score": 0,
                    "overall_priority": "None",
                    "detections": [],
                },
                conf=0.25,
                iou=0.45,
            )

    # Zero leftover inspection subdirectories should remain.
    assert list(cfg.inspections_dir.iterdir()) == []


def test_unified_endpoints_overview_filters_pagination_images_and_delete(
    isolated_inspection_storage: InspectionService,
) -> None:
    local_id, cloud_id = _seed_local_and_cloud(isolated_inspection_storage)
    client = TestClient(app)

    # Overview aggregates both models while keeping taxonomies & severity strictly separate.
    ov = client.get("/api/overview/summary")
    assert ov.status_code == 200
    summary = ov.json()
    assert summary["total_inspections"] == 2
    assert summary["completed_inspections"] == 2
    assert summary["local_inspections"] == 1
    assert summary["cloud_inspections"] == 1
    assert summary["total_detections"] == 5
    assert summary["local_detections"] == 2
    assert summary["cloud_detections"] == 3
    assert summary["assessed_local_inspections"] == 1
    assert summary["unassessed_cloud_inspections"] == 1
    assert summary["local_category_counts"] == {"D20": 1, "D10": 1}
    assert summary["cloud_category_counts"] == {"edge cracking": 1, "patching": 1, "pothole": 1}
    assert summary["severity_distribution_detections"] == {"High": 1, "Medium": 1}
    assert summary["severity_distribution_inspections"] == {"High": 1}
    assert len(summary["recent_inspections"]) == 2
    # Never expose local filesystem paths.
    assert "inspections_dir" not in ov.text.lower()
    assert "c:\\" not in ov.text.lower()

    # Pagination & filtering.
    page1 = client.get("/api/inspections?page=1&page_size=1")
    assert page1.status_code == 200
    p1 = page1.json()
    assert p1["total"] == 2
    assert p1["total_pages"] == 2
    assert len(p1["items"]) == 1

    cloud_only = client.get("/api/inspections?inspection_mode=experimental_cloud")
    assert cloud_only.status_code == 200
    assert cloud_only.json()["total"] == 1
    assert cloud_only.json()["items"][0]["id"] == cloud_id

    search_hit = client.get("/api/inspections?search=kyiv")
    assert search_hit.status_code == 200
    assert search_hit.json()["total"] == 1
    assert search_hit.json()["items"][0]["id"] == cloud_id

    # Cross-model detections endpoint preserves exact class names and filters cleanly.
    all_dets = client.get("/api/detections")
    assert all_dets.status_code == 200
    det_body = all_dets.json()
    assert det_body["total"] == 5
    assert det_body["available_local_classes"] == ["D10", "D20"]
    assert det_body["available_cloud_classes"] == ["edge cracking", "patching", "pothole"]

    high_conf = client.get("/api/detections?min_conf=0.80")
    assert high_conf.status_code == 200
    assert {r["original_class_name"] for r in high_conf.json()["items"]} == {"D20", "pothole"}

    # Image delivery + path traversal rejection.
    orig_img = client.get(f"/api/inspections/{cloud_id}/original-image")
    ann_img = client.get(f"/api/inspections/{cloud_id}/annotated-image")
    assert orig_img.status_code == 200 and orig_img.headers["content-type"].startswith("image/jpeg")
    assert ann_img.status_code == 200 and ann_img.headers["content-type"].startswith("image/jpeg")
    assert client.get("/api/inspections/not-a-uuid/original-image").status_code == 400
    assert client.get("/api/inspections/..%2F..%2F.env/original-image").status_code in (400, 404)

    # Combined CSV preserves model origin & leaves cloud priority empty/Not Assessed.
    csv_resp = client.get("/api/inspections/export.csv")
    assert csv_resp.status_code == 200
    rows = list(csv.DictReader(io.StringIO(csv_resp.text)))
    assert len(rows) == 2
    by_id = {r["Inspection ID"]: r for r in rows}
    assert by_id[cloud_id]["Severity Status"] == "Not Assessed (Experimental)"
    assert by_id[cloud_id]["Priority Score (0-100)"] == ""
    assert by_id[cloud_id]["Priority Label"] == "Not Assessed"
    assert by_id[local_id]["Severity Status"] == "Assessed (Prototype)"
    assert by_id[local_id]["Priority Score (0-100)"] == "80"
    assert by_id[local_id]["Priority Label"] == "High"

    # Single cloud JSON & CSV reports never fabricate severity.
    rep_json = client.get(f"/api/inspections/{cloud_id}/report")
    assert rep_json.status_code == 200
    assert rep_json.json()["pdf_export_available"] is False
    assert rep_json.json()["inspection"]["priority_score"] is None

    rep_csv = client.get(f"/api/inspections/{cloud_id}/report?format=csv")
    assert rep_csv.status_code == 200
    c_rows = list(csv.DictReader(io.StringIO(rep_csv.text)))
    assert len(c_rows) == 3
    assert all(r["Detection Severity"] == "Not Assessed" for r in c_rows)
    assert all(r["Overall Priority Score"] == "" for r in c_rows)

    # Delete cloud inspection cascades detections & removes media directory while keeping local intact.
    cloud_media_dir = isolated_inspection_storage.config.inspections_dir / cloud_id
    assert cloud_media_dir.is_dir()
    del_resp = client.delete(f"/api/inspections/{cloud_id}")
    assert del_resp.status_code == 200
    assert not cloud_media_dir.exists()
    assert client.get(f"/api/inspections/{cloud_id}").status_code == 404
    assert client.get(f"/api/inspections/{local_id}").status_code == 200
    assert client.get("/api/overview/summary").json()["total_inspections"] == 1


def test_cloud_endpoint_persists_success_and_skips_failed_call(
    isolated_inspection_storage: InspectionService,
) -> None:
    calls = {"mode": "ok"}

    def handler(_req: httpx.Request) -> httpx.Response:
        if calls["mode"] == "fail":
            return httpx.Response(500, json={"error": f"secret {FAKE_SECRET_KEY}"})
        return httpx.Response(
            200,
            json={
                "time": 0.012,
                "predictions": [
                    {"x": 160.0, "y": 120.0, "width": 100.0, "height": 80.0, "confidence": 0.85, "class": "pothole", "class_id": 4}
                ],
            },
        )

    transport = httpx.MockTransport(handler)
    provider = RoboflowServerlessProvider(
        config=CloudSettings(timeout_seconds=2.0),
        api_key_getter=lambda: FAKE_SECRET_KEY,
        client_factory=lambda t: httpx.Client(transport=transport, timeout=t),
    )
    app.dependency_overrides[get_cloud_provider] = lambda: provider
    client = TestClient(app)

    try:
        # 1. Success persists cleanly with unassessed severity and no secret leaked.
        resp = client.post(
            "/api/experiments/close-up-pothole-scan",
            files={"file": ("cloud_ok.jpg", _make_jpeg_bytes(320, 240), "image/jpeg")},
            data={"consent_timestamp": "2026-12-23T14:30:00Z"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["inspection_id"] is not None
        assert body["cloud_consent_timestamp"] == "2026-12-23T14:30:00Z"
        assert body["persistent_annotated_image_url"].startswith("/api/inspections/")
        assert FAKE_SECRET_KEY not in resp.text

        saved = client.get(f"/api/inspections/{body['inspection_id']}")
        assert saved.status_code == 200
        assert saved.json()["severity_status"] == "not_assessed_experimental"
        assert saved.json()["priority_score"] is None
        assert FAKE_SECRET_KEY not in saved.text

        # 2. Failed cloud call MUST NOT create a fake completed inspection record.
        calls["mode"] = "fail"
        fail_resp = client.post(
            "/api/experiments/close-up-pothole-scan",
            files={"file": ("cloud_fail.jpg", _make_jpeg_bytes(320, 240), "image/jpeg")},
        )
        assert fail_resp.status_code == 502
        assert FAKE_SECRET_KEY not in fail_resp.text
        assert client.get("/api/inspections").json()["total"] == 1
    finally:
        app.dependency_overrides.pop(get_cloud_provider, None)


def test_local_predict_endpoint_persists_record_and_severity(
    isolated_inspection_storage: InspectionService,
) -> None:
    sample = Path(__file__).resolve().parents[2] / "outputs" / "model_tests" / "original" / "rdd2022_japan_006265.jpg"
    with TestClient(app) as client:
        with sample.open("rb") as f:
            resp = client.post("/api/predict", files={"file": (sample.name, f, "image/jpeg")})
        assert resp.status_code == 200
        body = resp.json()
        assert body["annotated_image_url"].startswith("/outputs/")
        assert body["inspection_id"] is not None
        assert body["persistent_annotated_image_url"] == f"/api/inspections/{body['inspection_id']}/annotated-image"
        assert body["original_image_url"] == f"/api/inspections/{body['inspection_id']}/original-image"
        assert body["severity_status"] == "assessed_prototype"

        stored = client.get(f"/api/inspections/{body['inspection_id']}")
        assert stored.status_code == 200
        detail = stored.json()
        assert detail["inspection_mode"] == "standard"
        assert detail["model_provider"] == "local_yolo"
        assert detail["priority_score"] == body["priority_score"]
        assert detail["priority_label"] == body["overall_priority"]
        assert detail["total_detections"] == body["total_detections"]
        assert client.get(body["persistent_annotated_image_url"]).status_code == 200
        assert client.get(body["original_image_url"]).status_code == 200
        assert client.get("/api/overview/summary").json()["local_inspections"] == 1
