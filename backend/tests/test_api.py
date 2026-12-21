"""End-to-end API tests against real YOLOv12s inference and Phase 1 road photographs."""

from __future__ import annotations

import io
from pathlib import Path
from typing import Iterator, List

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.config import CLASS_DISPLAY_NAMES, CLASS_PRIORITY_WEIGHTS, CLASS_SEVERITY_LABELS, PROJECT_ROOT, settings
from app.main import app
from app.severity import calculate_priority

SAMPLES_DIR = PROJECT_ROOT / "outputs" / "model_tests" / "original"


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    created_files: List[Path] = []
    before = set(settings.output_dir.glob("*")) if settings.output_dir.exists() else set()
    with TestClient(app) as test_client:
        yield test_client
    after = set(settings.output_dir.glob("*")) if settings.output_dir.exists() else set()
    created_files.extend(after - before)
    for path in created_files:
        path.unlink(missing_ok=True)


def _assert_valid_prediction_response(client: TestClient, data: dict, expected_name: str) -> None:
    assert data["status"] == "success"
    assert data["image_name"] == expected_name
    assert data["image_width"] > 0
    assert data["image_height"] > 0
    assert data["total_detections"] == len(data["detections"])

    for det in data["detections"]:
        assert isinstance(det["class_index"], int)
        code = det["class_code"]
        assert code in CLASS_DISPLAY_NAMES
        assert det["class_name"] == CLASS_DISPLAY_NAMES[code]
        assert 0.0 <= det["confidence"] <= 1.0
        assert det["severity"] == CLASS_SEVERITY_LABELS[code]
        assert det["priority_weight"] == CLASS_PRIORITY_WEIGHTS[code]

        x1, y1, x2, y2 = det["bbox_xyxy"]
        assert 0 <= x1 <= x2 <= data["image_width"]
        assert 0 <= y1 <= y2 <= data["image_height"]

    # Confirm returned priority score & tier match the severity engine exactly.
    expected_score, expected_tier = calculate_priority(data["detections"])
    assert data["priority_score"] == expected_score
    assert data["overall_priority"] == expected_tier

    # Confirm static annotated image URL serves a real decodable JPEG.
    img_url = data["annotated_image_url"]
    assert img_url.startswith("/outputs/")
    img_resp = client.get(img_url)
    assert img_resp.status_code == 200
    assert img_resp.headers["content-type"].startswith("image/jpeg")
    with Image.open(io.BytesIO(img_resp.content)) as annotated:
        assert annotated.format == "JPEG"
        assert annotated.size == (data["image_width"], data["image_height"])


def test_health_endpoint(client: TestClient) -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["model_status"] == "loaded"
    assert data["model_id"] == "rezzzq/yolo12s-road-damage-rdd2022"
    assert data["model_available"] is True
    assert data["device"] in ("cuda:0", "cpu")
    assert data["classes"] == {"0": "D00", "1": "D10", "2": "D20", "3": "D40", "4": "Repair"}
    # Ensure no filesystem paths or secrets leak.
    serialized = resp.text.lower()
    assert "c:\\" not in serialized
    assert "weights" not in serialized


def test_predict_pothole_image(client: TestClient) -> None:
    img_path = SAMPLES_DIR / "pothole_potomac_ccbysa.jpg"
    with img_path.open("rb") as f:
        resp = client.post("/api/predict", files={"file": (img_path.name, f, "image/jpeg")})
    assert resp.status_code == 200
    data = resp.json()
    _assert_valid_prediction_response(client, data, img_path.name)
    assert any(det["class_code"] == "D40" for det in data["detections"])


def test_predict_crack_image(client: TestClient) -> None:
    img_path = SAMPLES_DIR / "rdd2022_japan_006265.jpg"
    with img_path.open("rb") as f:
        resp = client.post("/api/predict", files={"file": (img_path.name, f, "image/jpeg")})
    assert resp.status_code == 200
    data = resp.json()
    _assert_valid_prediction_response(client, data, img_path.name)
    assert data["total_detections"] >= 1
    assert any(det["class_code"] == "D20" for det in data["detections"])


def test_predict_multiple_damage_image(client: TestClient) -> None:
    img_path = SAMPLES_DIR / "pothole_kyiv_cc0.jpg"
    with img_path.open("rb") as f:
        resp = client.post("/api/predict", files={"file": (img_path.name, f, "image/jpeg")})
    assert resp.status_code == 200
    data = resp.json()
    _assert_valid_prediction_response(client, data, img_path.name)
    assert data["total_detections"] >= 2
    codes = {det["class_code"] for det in data["detections"]}
    assert len(codes) >= 2


def test_predict_clean_road_image(client: TestClient) -> None:
    img_path = SAMPLES_DIR / "rdd2022_czech_000013.jpg"
    with img_path.open("rb") as f:
        resp = client.post("/api/predict", files={"file": (img_path.name, f, "image/jpeg")})
    assert resp.status_code == 200
    data = resp.json()
    _assert_valid_prediction_response(client, data, img_path.name)
    assert data["total_detections"] == 0
    assert data["priority_score"] == 0
    assert data["overall_priority"] == "None"


def test_predict_png_upload(client: TestClient) -> None:
    img_path = SAMPLES_DIR / "rdd2022_japan_006266.jpg"
    buf = io.BytesIO()
    with Image.open(img_path) as img:
        img.save(buf, format="PNG")
    buf.seek(0)
    resp = client.post("/api/predict", files={"file": ("japan_006266.png", buf, "image/png")})
    assert resp.status_code == 200
    data = resp.json()
    _assert_valid_prediction_response(client, data, "japan_006266.png")
    assert data["total_detections"] >= 2


def test_predict_rejects_empty_file(client: TestClient) -> None:
    resp = client.post("/api/predict", files={"file": ("empty.jpg", b"", "image/jpeg")})
    assert resp.status_code == 400
    assert "empty" in resp.json()["detail"].lower()


def test_predict_rejects_invalid_image_bytes(client: TestClient) -> None:
    resp = client.post(
        "/api/predict",
        files={"file": ("fake.jpg", b"not actually a jpeg image", "image/jpeg")},
    )
    assert resp.status_code in (400, 415)
    assert "detail" in resp.json()


def test_predict_rejects_unsupported_extension(client: TestClient) -> None:
    resp = client.post(
        "/api/predict",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert resp.status_code == 415
    assert "unsupported" in resp.json()["detail"].lower()


@pytest.mark.parametrize("origin", ["http://localhost:5173", "http://127.0.0.1:5173"])
def test_cors_allows_frontend_dev_origins(client: TestClient, origin: str) -> None:
    resp = client.options(
        "/api/predict",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
        },
    )
    assert resp.status_code == 200
    assert resp.headers.get("access-control-allow-origin") == origin
