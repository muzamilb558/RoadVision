"""Automated tests for Unified Inspection History, Schema v2 Migration, GPS & Exports.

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
from app.inspection_service import InspectionService
from app.main import app
from app.preprocessing import (
    DecodedImage,
    ImageValidationError,
    extract_exif_gps,
    validate_and_decode_image,
    validate_and_normalize_location,
)

FAKE_SECRET_KEY = "rf_test_DO_NOT_LEAK_unified_12345"


def _make_jpeg_bytes(
    width: int = 320,
    height: int = 240,
    color: tuple[int, int, int] = (80, 90, 100),
    exif_bytes: bytes | None = None,
) -> bytes:
    buf = io.BytesIO()
    kwargs = {"format": "JPEG", "quality": 90}
    if exif_bytes is not None:
        kwargs["exif"] = exif_bytes
    Image.new("RGB", (width, height), color).save(buf, **kwargs)
    return buf.getvalue()


def _make_gps_exif_bytes(
    lat_ref: str = "N",
    lat_dms: tuple[float, float, float] = (19.0, 4.0, 33.6),
    lon_ref: str = "E",
    lon_dms: tuple[float, float, float] = (72.0, 52.0, 39.72),
) -> bytes:
    img = Image.new("RGB", (64, 64), (100, 100, 100))
    exif = img.getexif()
    gps_ifd = {
        1: lat_ref,
        2: lat_dms,
        3: lon_ref,
        4: lon_dms,
    }
    exif[0x8825] = gps_ifd
    return exif.tobytes()


def _make_decoded(filename: str, img_bytes: bytes) -> DecodedImage:
    return validate_and_decode_image(img_bytes, filename, "image/jpeg")


def _seed_local_and_cloud(service: InspectionService) -> tuple[str, str]:
    local_bytes = _make_jpeg_bytes(600, 600)
    local_decoded = _make_decoded("rdd2022_japan_006265.jpg", local_bytes)
    local_pred = {
        "image_width": 600,
        "image_height": 600,
        "total_detections": 2,
        "priority_score": 72,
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
        inference_time_ms=19.4,
        wall_time_ms=42.8,
        latitude=19.076,
        longitude=72.8777,
        location_name="=CMD|' /C calc'!A0",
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


def test_database_initialization_and_schema_version_v2(tmp_path: Path) -> None:
    cfg = StorageConfig(db_path=tmp_path / "init.db", inspections_dir=tmp_path / "media")
    db = DatabaseManager(cfg)
    db.initialize()
    assert db.get_schema_version() == 2
    assert cfg.db_path.is_file()
    assert cfg.inspections_dir.is_dir()

    # Re-initializing must be idempotent.
    db.initialize()
    assert db.get_schema_version() == 2


def test_idempotent_v1_to_v2_migration_preserves_rows_and_enables_local_closeup(
    tmp_path: Path,
) -> None:
    db_path = tmp_path / "legacy_v1.db"
    conn = sqlite3.connect(str(db_path))
    try:
        conn.executescript(
            """
            CREATE TABLE schema_migrations (
                version INTEGER PRIMARY KEY,
                applied_at TEXT NOT NULL
            );
            CREATE TABLE inspections (
                id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('completed', 'failed')),
                model_provider TEXT NOT NULL,
                model_id TEXT NOT NULL,
                model_name TEXT NOT NULL,
                model_version TEXT NOT NULL,
                inspection_mode TEXT NOT NULL CHECK (inspection_mode IN ('standard', 'experimental_cloud')),
                original_filename TEXT NOT NULL,
                original_content_type TEXT NOT NULL DEFAULT 'image/jpeg',
                image_width INTEGER NOT NULL CHECK (image_width > 0),
                image_height INTEGER NOT NULL CHECK (image_height > 0),
                total_detections INTEGER NOT NULL CHECK (total_detections >= 0),
                inference_time_ms REAL,
                wall_time_ms REAL,
                confidence_threshold REAL,
                iou_threshold REAL,
                original_image_path TEXT NOT NULL,
                annotated_image_path TEXT NOT NULL,
                severity_status TEXT NOT NULL CHECK (severity_status IN ('assessed_prototype', 'not_assessed_experimental')),
                priority_score INTEGER,
                priority_label TEXT,
                cloud_consent_timestamp TEXT,
                warning_text TEXT
            );
            CREATE TABLE detections (
                id TEXT PRIMARY KEY,
                inspection_id TEXT NOT NULL,
                original_class_id INTEGER,
                original_class_name TEXT NOT NULL,
                display_class_name TEXT NOT NULL,
                normalized_class_name TEXT,
                confidence REAL NOT NULL CHECK (confidence >= 0.0 AND confidence <= 1.0),
                bbox_x1 INTEGER NOT NULL,
                bbox_y1 INTEGER NOT NULL,
                bbox_x2 INTEGER NOT NULL,
                bbox_y2 INTEGER NOT NULL,
                severity_level TEXT,
                priority_weight INTEGER,
                FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE
            );
            INSERT INTO schema_migrations VALUES (1, '2026-12-23T14:27:57Z');
            INSERT INTO inspections VALUES (
                '11111111-1111-1111-1111-111111111111',
                '2026-12-23T14:27:57Z', '2026-12-23T14:27:57Z', 'completed',
                'local_yolo', 'rezzzq/yolo12s-road-damage-rdd2022', 'YOLOv12s RDD2022',
                'YOLOv12-small (RDD2022)', 'standard', 'old.jpg', 'image/jpeg',
                640, 640, 1, 20.0, 25.0, 0.25, 0.45,
                '11111111-1111-1111-1111-111111111111/original.jpg',
                '11111111-1111-1111-1111-111111111111/annotated.jpg',
                'assessed_prototype', 50, 'Medium', NULL, 'legacy'
            );
            INSERT INTO detections VALUES (
                '22222222-2222-2222-2222-222222222222',
                '11111111-1111-1111-1111-111111111111',
                3, 'D40', 'Pothole', 'Pothole', 0.77,
                10, 20, 100, 120, 'High', 4
            );
            """
        )
        conn.commit()
    finally:
        conn.close()

    cfg = StorageConfig(db_path=db_path, inspections_dir=tmp_path / "media")
    service = InspectionService(cfg)
    assert service.db.get_schema_version() == 2

    # Existing row & child detection must be intact with NULL geo columns.
    existing = service.repo.get_inspection("11111111-1111-1111-1111-111111111111")
    assert existing is not None
    assert existing["original_filename"] == "old.jpg"
    assert existing["latitude"] is None
    assert existing["longitude"] is None
    assert existing["location_name"] is None
    assert len(existing["detections"]) == 1

    # Re-running initialize() must remain idempotent and keep rows.
    service.db.initialize()
    assert service.db.get_schema_version() == 2

    # New `local_closeup` inspection with GPS must now pass the CHECK constraint.
    img_bytes = _make_jpeg_bytes(400, 300)
    saved_v2 = service.save_local_inspection(
        decoded_image=_make_decoded("closeup.jpg", img_bytes),
        original_bytes=img_bytes,
        annotated_bytes=img_bytes,
        prediction={
            "image_width": 400,
            "image_height": 300,
            "total_detections": 1,
            "priority_score": 61,
            "overall_priority": "Medium",
            "detections": [
                {
                    "class_index": 3,
                    "class_code": "D40",
                    "class_name": "Pothole",
                    "confidence": 0.88,
                    "bbox_xyxy": [40, 40, 260, 200],
                    "severity": "High",
                    "priority_weight": 4,
                }
            ],
        },
        conf=0.25,
        iou=0.45,
        inference_time_ms=21.1,
        wall_time_ms=39.5,
        inspection_mode="local_closeup",
        model_id="roadvision/yolo11s-dual-domain-v2",
        model_name="YOLO11s RoadVision v2",
        model_version="phase6f_option_c",
        latitude=12.9716,
        longitude=77.5946,
        location_name="MG Road Bengaluru",
    )
    assert saved_v2["inspection_mode"] == "local_closeup"
    assert saved_v2["latitude"] == pytest.approx(12.9716)
    assert saved_v2["longitude"] == pytest.approx(77.5946)
    assert saved_v2["location_name"] == "MG Road Bengaluru"

    # Both `standard` and `local_closeup` aggregate into Local KPIs.
    summary = service.repo.get_overview_summary()
    assert summary["local_inspections"] == 2
    assert summary["local_detections"] == 2
    assert summary["local_category_counts"] == {"D40": 2}
    assert summary["assessed_local_inspections"] == 2


def test_exif_gps_extraction_and_location_validation() -> None:
    ne_bytes = _make_jpeg_bytes(exif_bytes=_make_gps_exif_bytes("N", (19, 4, 33.6), "E", (72, 52, 39.72)))
    with Image.open(io.BytesIO(ne_bytes)) as img_ne:
        lat, lon = extract_exif_gps(img_ne)
    assert lat == pytest.approx(19.076, abs=1e-4)
    assert lon == pytest.approx(72.8777, abs=1e-4)

    sw_bytes = _make_jpeg_bytes(exif_bytes=_make_gps_exif_bytes("S", (33, 52, 8.4), "W", (70, 38, 53.88)))
    with Image.open(io.BytesIO(sw_bytes)) as img_sw:
        lat_s, lon_w = extract_exif_gps(img_sw)
    assert lat_s == pytest.approx(-33.869, abs=1e-3)
    assert lon_w == pytest.approx(-70.6483, abs=1e-3)

    # Absent GPS returns (None, None).
    plain_bytes = _make_jpeg_bytes()
    with Image.open(io.BytesIO(plain_bytes)) as img_plain:
        assert extract_exif_gps(img_plain) == (None, None)

    # Location validation: cap length, EXIF fallback, partial/range rejections.
    name, out_lat, out_lon = validate_and_normalize_location(
        location_name="  " + ("A" * 150) + "  ",
        exif_latitude=19.076,
        exif_longitude=72.8777,
    )
    assert name is not None and len(name) == 120
    assert (out_lat, out_lon) == (19.076, 72.8777)

    with pytest.raises(ImageValidationError) as exc_partial:
        validate_and_normalize_location(latitude=19.0, longitude=None)
    assert exc_partial.value.status_code == 400

    with pytest.raises(ImageValidationError) as exc_range:
        validate_and_normalize_location(latitude=91.0, longitude=72.0)
    assert exc_range.value.status_code == 400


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

    service_2 = InspectionService(cfg)
    local_loaded = service_2.repo.get_inspection(local_id)
    cloud_loaded = service_2.repo.get_inspection(cloud_id)

    assert local_loaded is not None
    assert local_loaded["severity_status"] == "assessed_prototype"
    assert local_loaded["priority_score"] == 72
    assert local_loaded["priority_label"] == "High"
    assert local_loaded["inference_time_ms"] == 19.4
    assert local_loaded["wall_time_ms"] == 42.8
    assert local_loaded["latitude"] == pytest.approx(19.076)
    assert local_loaded["longitude"] == pytest.approx(72.8777)

    assert cloud_loaded is not None
    assert cloud_loaded["severity_status"] == "not_assessed_experimental"
    assert cloud_loaded["priority_score"] is None
    assert cloud_loaded["priority_label"] is None
    assert cloud_loaded["cloud_consent_timestamp"] == "2026-12-23T14:00:00Z"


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

    assert list(cfg.inspections_dir.iterdir()) == []


def test_unified_endpoints_geo_csv_sanitization_and_local_closeup_aggregation(
    isolated_inspection_storage: InspectionService,
) -> None:
    local_id, cloud_id = _seed_local_and_cloud(isolated_inspection_storage)
    img_bytes = _make_jpeg_bytes(400, 300)
    v2_saved = isolated_inspection_storage.save_local_inspection(
        decoded_image=_make_decoded("closeup_v2.jpg", img_bytes),
        original_bytes=img_bytes,
        annotated_bytes=img_bytes,
        prediction={
            "image_width": 400,
            "image_height": 300,
            "total_detections": 1,
            "priority_score": 60,
            "overall_priority": "Medium",
            "detections": [
                {
                    "class_index": 3,
                    "class_code": "D40",
                    "class_name": "Pothole",
                    "confidence": 0.85,
                    "bbox_xyxy": [50, 50, 220, 180],
                    "severity": "High",
                    "priority_weight": 4,
                }
            ],
        },
        conf=0.25,
        iou=0.45,
        inference_time_ms=21.0,
        wall_time_ms=40.0,
        inspection_mode="local_closeup",
        model_id="roadvision/yolo11s-dual-domain-v2",
        model_name="YOLO11s RoadVision v2",
        model_version="phase6f_option_c",
        latitude=28.6139,
        longitude=77.2090,
        location_name="Connaught Place Delhi",
    )
    client = TestClient(app)

    # Overview aggregates standard + local_closeup cleanly into local KPIs.
    summary = client.get("/api/overview/summary").json()
    assert summary["total_inspections"] == 3
    assert summary["local_inspections"] == 2
    assert summary["cloud_inspections"] == 1
    assert summary["local_detections"] == 3
    assert summary["cloud_detections"] == 3
    assert summary["assessed_local_inspections"] == 2
    assert summary["unassessed_cloud_inspections"] == 1
    assert summary["local_category_counts"] == {"D10": 1, "D20": 1, "D40": 1}

    # Filterable individually by inspection_mode=local_closeup and model_id.
    v2_filter = client.get("/api/inspections?inspection_mode=local_closeup")
    assert v2_filter.status_code == 200
    assert v2_filter.json()["total"] == 1
    assert v2_filter.json()["items"][0]["id"] == v2_saved["id"]

    det_body = client.get("/api/detections").json()
    assert det_body["available_local_classes"] == ["D10", "D20", "D40"]
    assert det_body["available_cloud_classes"] == ["edge cracking", "patching", "pothole"]

    # GET /api/inspections/geo returns ONLY the 2 geolocated rows (not the cloud row without GPS).
    geo_resp = client.get("/api/inspections/geo")
    assert geo_resp.status_code == 200
    geo = geo_resp.json()
    assert geo["total"] == 2
    assert {g["id"] for g in geo["items"]} == {local_id, v2_saved["id"]}
    assert all(
        {"id", "original_filename", "location_name", "latitude", "longitude", "inspection_mode", "model_name", "priority_score", "priority_label", "total_detections", "created_at"}
        <= set(g.keys())
        for g in geo["items"]
    )

    # Combined CSV includes geo columns and formula-sanitizes `location_name`.
    csv_resp = client.get("/api/inspections/export.csv")
    assert csv_resp.status_code == 200
    by_id = {r["Inspection ID"]: r for r in csv.DictReader(io.StringIO(csv_resp.text))}
    assert by_id[local_id]["Location Name"].startswith("'=")
    assert by_id[local_id]["Latitude"] == "19.076000"
    assert by_id[local_id]["Longitude"] == "72.877700"
    assert by_id[cloud_id]["Latitude"] == ""

    # Single CSV also sanitizes `location_name`.
    single_csv = client.get(f"/api/inspections/{local_id}/report?format=csv")
    assert single_csv.status_code == 200
    s_rows = list(csv.DictReader(io.StringIO(single_csv.text)))
    assert s_rows[0]["Location Name"].startswith("'=")

    # Delete cloud inspection cascades cleanly.
    assert client.delete(f"/api/inspections/{cloud_id}").status_code == 200
    assert client.get(f"/api/inspections/{cloud_id}").status_code == 404


def test_cloud_endpoint_persists_location_and_skips_failed_call(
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
        exif_jpg = _make_jpeg_bytes(
            320, 240, exif_bytes=_make_gps_exif_bytes("N", (19, 4, 33.6), "E", (72, 52, 39.72))
        )
        resp = client.post(
            "/api/experiments/close-up-pothole-scan",
            files={"file": ("cloud_ok.jpg", exif_jpg, "image/jpeg")},
            data={"consent_timestamp": "2026-12-23T14:30:00Z", "location_name": "Marine Drive"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["location_name"] == "Marine Drive"
        assert body["latitude"] == pytest.approx(19.076, abs=1e-4)
        assert body["longitude"] == pytest.approx(72.8777, abs=1e-4)
        assert body["annotated_image_url"].startswith("/api/inspections/")

        # Invalid partial coords return 400 before calling cloud provider.
        bad_geo = client.post(
            "/api/experiments/close-up-pothole-scan",
            files={"file": ("bad_geo.jpg", _make_jpeg_bytes(320, 240), "image/jpeg")},
            data={"latitude": "19.0"},
        )
        assert bad_geo.status_code == 400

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


def test_local_predict_endpoint_persists_record_and_exif_gps(
    isolated_inspection_storage: InspectionService,
) -> None:
    sample = Path(__file__).resolve().parents[2] / "outputs" / "model_tests" / "original" / "rdd2022_japan_006265.jpg"
    with Image.open(sample) as img:
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=92, exif=_make_gps_exif_bytes("N", (35, 40, 34.32), "E", (139, 39, 1.08)))
        img_with_gps = buf.getvalue()

    with TestClient(app) as client:
        resp = client.post(
            "/api/predict",
            files={"file": (sample.name, img_with_gps, "image/jpeg")},
            data={"location_name": "Tokyo Test Segment"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["annotated_image_url"] == f"/api/inspections/{body['inspection_id']}/annotated-image"
        assert body["persistent_annotated_image_url"] == body["annotated_image_url"]
        assert body["location_name"] == "Tokyo Test Segment"
        assert body["latitude"] == pytest.approx(35.6762, abs=1e-4)
        assert body["longitude"] == pytest.approx(139.6503, abs=1e-4)
        assert body["wall_time_ms"] >= body["inference_time_ms"] >= 0.0
        assert body["formula_version"] == "v2_area_smooth"
        assert client.get(body["annotated_image_url"]).status_code == 200
