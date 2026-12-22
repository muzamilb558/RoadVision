"""Automated mocked tests for the Phase 5B experimental cloud-inspection endpoint.

Zero live Roboflow requests are made — every HTTP call is mocked via `httpx.MockTransport`.
"""

from __future__ import annotations

import io
from pathlib import Path
from typing import Any, Callable, Iterator, List
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.cloud_config import CLOUD_SUPPORTED_CLASSES, CloudSettings
from app.cloud_providers import (
    CloudInvalidResponseError,
    RoboflowServerlessProvider,
    get_cloud_provider,
    validate_roboflow_payload,
)
from app.config import settings
from app.main import app

FAKE_SECRET_KEY = "rf_test_DO_NOT_LEAK_9f8e7d6c"


def _make_jpeg_bytes(width: int = 320, height: int = 240, color: tuple[int, int, int] = (90, 90, 95)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color).save(buf, format="JPEG", quality=90)
    return buf.getvalue()


def _make_mock_provider(
    handler: Callable[[httpx.Request], httpx.Response],
    api_key: str | None = FAKE_SECRET_KEY,
    output_dir: Path | None = None,
) -> tuple[RoboflowServerlessProvider, dict[str, Any]]:
    state: dict[str, Any] = {"calls": 0, "requests": []}

    def tracking_handler(request: httpx.Request) -> httpx.Response:
        state["calls"] += 1
        state["requests"].append(request)
        return handler(request)

    transport = httpx.MockTransport(tracking_handler)
    cfg = CloudSettings(timeout_seconds=2.0)
    provider = RoboflowServerlessProvider(
        config=cfg,
        api_key_getter=lambda: api_key,
        client_factory=lambda timeout: httpx.Client(transport=transport, timeout=timeout, follow_redirects=False),
        output_dir=output_dir,
    )
    return provider, state


@pytest.fixture
def cleanup_outputs() -> Iterator[None]:
    before = set(settings.output_dir.glob("*")) if settings.output_dir.exists() else set()
    yield
    after = set(settings.output_dir.glob("*")) if settings.output_dir.exists() else set()
    for path in after - before:
        path.unlink(missing_ok=True)
    app.dependency_overrides.pop(get_cloud_provider, None)


def test_cloud_status_endpoint_never_leaks_secret(cleanup_outputs: None) -> None:
    provider, state = _make_mock_provider(lambda _req: httpx.Response(200, json={"predictions": []}))
    app.dependency_overrides[get_cloud_provider] = lambda: provider
    client = TestClient(app)

    resp = client.get("/api/experiments/close-up-pothole-scan/status")
    assert resp.status_code == 200
    data = resp.json()
    assert data["configured"] is True
    assert data["experimental"] is True
    assert data["provider"] == "roboflow_serverless"
    assert data["model_id"] == "road-damage-det-us3xf/1"
    assert data["supported_classes"] == list(CLOUD_SUPPORTED_CLASSES)
    assert data["requires_api_key"] is True
    assert data["requires_internet"] is True
    assert FAKE_SECRET_KEY not in resp.text
    assert state["calls"] == 0


def test_cloud_scan_valid_response_and_header_auth(cleanup_outputs: None) -> None:
    payload = {
        "inference_id": "test-inf-1",
        "time": 0.0114,
        "image": {"width": 960, "height": 540},
        "predictions": [
            {"x": 400.0, "y": 240.5, "width": 598.0, "height": 273.0, "confidence": 0.8253, "class": "pothole", "class_id": 4},
            {"x": 467.0, "y": 71.5, "width": 372.0, "height": 29.0, "confidence": 0.5916, "class": "transverse cracking", "class_id": 6},
            {"x": 472.5, "y": 439.0, "width": 875.0, "height": 202.0, "confidence": 0.5793, "class": "patching", "class_id": 3},
            {"x": 40.5, "y": 308.5, "width": 81.0, "height": 167.0, "confidence": 0.5776, "class": "alligator cracking", "class_id": 0},
        ],
    }
    provider, state = _make_mock_provider(lambda _req: httpx.Response(200, json=payload))
    app.dependency_overrides[get_cloud_provider] = lambda: provider
    client = TestClient(app)

    img_bytes = _make_jpeg_bytes(960, 540)
    resp = client.post(
        "/api/experiments/close-up-pothole-scan",
        files={"file": ("kyiv_sample.jpg", img_bytes, "image/jpeg")},
    )
    assert resp.status_code == 200
    assert state["calls"] == 1

    # Confirm API key traveled strictly in Authorization header, never in URL query params.
    sent_req: httpx.Request = state["requests"][0]
    assert sent_req.headers.get("authorization") == f"Bearer {FAKE_SECRET_KEY}"
    assert FAKE_SECRET_KEY not in str(sent_req.url)
    assert sent_req.url.params.get("confidence") == "0.25"
    assert sent_req.url.params.get("overlap") == "0.45"

    data = resp.json()
    assert data["status"] == "success"
    assert data["experimental"] is True
    assert data["severity_status"] == "not_applied_experimental"
    assert data["total_detections"] == 4
    assert data["inference_time_ms"] == 11.4
    assert data["wall_time_ms"] >= 0.0
    assert [d["class_name"] for d in data["detections"]] == [
        "pothole",
        "transverse cracking",
        "patching",
        "alligator cracking",
    ]
    assert all(d["severity_applied"] is False for d in data["detections"])
    assert data["detections"][0]["bbox_xyxy"] == [101, 104, 699, 377]
    assert FAKE_SECRET_KEY not in resp.text

    # Confirm annotated output JPEG is accessible and prefixed cleanly.
    annotated_url = data["annotated_image_url"]
    assert annotated_url.startswith("/outputs/cloud_")
    img_resp = client.get(annotated_url)
    assert img_resp.status_code == 200
    with Image.open(io.BytesIO(img_resp.content)) as annotated:
        assert annotated.format == "JPEG"
        assert annotated.size == (960, 540)


