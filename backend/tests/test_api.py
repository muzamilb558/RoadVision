"""End-to-end API tests against dual-local YOLO models (`v1_dashcam` + `v2_closeup`)."""

from __future__ import annotations

import io
from typing import Iterator

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.config import (
    CLASS_DISPLAY_NAMES,
    CLASS_PRIORITY_WEIGHTS,
    CLASS_SEVERITY_LABELS,
    PROJECT_ROOT,
    settings,
)
from app.main import app
from app.severity import calculate_priority_details

SAMPLES_DIR = PROJECT_ROOT / "outputs" / "model_tests" / "original"


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client


def _assert_valid_prediction_response(client: TestClient, data: dict, expected_name: str) -> None:
    assert data["status"] == "success"
    assert data["image_name"] == expected_name
    assert data["image_width"] > 0
    assert data["image_height"] > 0
    assert data["total_detections"] == len(data["detections"])
    assert data["formula_version"] == "v2_area_smooth"
    assert data["inference_time_ms"] is not None and data["inference_time_ms"] >= 0.0
    assert data["wall_time_ms"] is not None and data["wall_time_ms"] >= data["inference_time_ms"]

    for det in data["detections"]:
        assert isinstance(det["class_index"], int)
        code = det["class_code"]
        assert code in CLASS_DISPLAY_NAMES
        assert det["class_name"] == CLASS_DISPLAY_NAMES[code]
        assert 0.0 <= det["confidence"] <= 1.0
        assert det["severity"] == CLASS_SEVERITY_LABELS[code]
        assert det["priority_weight"] == CLASS_PRIORITY_WEIGHTS[code]
        assert 0.0 <= det["area_ratio"] <= 1.0

        x1, y1, x2, y2 = det["bbox_xyxy"]
        assert 0 <= x1 <= x2 <= data["image_width"]
        assert 0 <= y1 <= y2 <= data["image_height"]

    # Confirm returned priority score, tier & raw score match severity v2 exactly.
    expected_score, expected_tier, expected_raw = calculate_priority_details(
        data["detections"],
        image_width=data["image_width"],
        image_height=data["image_height"],
    )
    assert data["priority_score"] == expected_score
    assert data["overall_priority"] == expected_tier
    assert data["raw_weighted_score"] == pytest.approx(expected_raw, abs=1e-4)

    # Confirm persistent annotated image URL serves a real decodable JPEG (no legacy `/outputs`).
    img_url = data["annotated_image_url"]
    assert img_url.startswith("/api/inspections/")
    assert img_url == data["persistent_annotated_image_url"]
    img_resp = client.get(img_url)
    assert img_resp.status_code == 200
    assert img_resp.headers["content-type"].startswith("image/jpeg")
    with Image.open(io.BytesIO(img_resp.content)) as annotated:
        assert annotated.format == "JPEG"
        assert annotated.size == (data["image_width"], data["image_height"])


def test_health_endpoint_exposes_both_local_models(client: TestClient) -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["model_status"] == "loaded"
    assert data["model_id"] == "rezzzq/yolo12s-road-damage-rdd2022"
    assert data["model_available"] is True
    assert data["device"] in ("cuda:0", "cpu")
    assert data["classes"] == {"0": "D00", "1": "D10", "2": "D20", "3": "D40", "4": "Repair"}

    models = data["models"]
    assert set(models.keys()) == {"v1_dashcam", "v2_closeup"}
    for variant, info in models.items():
        assert info["loaded"] is True
        assert info["ready"] is True
        assert info["device"] in ("cuda:0", "cpu")
        assert "/" not in info["weights_name"]
        assert "\\" not in info["weights_name"]
        assert info["weights_name"].endswith(".pt")
    assert len(models["v1_dashcam"]["classes"]) == 5
    assert models["v2_closeup"]["classes"] == {"0": "D00", "1": "D10", "2": "D20", "3": "D40"}

    # Ensure no filesystem paths or secrets leak.
    serialized = resp.text.lower()
    assert "c:\\" not in serialized
    assert "model_verification" not in serialized


