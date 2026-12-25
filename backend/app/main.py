"""FastAPI application entrypoint for RoadVision backend."""

from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager
from typing import AsyncIterator, Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from .config import MODEL_VARIANTS, V1_MODEL_VARIANT, V2_MODEL_VARIANT, settings
from .detector import detect_road_damage
from .experimental_routes import router as experimental_router
from .inspection_routes import router as inspection_router
from .inspection_service import InspectionService, get_inspection_service
from .model_loader import ModelNotReadyError, model_manager
from .preprocessing import (
    ImageValidationError,
    validate_and_decode_image,
    validate_and_normalize_location,
)
from .schemas import CompareResponse, ErrorResponse, HealthResponse, PredictionResponse

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize SQLite Schema v2 and load dual-local YOLO models once at startup."""
    get_inspection_service().db.initialize()
    model_manager.load()
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Road Damage Detection & Severity Prioritization backend powered by "
        "dual local YOLO checkpoints (`v1_dashcam` YOLOv12s + `v2_closeup` YOLO11s)."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# Optional, isolated experimental cloud-inspection routes (Phase 5B).
app.include_router(experimental_router)

# Unified persistent inspection history, detections, geo, overview & reports.
app.include_router(inspection_router)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    """Prevent leaking internal tracebacks or filesystem paths on unexpected failures."""
    logger.exception("Unhandled server exception: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected server error occurred while processing the request."},
    )


@app.get(
    "/api/health",
    response_model=HealthResponse,
    summary="Check API and dual-local AI model readiness",
)
def health_check() -> HealthResponse:
    """Return service status, default model fields, and per-variant `models` availability map."""
    return HealthResponse(**model_manager.health_payload())


def _resolve_model_variant(form_variant: Optional[str], query_variant: Optional[str]) -> str:
    raw = (form_variant or query_variant or V1_MODEL_VARIANT).strip()
    if raw not in MODEL_VARIANTS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid model_variant '{raw}'. Allowed values: {', '.join(MODEL_VARIANTS)}.",
        )
    return raw


@app.post(
    "/api/predict",
    response_model=PredictionResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Empty, corrupted, or invalid parameters"},
        413: {"model": ErrorResponse, "description": "Uploaded file exceeds size limit"},
        415: {"model": ErrorResponse, "description": "Unsupported image format"},
        500: {"model": ErrorResponse, "description": "Inference processing error"},
        503: {"model": ErrorResponse, "description": "Requested model unavailable"},
    },
    summary="Detect road damage and compute severity v2 priority using local YOLO",
)
async def predict_road_damage(
    request: Request,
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
        description="Optional NMS IoU threshold override (default: 0.45).",
    ),
    imgsz: int | None = Query(
        default=None,
        ge=320,
        le=1280,
        description="Optional inference image size override (default: 640).",
    ),
    model_variant: Optional[str] = Form(
        default=None,
        description="Optional local model variant (`v1_dashcam` default or `v2_closeup`). Also accepted as query param.",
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
    inspection_service: InspectionService = Depends(get_inspection_service),
) -> PredictionResponse:
    """Validate upload, run selected local YOLO variant off the event loop, and persist result."""
    t_wall_start = time.perf_counter()
    selected_variant = _resolve_model_variant(
        model_variant, request.query_params.get("model_variant")
    )

    if not model_manager.is_variant_available(selected_variant):
        raise HTTPException(
            status_code=503,
            detail=f"AI detection model '{selected_variant}' is currently unavailable. Check /api/health for status.",
        )

    try:
        # Read at most max_upload_bytes + 1 to detect oversized files without unbounded buffering.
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
        prediction = await run_in_threadpool(
            detect_road_damage,
            manager=model_manager,
            decoded_image=decoded,
            conf=conf,
            iou=iou,
            imgsz=imgsz,
            variant=selected_variant,
            render_annotated=True,
        )
    except ModelNotReadyError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Inference failed [%s] for '%s': %s", selected_variant, decoded.filename, exc)
        raise HTTPException(
            status_code=500,
            detail="Model inference failed while analyzing the uploaded image.",
        ) from exc

    try:
        annotated_bytes = prediction.pop("annotated_bytes") or b""
        saved = await run_in_threadpool(
            inspection_service.save_local_inspection,
            decoded_image=decoded,
            original_bytes=payload,
            annotated_bytes=annotated_bytes,
            prediction=prediction,
            conf=settings.default_conf if conf is None else float(conf),
            iou=settings.default_iou if iou is None else float(iou),
            inference_time_ms=prediction["inference_time_ms"],
            wall_time_start=t_wall_start,
            inspection_mode=prediction["inspection_mode"],
            model_id=prediction["model_id"],
            model_name=prediction["model_name"],
            model_version=prediction["model_version"],
            latitude=final_lat,
            longitude=final_lon,
            location_name=clean_loc_name,
        )
        prediction["inspection_id"] = saved["id"]
        prediction["original_image_url"] = saved["original_image_url"]
        prediction["annotated_image_url"] = saved["annotated_image_url"]
        prediction["persistent_annotated_image_url"] = saved["annotated_image_url"]
        prediction["report_url"] = saved["report_url"]
        prediction["wall_time_ms"] = saved["wall_time_ms"]
        prediction["latitude"] = saved["latitude"]
        prediction["longitude"] = saved["longitude"]
        prediction["location_name"] = saved["location_name"]
    except Exception as exc:
        logger.exception("Failed to persist local inspection for '%s': %s", decoded.filename, exc)
        raise HTTPException(
            status_code=500,
            detail="Inference succeeded, but saving the inspection record failed.",
        ) from exc

    return PredictionResponse(**prediction)


@app.post(
    "/api/predict/compare",
    response_model=CompareResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Empty or corrupted image upload"},
        413: {"model": ErrorResponse, "description": "Uploaded file exceeds size limit"},
        415: {"model": ErrorResponse, "description": "Unsupported image format"},
        500: {"model": ErrorResponse, "description": "Inference processing error"},
        503: {"model": ErrorResponse, "description": "One or both local models unavailable"},
    },
    summary="Stateless live A/B comparison across v1_dashcam and v2_closeup (no DB writes)",
)
async def compare_local_models(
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
        description="Optional NMS IoU threshold override (default: 0.45).",
    ),
    imgsz: int | None = Query(
        default=None,
        ge=320,
        le=1280,
        description="Optional inference image size override (default: 640).",
    ),
) -> CompareResponse:
    """Run BOTH local YOLO models sequentially under the GPU lock with zero SQLite mutation."""
    t_start = time.perf_counter()
    missing = [v for v in (V1_MODEL_VARIANT, V2_MODEL_VARIANT) if not model_manager.is_variant_available(v)]
    if missing:
        raise HTTPException(
            status_code=503,
            detail=f"Dual-model compare unavailable; unloaded variant(s): {', '.join(missing)}.",
        )

    eff_conf = settings.default_conf if conf is None else float(conf)
    eff_iou = settings.default_iou if iou is None else float(iou)
    eff_imgsz = settings.default_imgsz if imgsz is None else int(imgsz)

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
    except ImageValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    finally:
        await file.close()

    try:
        res_v1 = await run_in_threadpool(
            detect_road_damage,
            manager=model_manager,
            decoded_image=decoded,
            conf=eff_conf,
            iou=eff_iou,
            imgsz=eff_imgsz,
            variant=V1_MODEL_VARIANT,
            render_annotated=False,
        )
        res_v2 = await run_in_threadpool(
            detect_road_damage,
            manager=model_manager,
            decoded_image=decoded,
            conf=eff_conf,
            iou=eff_iou,
            imgsz=eff_imgsz,
            variant=V2_MODEL_VARIANT,
            render_annotated=False,
        )
    except ModelNotReadyError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Dual-model compare failed for '%s': %s", decoded.filename, exc)
        raise HTTPException(
            status_code=500,
            detail="Dual-model comparison failed while analyzing the uploaded image.",
        ) from exc

    def _pack(res: dict) -> dict:
        return {
            "model_id": res["model_id"],
            "model_name": res["model_name"],
            "model_version": res["model_version"],
            "total_detections": res["total_detections"],
            "detections": res["detections"],
            "severity": {
                "priority_score": res["priority_score"],
                "overall_priority": res["overall_priority"],
                "raw_weighted_score": res["raw_weighted_score"],
                "formula_version": res["formula_version"],
                "severity_status": "assessed_prototype",
            },
            "inference_time_ms": res["inference_time_ms"],
        }

    total_wall_ms = round((time.perf_counter() - t_start) * 1000.0, 2)
    return CompareResponse(
        image_name=decoded.filename,
        image_width=decoded.width,
        image_height=decoded.height,
        confidence_threshold=eff_conf,
        iou_threshold=eff_iou,
        image_size=eff_imgsz,
        results={
            V1_MODEL_VARIANT: _pack(res_v1),
            V2_MODEL_VARIANT: _pack(res_v2),
        },
        total_wall_time_ms=total_wall_ms,
    )