def test_cloud_scan_empty_detections(cleanup_outputs: None) -> None:
    provider, state = _make_mock_provider(
        lambda _req: httpx.Response(200, json={"time": 0.008, "predictions": []})
    )
    app.dependency_overrides[get_cloud_provider] = lambda: provider
    client = TestClient(app)

    resp = client.post(
        "/api/experiments/close-up-pothole-scan",
        files={"file": ("clean.jpg", _make_jpeg_bytes(400, 300), "image/jpeg")},
    )
    assert resp.status_code == 200
    assert state["calls"] == 1
    data = resp.json()
    assert data["total_detections"] == 0
    assert data["detections"] == []
    assert data["inference_time_ms"] == 8.0
    assert data["annotated_image_url"].startswith("/outputs/cloud_")


def test_cloud_scan_invalid_uploads_rejected_before_cloud_call(cleanup_outputs: None) -> None:
    provider, state = _make_mock_provider(lambda _req: httpx.Response(200, json={"predictions": []}))
    app.dependency_overrides[get_cloud_provider] = lambda: provider
    client = TestClient(app)

    r_empty = client.post(
        "/api/experiments/close-up-pothole-scan",
        files={"file": ("empty.jpg", b"", "image/jpeg")},
    )
    assert r_empty.status_code == 400

    r_corrupt = client.post(
        "/api/experiments/close-up-pothole-scan",
        files={"file": ("bad.jpg", b"not-a-valid-image", "image/jpeg")},
    )
    assert r_corrupt.status_code == 400

    r_ext = client.post(
        "/api/experiments/close-up-pothole-scan",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert r_ext.status_code == 415

    # Invalid uploads must NEVER trigger an external API request.
    assert state["calls"] == 0


def test_cloud_scan_missing_api_key_returns_503(cleanup_outputs: None) -> None:
    provider, state = _make_mock_provider(
        lambda _req: httpx.Response(200, json={"predictions": []}),
        api_key=None,
    )
    app.dependency_overrides[get_cloud_provider] = lambda: provider
    client = TestClient(app)

    status_resp = client.get("/api/experiments/close-up-pothole-scan/status")
    assert status_resp.status_code == 200
    assert status_resp.json()["configured"] is False

    resp = client.post(
        "/api/experiments/close-up-pothole-scan",
        files={"file": ("road.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert resp.status_code == 503
    assert "ROBOFLOW_API_KEY" in resp.json()["detail"]
    assert state["calls"] == 0


def test_cloud_scan_timeout_returns_504_without_retries(cleanup_outputs: None) -> None:
    def raise_timeout(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout(f"timeout reaching {request.url}", request=request)

    provider, state = _make_mock_provider(raise_timeout)
    app.dependency_overrides[get_cloud_provider] = lambda: provider
    client = TestClient(app)

    resp = client.post(
        "/api/experiments/close-up-pothole-scan",
        files={"file": ("road.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert resp.status_code == 504
    assert "no automatic retry" in resp.json()["detail"].lower()
    assert state["calls"] == 1
    assert FAKE_SECRET_KEY not in resp.text


@pytest.mark.parametrize("status_code", [401, 403])
def test_cloud_scan_auth_failure_redacts_secret(cleanup_outputs: None, status_code: int) -> None:
    provider, state = _make_mock_provider(
        lambda _req: httpx.Response(status_code, json={"message": f"bad key {FAKE_SECRET_KEY}"})
    )
    app.dependency_overrides[get_cloud_provider] = lambda: provider
    client = TestClient(app)

    resp = client.post(
        "/api/experiments/close-up-pothole-scan",
        files={"file": ("road.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert resp.status_code == 502
    assert f"HTTP {status_code}" in resp.json()["detail"]
    assert FAKE_SECRET_KEY not in resp.text
    assert state["calls"] == 1


def test_cloud_scan_rate_limit_returns_429(cleanup_outputs: None) -> None:
    provider, state = _make_mock_provider(lambda _req: httpx.Response(429, json={"message": "quota exceeded"}))
    app.dependency_overrides[get_cloud_provider] = lambda: provider
    client = TestClient(app)

    resp = client.post(
        "/api/experiments/close-up-pothole-scan",
        files={"file": ("road.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert resp.status_code == 429
    assert state["calls"] == 1


@pytest.mark.parametrize(
    "bad_body",
    [
        b"not-json-at-all",
        b"[]",
        b"{}",
        b'{"predictions": "not-a-list"}',
        b'{"predictions": [{"x": 10, "y": 10, "width": -5, "height": 10, "confidence": 0.5, "class": "pothole"}]}',
        b'{"predictions": [{"x": 10, "y": 10, "width": 20, "height": 20, "confidence": 1.4, "class": "pothole"}]}',
        b'{"predictions": [{"x": 10, "y": 10, "width": 20, "height": 20, "confidence": 0.5, "class": ""}]}',
    ],
)
def test_cloud_scan_unexpected_response_structure_returns_502(
    cleanup_outputs: None, bad_body: bytes
) -> None:
    provider, state = _make_mock_provider(
        lambda _req: httpx.Response(200, content=bad_body, headers={"content-type": "application/json"})
    )
    app.dependency_overrides[get_cloud_provider] = lambda: provider
    client = TestClient(app)

    resp = client.post(
        "/api/experiments/close-up-pothole-scan",
        files={"file": ("road.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert resp.status_code == 502
    assert state["calls"] == 1


def test_bbox_normalization_clamps_out_of_bounds_and_preserves_labels(cleanup_outputs: None) -> None:
    # Center-based boxes extending past edges of 300x200 image.
    payload = {
        "predictions": [
            {"x": 10.0, "y": 5.0, "width": 60.0, "height": 40.0, "confidence": 0.72, "class": "edge cracking", "class_id": 1},
            {"x": 295.0, "y": 195.0, "width": 80.0, "height": 50.0, "confidence": 0.61, "class": "rutting", "class_id": 5},
        ]
    }
    provider, _ = _make_mock_provider(lambda _req: httpx.Response(200, json=payload))
    app.dependency_overrides[get_cloud_provider] = lambda: provider
    client = TestClient(app)

    resp = client.post(
        "/api/experiments/close-up-pothole-scan",
        files={"file": ("bounds.jpg", _make_jpeg_bytes(300, 200), "image/jpeg")},
    )
    assert resp.status_code == 200
    dets = resp.json()["detections"]
    assert dets[0]["class_name"] == "edge cracking"
    assert dets[0]["bbox_xyxy"] == [0, 0, 40, 25]
    assert dets[1]["class_name"] == "rutting"
    assert dets[1]["bbox_xyxy"] == [255, 170, 300, 200]


def test_validate_roboflow_payload_rejects_boolean_class_id() -> None:
    with pytest.raises(CloudInvalidResponseError):
        validate_roboflow_payload(
            {
                "predictions": [
                    {
                        "x": 10.0,
                        "y": 10.0,
                        "width": 20.0,
                        "height": 20.0,
                        "confidence": 0.5,
                        "class": "pothole",
                        "class_id": True,
                    }
                ]
            }
        )


def test_cloud_and_local_pipelines_never_merge(cleanup_outputs: None) -> None:
    provider, state = _make_mock_provider(
        lambda _req: httpx.Response(
            200,
            json={
                "predictions": [
                    {"x": 100.0, "y": 100.0, "width": 80.0, "height": 60.0, "confidence": 0.9, "class": "pothole", "class_id": 4}
                ]
            },
        )
    )
    app.dependency_overrides[get_cloud_provider] = lambda: provider
    client = TestClient(app)

    with (
        patch("app.model_loader.model_manager.predict", side_effect=AssertionError("local model must not run")),
        patch("app.severity.calculate_priority", side_effect=AssertionError("severity engine must not run")),
    ):
        resp = client.post(
            "/api/experiments/close-up-pothole-scan",
            files={"file": ("isolated.jpg", _make_jpeg_bytes(320, 240), "image/jpeg")},
        )
    assert resp.status_code == 200
    assert state["calls"] == 1
    body = resp.json()
    assert "priority_score" not in body
    assert "overall_priority" not in body
    assert body["severity_status"] == "not_applied_experimental"
