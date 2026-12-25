"""FastAPI routes for unified persistent inspection history, detections, overview & reports."""

from __future__ import annotations

import json
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse, JSONResponse, Response

from .inspection_schemas import (
    DeleteInspectionResponse,
    DetectionListResponse,
    GeoInspectionListResponse,
    InspectionListResponse,
    OverviewSummaryResponse,
    UnifiedInspectionDetail,
)
from .inspection_service import (
    InspectionService,
    get_inspection_service,
    validate_inspection_id,
)
from .schemas import ErrorResponse

router = APIRouter(prefix="/api", tags=["Unified Inspection History"])


def _safe_uuid_or_400(inspection_id: str) -> str:
    try:
        return validate_inspection_id(inspection_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get(
    "/overview/summary",
    response_model=OverviewSummaryResponse,
    summary="Get unified overview statistics across local and cloud models",
)
def get_overview_summary(
    service: InspectionService = Depends(get_inspection_service),
) -> OverviewSummaryResponse:
    return OverviewSummaryResponse(**service.repo.get_overview_summary())


@router.get(
    "/detections",
    response_model=DetectionListResponse,
    summary="List persisted detections across both local and cloud models with filters",
)
def list_detections(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    model_id: Optional[str] = Query(default=None),
    inspection_mode: Optional[Literal["standard", "local_closeup", "experimental_cloud"]] = Query(default=None),
    class_name: Optional[str] = Query(default=None),
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    min_conf: Optional[float] = Query(default=None, ge=0.0, le=1.0),
    search: Optional[str] = Query(default=None),
    service: InspectionService = Depends(get_inspection_service),
) -> DetectionListResponse:
    return DetectionListResponse(
        **service.repo.list_detections(
            page=page,
            page_size=page_size,
            model_id=model_id,
            inspection_mode=inspection_mode,
            class_name=class_name,
            date_from=date_from,
            date_to=date_to,
            min_conf=min_conf,
            search=search,
        )
    )


@router.get(
    "/inspections",
    response_model=InspectionListResponse,
    summary="List persisted inspection history across both models",
)
def list_inspections(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    model_id: Optional[str] = Query(default=None),
    inspection_mode: Optional[Literal["standard", "local_closeup", "experimental_cloud"]] = Query(default=None),
    model_provider: Optional[str] = Query(default=None),
    status: Optional[Literal["completed", "failed"]] = Query(default=None),
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    sort: Literal["newest", "oldest"] = Query(default="newest"),
    service: InspectionService = Depends(get_inspection_service),
) -> InspectionListResponse:
    return InspectionListResponse(
        **service.repo.list_inspections(
            page=page,
            page_size=page_size,
            model_id=model_id,
            inspection_mode=inspection_mode,
            model_provider=model_provider,
            status=status,
            date_from=date_from,
            date_to=date_to,
            search=search,
            sort=sort,
        )
    )


@router.get(
    "/inspections/export.csv",
    summary="Export filtered combined inspection history CSV",
)
def export_inspections_csv(
    model_id: Optional[str] = Query(default=None),
    inspection_mode: Optional[Literal["standard", "local_closeup", "experimental_cloud"]] = Query(default=None),
    model_provider: Optional[str] = Query(default=None),
    status: Optional[Literal["completed", "failed"]] = Query(default=None),
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    service: InspectionService = Depends(get_inspection_service),
) -> Response:
    csv_text, filename = service.export_combined_csv(
        model_id=model_id,
        inspection_mode=inspection_mode,
        model_provider=model_provider,
        status=status,
        date_from=date_from,
        date_to=date_to,
        search=search,
    )
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get(
    "/inspections/geo",
    response_model=GeoInspectionListResponse,
    summary="List all geolocated inspections for the GIS map",
)
def list_geo_inspections(
    service: InspectionService = Depends(get_inspection_service),
) -> GeoInspectionListResponse:
    items = service.repo.list_geo_inspections()
    return GeoInspectionListResponse(items=items, total=len(items))


@router.get(
    "/inspections/{inspection_id}",
    response_model=UnifiedInspectionDetail,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid inspection ID"},
        404: {"model": ErrorResponse, "description": "Inspection not found"},
    },
    summary="Retrieve full inspection details and detections",
)
def get_inspection(
    inspection_id: str,
    service: InspectionService = Depends(get_inspection_service),
) -> UnifiedInspectionDetail:
    safe_id = _safe_uuid_or_400(inspection_id)
    detail = service.repo.get_inspection(safe_id)
    if detail is None:
        raise HTTPException(status_code=404, detail="Inspection record not found.")
    return UnifiedInspectionDetail(**detail)


@router.get(
    "/inspections/{inspection_id}/original-image",
    responses={
        400: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
    },
    summary="Serve stored original image for an inspection",
)
def get_original_image(
    inspection_id: str,
    service: InspectionService = Depends(get_inspection_service),
) -> FileResponse:
    safe_id = _safe_uuid_or_400(inspection_id)
    found = service.get_image_file(safe_id, "original")
    if found is None:
        raise HTTPException(status_code=404, detail="Original inspection image not found.")
    path, mime = found
    return FileResponse(path=str(path), media_type=mime)


@router.get(
    "/inspections/{inspection_id}/annotated-image",
    responses={
        400: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
    },
    summary="Serve stored annotated image for an inspection",
)
def get_annotated_image(
    inspection_id: str,
    service: InspectionService = Depends(get_inspection_service),
) -> FileResponse:
    safe_id = _safe_uuid_or_400(inspection_id)
    found = service.get_image_file(safe_id, "annotated")
    if found is None:
        raise HTTPException(status_code=404, detail="Annotated inspection image not found.")
    path, mime = found
    return FileResponse(path=str(path), media_type=mime)


@router.get(
    "/inspections/{inspection_id}/report",
    responses={
        400: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
    },
    summary="Retrieve inspection report in JSON or downloadable CSV format",
)
def get_inspection_report(
    inspection_id: str,
    format: Literal["json", "csv"] = Query(default="json"),
    download: bool = Query(default=False),
    service: InspectionService = Depends(get_inspection_service),
) -> Response:
    safe_id = _safe_uuid_or_400(inspection_id)
    if format == "csv":
        result = service.export_single_csv(safe_id)
        if result is None:
            raise HTTPException(status_code=404, detail="Inspection record not found.")
        csv_text, filename = result
        return Response(
            content=csv_text,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    report = service.build_report_dict(safe_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Inspection record not found.")
    if download:
        return Response(
            content=json.dumps(report, indent=2),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="roadvision_report_{safe_id[:8]}.json"'},
        )
    return JSONResponse(content=report)


@router.delete(
    "/inspections/{inspection_id}",
    response_model=DeleteInspectionResponse,
    responses={
        400: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
    },
    summary="Delete an inspection, its detections, and its stored image files",
)
def delete_inspection(
    inspection_id: str,
    service: InspectionService = Depends(get_inspection_service),
) -> DeleteInspectionResponse:
    safe_id = _safe_uuid_or_400(inspection_id)
    deleted = service.delete_inspection(safe_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Inspection record not found.")
    return DeleteInspectionResponse(deleted=True, id=safe_id)
