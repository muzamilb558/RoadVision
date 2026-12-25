"""Isolated FastAPI routes for optional experimental cloud-model inspection.

Never invokes local YOLO `model_manager` or production `severity.py`.
"""

from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from starlette.concurrency import run_in_threadpool

from .cloud_providers import (
    CloudDetectionProvider,
    CloudProviderError,
    get_cloud_provider,
)
from .cloud_schemas import CloudPredictionResponse, CloudStatusResponse
from .config import settings
from .inspection_service import InspectionService, get_inspection_service
from .preprocessing import (
    ImageValidationError,
    validate_and_decode_image,
    validate_and_normalize_location,
)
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
        400: {"model": ErrorResponse, "description": "Empty, corrupted, or invalid location metadata"},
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
    consent_timestamp: Optional[str] = Form(
        default=None,
        description="Optional UTC ISO-8601 timestamp when explicit upload consent was acknowledged.",
    ),
    location_name: Optional[str] = Form(
        default=None,
        description="Optional human-readable location label (max 120 chars).",
    ),
    latitude: Optional[float] = Form(
        default=None,
        description="Optional latitude in [-90, 90] (falls back to EXIF GPS if omitted).",
    ),
    longitude: Optional[float] = Form(
        default=None,
        description="Optional longitude in [-180, 180] (falls back to EXIF GPS if omitted).",
    ),
    provider: CloudDetectionProvider = Depends(get_cloud_provider),
    inspection_service: InspectionService = Depends(get_inspection_service),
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

        decoded = await run_in_threadpool(
            validate_and_decode_image,
            file_bytes=payload,
            filename=file.filename,
            content_type=file.content_type,
        )
        clean_loc_name, final_lat, final_lon = validate_and_normalize_location(
            location_name=location_name,
            latitude=latitude,
            longitude=longitude,
            exif_latitude=decoded.latitude,
            exif_longitude=decoded.longitude,
        )
    except ImageValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    finally:
        await file.close()

    try:
        result = await run_in_threadpool(
            provider.predict,
            decoded_image=decoded,
            conf=conf,
            iou=iou,
        )
    except CloudProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "Experimental cloud scan failed unexpectedly for '%s': %s",
            decoded.filename,
            type(exc).__name__,
        )
        raise HTTPException(
            status_code=500,
            detail="Experimental cloud scan failed unexpectedly.",
        ) from exc

    try:
        annotated_bytes = result.pop("annotated_bytes", b"")
        saved = await run_in_threadpool(
            inspection_service.save_cloud_inspection,
            decoded_image=decoded,
            original_bytes=payload,
            annotated_bytes=annotated_bytes,
            cloud_result=result,
            cloud_consent_timestamp=consent_timestamp,
            latitude=final_lat,
            longitude=final_lon,
            location_name=clean_loc_name,
        )
        result["inspection_id"] = saved["id"]
        result["original_image_url"] = saved["original_image_url"]
        result["annotated_image_url"] = saved["annotated_image_url"]
        result["persistent_annotated_image_url"] = saved["annotated_image_url"]
        result["report_url"] = saved["report_url"]
        result["cloud_consent_timestamp"] = saved["cloud_consent_timestamp"]
        result["latitude"] = saved["latitude"]
        result["longitude"] = saved["longitude"]
        result["location_name"] = saved["location_name"]
    except Exception as exc:
        logger.exception(
            "Failed to persist cloud inspection for '%s': %s",
            decoded.filename,
            type(exc).__name__,
        )
        raise HTTPException(
            status_code=500,
            detail="Cloud inference succeeded, but saving the inspection record failed.",
        ) from exc

    return CloudPredictionResponse(**result)