def test_legacy_outputs_mount_is_removed(client: TestClient) -> None:
    assert client.get("/outputs/anything.jpg").status_code == 404


def test_predict_pothole_image_and_no_legacy_output_written(client: TestClient) -> None:
    before_files = set(settings.output_dir.glob("*")) if settings.output_dir.exists() else set()
    img_path = SAMPLES_DIR / "pothole_potomac_ccbysa.jpg"
    with img_path.open("rb") as f:
        resp = client.post("/api/predict", files={"file": (img_path.name, f, "image/jpeg")})
    assert resp.status_code == 200
    data = resp.json()
    _assert_valid_prediction_response(client, data, img_path.name)
    assert data["model_variant"] == "v1_dashcam"
    assert data["inspection_mode"] == "standard"
    assert any(det["class_code"] == "D40" for det in data["detections"])

    after_files = set(settings.output_dir.glob("*")) if settings.output_dir.exists() else set()
    assert after_files == before_files


def test_predict_v2_closeup_variant_form_and_query(client: TestClient) -> None:
    img_path = SAMPLES_DIR / "pothole_kyiv_cc0.jpg"
    with img_path.open("rb") as f:
        resp_form = client.post(
            "/api/predict",
            files={"file": (img_path.name, f, "image/jpeg")},
            data={"model_variant": "v2_closeup"},
        )
    assert resp_form.status_code == 200
    data = resp_form.json()
    _assert_valid_prediction_response(client, data, img_path.name)
    assert data["model_variant"] == "v2_closeup"
    assert data["model_id"] == "roadvision/yolo11s-dual-domain-v2"
    assert data["model_name"] == "YOLO11s RoadVision v2"
    assert data["model_version"] == "phase6f_option_c"
    assert data["inspection_mode"] == "local_closeup"
    assert all(det["class_code"] != "Repair" for det in data["detections"])

    with img_path.open("rb") as f:
        resp_query = client.post(
            "/api/predict?model_variant=v2_closeup",
            files={"file": (img_path.name, f, "image/jpeg")},
        )
    assert resp_query.status_code == 200
    assert resp_query.json()["model_variant"] == "v2_closeup"


def test_predict_invalid_model_variant_returns_400(client: TestClient) -> None:
    img_path = SAMPLES_DIR / "rdd2022_czech_000013.jpg"
    with img_path.open("rb") as f:
        resp = client.post(
            "/api/predict",
            files={"file": (img_path.name, f, "image/jpeg")},
            data={"model_variant": "nonexistent_model"},
        )
    assert resp.status_code == 400
    assert "model_variant" in resp.json()["detail"].lower()


def test_predict_compare_endpoint_is_stateless(client: TestClient) -> None:
    before_total = client.get("/api/inspections").json()["total"]
    img_path = SAMPLES_DIR / "pothole_kyiv_cc0.jpg"
    with img_path.open("rb") as f:
        resp = client.post("/api/predict/compare", files={"file": (img_path.name, f, "image/jpeg")})
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "success"
    assert body["image_width"] > 0 and body["image_height"] > 0
    assert body["total_wall_time_ms"] >= 0.0
    assert set(body["results"].keys()) == {"v1_dashcam", "v2_closeup"}
    for variant in ("v1_dashcam", "v2_closeup"):
        res = body["results"][variant]
        assert res["model_id"]
        assert res["model_name"]
        assert res["inference_time_ms"] >= 0.0
        assert res["total_detections"] == len(res["detections"])
        assert res["severity"]["formula_version"] == "v2_area_smooth"
        assert res["severity"]["severity_status"] == "assessed_prototype"

    # Zero database mutation!
    assert client.get("/api/inspections").json()["total"] == before_total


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
