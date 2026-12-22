"""Isolated FastAPI routes for optional experimental cloud-model inspection.

Never invokes the local YOLOv12s `model_manager` or production `severity.py`.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile

from .cloud_providers import (
    CloudDetectionProvider,
    CloudProviderError,
    get_cloud_provider,
)
from .cloud_schemas import CloudPredictionResponse, CloudStatusResponse
from .config import settings
from .preprocessing import ImageValidationError, validate_and_decode_image
from .schemas import ErrorResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/experiments", tags=["Experimental Cloud Inspection"])


@router.get(
    "/close-up-pothole-scan/status",
    response_model=CloudStatusResponse,
    summary="Check configuration status of experimental cloud pothole scan",
)
def close_up_pothole_scan_status(
    provider: CloudDetectionProvider = Depends(get_cloud_provider),
) -> CloudStatusResponse:
    """Return non-secret availability metadata without calling the external cloud API."""
    return CloudStatusResponse(**provider.status_payload())


@router.post(
    "/close-up-pothole-scan",
    response_model=CloudPredictionResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Empty or corrupted image upload"},
        413: {"model": ErrorResponse, "description": "Uploaded file exceeds size limit"},
        415: {"model": ErrorResponse, "description": "Unsupported image format"},
        429: {"model": ErrorResponse, "description": "Cloud API rate limit reached"},
        502: {"model": ErrorResponse, "description": "Cloud provider authentication or response error"},
        503: {"model": ErrorResponse, "description": "Cloud API key not configured"},
        504: {"model": ErrorResponse, "description": "Cloud provider timeout"},
    },
    summary="Run optional experimental cloud close-up pothole scan (Roboflow)",
)
async def run_close_up_pothole_scan(
    file: UploadFile = File(..., description="Road image file (JPG, JPEG, or PNG)."),
    conf: float | None = Query(
        default=None,
        ge=0.01,
        le=0.99,
        description="Optional confidence threshold override (default: 0.25).",
    ),
    iou: float | None = Query(
        default=None,
        ge=0.05,
        le=0.95,
        description="Optional NMS overlap/IoU threshold override (default: 0.45).",
    ),
    provider: CloudDetectionProvider = Depends(get_cloud_provider),
) -> CloudPredictionResponse:
    """Validate an uploaded photograph and perform one opt-in cloud inference request."""
    try:
        payload = await file.read(settings.max_upload_bytes + 1)
        if len(payload) > settings.max_upload_bytes:
            limit_mb = settings.max_upload_bytes / (1024 * 1024)
            raise ImageValidationError(
                f"Uploaded file exceeds the maximum allowed size of {limit_mb:.0f} MB.",
                status_code=413,
            )

        decoded = validate_and_decode_image(
            file_bytes=payload,
            filename=file.filename,
            content_type=file.content_type,
        )
    except ImageValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    finally:
        await file.close()

    try:
        result = provider.predict(decoded_image=decoded, conf=conf, iou=iou)
    except CloudProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Experimental cloud scan failed unexpectedly for '%s': %s", decoded.filename, type(exc).__name__)
        raise HTTPException(
            status_code=500,
            detail="Experimental cloud scan failed unexpectedly.",
        ) from exc

    return CloudPredictionResponse(**result)
