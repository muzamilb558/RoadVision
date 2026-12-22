"""FastAPI application entrypoint for RoadVision Phase 2 backend."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import settings
from .detector import detect_road_damage
from .experimental_routes import router as experimental_router
from .model_loader import ModelNotReadyError, model_manager
from .preprocessing import ImageValidationError, validate_and_decode_image
from .schemas import ErrorResponse, HealthResponse, PredictionResponse

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Ensure output directory exists and load the YOLO model once at startup."""
    settings.output_dir.mkdir(parents=True, exist_ok=True)
    model_manager.load()
    yield


# Ensure directory exists before StaticFiles mount is instantiated.
settings.output_dir.mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Road Damage Detection & Severity Prioritization backend powered by the "
        "verified local YOLOv12s (RDD2022) checkpoint."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

# Safely serve generated annotated images under /outputs/<filename>.
app.mount(
    settings.output_url_prefix,
    StaticFiles(directory=str(settings.output_dir)),
    name="outputs",
)

# Optional, isolated experimental cloud-inspection routes (Phase 5B).
app.include_router(experimental_router)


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
    summary="Check API and AI model readiness",
)
def health_check() -> HealthResponse:
    """Return service status, model identifier, selected device, and model availability."""
    return HealthResponse(**model_manager.health_payload())


@app.post(
    "/api/predict",
    response_model=PredictionResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Empty or corrupted image upload"},
        413: {"model": ErrorResponse, "description": "Uploaded file exceeds size limit"},
        415: {"model": ErrorResponse, "description": "Unsupported image format"},
        500: {"model": ErrorResponse, "description": "Inference processing error"},
        503: {"model": ErrorResponse, "description": "Model unavailable"},
    },
    summary="Detect road damage and compute prototype severity priority",
)
async def predict_road_damage(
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
) -> PredictionResponse:
    """Validate an uploaded road photograph, run real YOLOv12s inference, and return detections."""
    if not model_manager.is_available:
        raise HTTPException(
            status_code=503,
            detail="AI detection model is currently unavailable. Check /api/health for status.",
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
        prediction = detect_road_damage(
            manager=model_manager,
            decoded_image=decoded,
            conf=conf,
            iou=iou,
            imgsz=imgsz,
        )
    except ModelNotReadyError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Inference failed for '%s': %s", decoded.filename, exc)
        raise HTTPException(
            status_code=500,
            detail="Model inference failed while analyzing the uploaded image.",
        ) from exc

    return PredictionResponse(**prediction)
