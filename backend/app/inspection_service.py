"""Unified persistence service coordinating disk media storage & SQLite transactions.

Key invariants:
- Never mixes local YOLOv12s and cloud Road Damage DET predictions or taxonomies.
- Cloud inspections ALWAYS persist `severity_status='not_assessed_experimental'`,
  `priority_score=None`, `priority_label=None`, and `normalized_class_name=None`.
- Local filesystem paths are NEVER returned in API responses.
- Any I/O or DB failure cleans up the entire `<inspections_dir>/<uuid>/` directory.
"""

from __future__ import annotations

import csv
import io
import re
import shutil
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .cloud_config import CLOUD_MODEL_ID, CLOUD_PROVIDER_ID
from .config import MODEL_ARCHITECTURE, MODEL_ID
from .database import DatabaseManager, StorageConfig, utc_now_iso
from .inspection_repository import InspectionRepository
from .preprocessing import DecodedImage

_UUID_PATTERN = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.IGNORECASE,
)

_FORMAT_TO_EXT = {"JPEG": ".jpg", "JPG": ".jpg", "PNG": ".png"}
_FORMAT_TO_MIME = {"JPEG": "image/jpeg", "JPG": "image/jpeg", "PNG": "image/png"}


def validate_inspection_id(inspection_id: str) -> str:
    """Reject non-UUID identifiers immediately to prevent path traversal or injection."""
    cleaned = inspection_id.strip()
    if not _UUID_PATTERN.match(cleaned):
        raise ValueError("Invalid inspection ID format. Expected a UUID.")
    return cleaned.lower()


def _sanitize_csv_cell(value: Any) -> str:
    raw = "" if value is None else str(value)
    if raw and raw[0] in ("=", "+", "-", "@", "\t", "\r"):
        raw = f"'{raw}"
    return raw


def _parse_or_default_utc_iso(raw: Optional[str]) -> str:
    if not raw or not raw.strip():
        return utc_now_iso()
    cleaned = raw.strip()
    try:
        dt = datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    except ValueError:
        return utc_now_iso()


def _safe_filename_basename(filename: str) -> str:
    base = Path(filename or "upload.jpg").name
    return base[:200] if base else "upload.jpg"


class InspectionService:
    """High-level facade persisting local and cloud inspections atomically."""

    def __init__(self, config: StorageConfig | None = None) -> None:
        self.config = config or StorageConfig()
        self.db = DatabaseManager(self.config)
        self.repo = InspectionRepository(self.db)
        self.db.initialize()

    def _resolve_safe_media_path(self, relative_path: str) -> Path:
        root = self.config.inspections_dir.resolve()
        candidate = (root / relative_path).resolve()
        if root not in candidate.parents:
            raise PermissionError("Resolved inspection media path escapes storage root.")
        return candidate

    def _write_media_files(
        self,
        inspection_id: str,
        original_bytes: bytes,
        original_format: str,
        annotated_bytes: bytes,
    ) -> Tuple[str, str, str]:
        ext = _FORMAT_TO_EXT.get(original_format.upper(), ".jpg")
        mime = _FORMAT_TO_MIME.get(original_format.upper(), "image/jpeg")

        inspection_dir = (self.config.inspections_dir / inspection_id).resolve()
        root = self.config.inspections_dir.resolve()
        if root not in inspection_dir.parents:
            raise PermissionError("Resolved inspection directory escapes storage root.")

        inspection_dir.mkdir(parents=True, exist_ok=True)
        orig_rel = f"{inspection_id}/original{ext}"
        ann_rel = f"{inspection_id}/annotated.jpg"

        (inspection_dir / f"original{ext}").write_bytes(original_bytes)
        (inspection_dir / "annotated.jpg").write_bytes(annotated_bytes)
        return orig_rel, ann_rel, mime

    def _cleanup_inspection_dir(self, inspection_id: str) -> None:
        try:
            root = self.config.inspections_dir.resolve()
            target = (root / inspection_id).resolve()
            if root in target.parents and target.exists():
                shutil.rmtree(target, ignore_errors=True)
        except Exception:
            pass

    def save_local_inspection(
        self,
        *,
        decoded_image: DecodedImage,
        original_bytes: bytes,
        annotated_bytes: bytes,
        prediction: Dict[str, Any],
        conf: float,
        iou: float,
        inference_time_ms: float | None = None,
        wall_time_ms: float | None = None,
        wall_time_start: float | None = None,
        inspection_mode: str = "standard",
        model_id: str = MODEL_ID,
        model_name: str = "YOLOv12s RDD2022",
        model_version: str = MODEL_ARCHITECTURE,
        latitude: float | None = None,
        longitude: float | None = None,
        location_name: str | None = None,
    ) -> Dict[str, Any]:
        """Persist a completed local YOLO inspection (`standard` or `local_closeup`) and severity v2."""
        inspection_id = str(uuid.uuid4())
        now = utc_now_iso()

        try:
            orig_rel, ann_rel, orig_mime = self._write_media_files(
                inspection_id=inspection_id,
                original_bytes=original_bytes,
                original_format=decoded_image.image_format,
                annotated_bytes=annotated_bytes,
            )

            eff_inf_ms = (
                round(float(inference_time_ms), 2) if inference_time_ms is not None else None
            )
            if wall_time_ms is not None:
                eff_wall_ms: float | None = round(float(wall_time_ms), 2)
            elif wall_time_start is not None:
                elapsed_ms = round((time.perf_counter() - wall_time_start) * 1000.0, 2)
                eff_wall_ms = max(eff_inf_ms or 0.0, elapsed_ms)
            else:
                eff_wall_ms = eff_inf_ms

            inspection_row = {
                "id": inspection_id,
                "created_at": now,
                "updated_at": now,
                "status": "completed",
                "model_provider": "local_yolo",
                "model_id": model_id,
                "model_name": model_name,
                "model_version": model_version,
                "inspection_mode": inspection_mode,
                "original_filename": _safe_filename_basename(decoded_image.filename),
                "original_content_type": orig_mime,
                "image_width": int(prediction["image_width"]),
                "image_height": int(prediction["image_height"]),
                "total_detections": int(prediction["total_detections"]),
                "inference_time_ms": eff_inf_ms,
                "wall_time_ms": eff_wall_ms,
                "confidence_threshold": float(conf),
                "iou_threshold": float(iou),
                "original_image_path": orig_rel,
                "annotated_image_path": ann_rel,
                "severity_status": "assessed_prototype",
                "priority_score": int(prediction["priority_score"]),
                "priority_label": str(prediction["overall_priority"]),
                "cloud_consent_timestamp": None,
                "warning_text": (
                    "Prototype visual-risk heuristic — not a certified civil-engineering assessment."
                ),
                "latitude": latitude,
                "longitude": longitude,
                "location_name": location_name,
            }

            detection_rows: List[Dict[str, Any]] = []
            for det in prediction.get("detections", []):
                x1, y1, x2, y2 = det["bbox_xyxy"]
                detection_rows.append(
                    {
                        "id": str(uuid.uuid4()),
                        "inspection_id": inspection_id,
                        "original_class_id": int(det["class_index"]),
                        "original_class_name": str(det["class_code"]),
                        "display_class_name": str(det["class_name"]),
                        "normalized_class_name": str(det["class_name"]),
                        "confidence": float(det["confidence"]),
                        "bbox_x1": int(x1),
                        "bbox_y1": int(y1),
                        "bbox_x2": int(x2),
                        "bbox_y2": int(y2),
                        "severity_level": str(det["severity"]),
                        "priority_weight": int(det["priority_weight"]),
                    }
                )

            self.repo.create_inspection(inspection_row, detection_rows)
        except Exception:
            self._cleanup_inspection_dir(inspection_id)
            raise

        saved = self.repo.get_inspection(inspection_id)
        if saved is None:
            raise RuntimeError("Persisted local inspection could not be reloaded.")
        return saved

    def save_cloud_inspection(
        self,
        *,
        decoded_image: DecodedImage,
        original_bytes: bytes,
        annotated_bytes: bytes,
        cloud_result: Dict[str, Any],
        cloud_consent_timestamp: Optional[str] = None,
        latitude: float | None = None,
        longitude: float | None = None,
        location_name: str | None = None,
    ) -> Dict[str, Any]:
        """Persist a completed experimental cloud scan WITHOUT assigning local severity."""
        inspection_id = str(uuid.uuid4())
        now = utc_now_iso()
        consent_iso = _parse_or_default_utc_iso(cloud_consent_timestamp)

        try:
            orig_rel, ann_rel, orig_mime = self._write_media_files(
                inspection_id=inspection_id,
                original_bytes=original_bytes,
                original_format=decoded_image.image_format,
                annotated_bytes=annotated_bytes,
            )

            inspection_row = {
                "id": inspection_id,
                "created_at": now,
                "updated_at": now,
                "status": "completed",
                "model_provider": str(cloud_result.get("provider") or CLOUD_PROVIDER_ID),
                "model_id": str(cloud_result.get("model_id") or CLOUD_MODEL_ID),
                "model_name": str(cloud_result.get("model_name") or "Road Damage DET"),
                "model_version": str(cloud_result.get("model_architecture") or "YOLOv8n"),
                "inspection_mode": "experimental_cloud",
                "original_filename": _safe_filename_basename(decoded_image.filename),
                "original_content_type": orig_mime,
                "image_width": int(cloud_result["image_width"]),
                "image_height": int(cloud_result["image_height"]),
                "total_detections": int(cloud_result["total_detections"]),
                "inference_time_ms": float(cloud_result["inference_time_ms"])
                if cloud_result.get("inference_time_ms") is not None
                else None,
                "wall_time_ms": float(cloud_result["wall_time_ms"])
                if cloud_result.get("wall_time_ms") is not None
                else None,
                "confidence_threshold": float(cloud_result["confidence_threshold"]),
                "iou_threshold": float(cloud_result["iou_threshold"]),
                "original_image_path": orig_rel,
                "annotated_image_path": ann_rel,
                "severity_status": "not_assessed_experimental",
                # STRICT: never compute or fabricate local severity scores for unvalidated cloud classes.
                "priority_score": None,
                "priority_label": None,
                "cloud_consent_timestamp": consent_iso,
                "warning_text": str(cloud_result.get("warning") or ""),
                "latitude": latitude,
                "longitude": longitude,
                "location_name": location_name,
            }

            detection_rows: List[Dict[str, Any]] = []
            for det in cloud_result.get("detections", []):
                x1, y1, x2, y2 = det["bbox_xyxy"]
                raw_label = str(det["class_name"])
                detection_rows.append(
                    {
                        "id": str(uuid.uuid4()),
                        "inspection_id": inspection_id,
                        "original_class_id": det.get("class_id"),
                        "original_class_name": raw_label,
                        "display_class_name": raw_label,
                        # STRICT: do not invent normalized RDD2022 mappings for cloud labels.
                        "normalized_class_name": None,
                        "confidence": float(det["confidence"]),
                        "bbox_x1": int(x1),
                        "bbox_y1": int(y1),
                        "bbox_x2": int(x2),
                        "bbox_y2": int(y2),
                        "severity_level": None,
                        "priority_weight": None,
                    }
                )

            self.repo.create_inspection(inspection_row, detection_rows)
        except Exception:
            self._cleanup_inspection_dir(inspection_id)
            raise

        saved = self.repo.get_inspection(inspection_id)
        if saved is None:
            raise RuntimeError("Persisted cloud inspection could not be reloaded.")
        return saved

    def get_image_file(self, inspection_id: str, kind: str) -> Optional[Tuple[Path, str]]:
        """Validate UUID + storage containment and return `(abs_path, mime_type)` if present."""
        safe_id = validate_inspection_id(inspection_id)
        meta = self.repo.get_image_metadata(safe_id, kind)
        if meta is None:
            return None
        rel_path, mime = meta
        abs_path = self._resolve_safe_media_path(rel_path)
        if not abs_path.is_file():
            return None
        return abs_path, mime

    def delete_inspection(self, inspection_id: str) -> bool:
        """Delete inspection DB record (cascading detections) and remove stored media directory."""
        safe_id = validate_inspection_id(inspection_id)
        deleted, _ = self.repo.delete_inspection(safe_id)
        if not deleted:
            return False
        self._cleanup_inspection_dir(safe_id)
        return True

    def build_report_dict(self, inspection_id: str) -> Optional[Dict[str, Any]]:
        safe_id = validate_inspection_id(inspection_id)
        detail = self.repo.get_inspection(safe_id)
        if detail is None:
            return None
        return {
            "report_generated_at": utc_now_iso(),
            "report_version": "1.0",
            "pdf_export_available": False,
            "pdf_export_note": "No PDF library (e.g., reportlab/fpdf2) is installed in the backend environment; use CSV or JSON export.",
            "inspection": detail,
        }

    def export_single_csv(self, inspection_id: str) -> Optional[Tuple[str, str]]:
        """Return `(csv_text, download_filename)` preserving exact model labels & unassessed cloud status."""
        safe_id = validate_inspection_id(inspection_id)
        detail = self.repo.get_inspection(safe_id)
        if detail is None:
            return None

        is_cloud = detail["severity_status"] == "not_assessed_experimental"
        buf = io.StringIO()
        writer = csv.writer(buf, lineterminator="\r\n")
        writer.writerow(
            [
                "Inspection ID",
                "Timestamp (UTC)",
                "Inspection Mode",
                "Model Provider",
                "Model Name",
                "Model ID",
                "Model Version",
                "Image Filename",
                "Image Width (px)",
                "Image Height (px)",
                "Detection #",
                "Original Class ID",
                "Original Class Name",
                "Display Class Name",
                "Confidence",
                "BBox X1",
                "BBox Y1",
                "BBox X2",
                "BBox Y2",
                "Severity Status",
                "Detection Severity",
                "Priority Weight",
                "Overall Priority Score",
                "Overall Priority Label",
                "Inference Time (ms)",
                "Wall Time (ms)",
                "Location Name",
                "Latitude",
                "Longitude",
                "Warning",
            ]
        )

        sev_status_label = "Not Assessed (Experimental)" if is_cloud else "Assessed (Prototype)"
        priority_score_cell = "" if is_cloud or detail["priority_score"] is None else detail["priority_score"]
        priority_label_cell = "Not Assessed" if is_cloud else (detail["priority_label"] or "")
        location_cell = detail.get("location_name") or ""
        lat_cell = "" if detail.get("latitude") is None else f"{detail['latitude']:.6f}"
        lon_cell = "" if detail.get("longitude") is None else f"{detail['longitude']:.6f}"

        dets = detail["detections"]
        if dets:
            for idx, d in enumerate(dets, start=1):
                writer.writerow(
                    [
                        _sanitize_csv_cell(v)
                        for v in [
                            detail["id"],
                            detail["created_at"],
                            detail["inspection_mode"],
                            detail["model_provider"],
                            detail["model_name"],
                            detail["model_id"],
                            detail["model_version"],
                            detail["original_filename"],
                            detail["image_width"],
                            detail["image_height"],
                            idx,
                            d["original_class_id"] if d["original_class_id"] is not None else "",
                            d["original_class_name"],
                            d["display_class_name"],
                            f"{d['confidence']:.4f}",
                            d["bbox_xyxy"][0],
                            d["bbox_xyxy"][1],
                            d["bbox_xyxy"][2],
                            d["bbox_xyxy"][3],
                            sev_status_label,
                            "Not Assessed" if is_cloud else (d["severity_level"] or ""),
                            "" if is_cloud or d["priority_weight"] is None else d["priority_weight"],
                            priority_score_cell,
                            priority_label_cell,
                            f"{detail['inference_time_ms']:.2f}" if detail["inference_time_ms"] is not None else "",
                            f"{detail['wall_time_ms']:.2f}" if detail["wall_time_ms"] is not None else "",
                            location_cell,
                            lat_cell,
                            lon_cell,
                            detail["warning_text"] or "",
                        ]
                    ]
                )
        else:
            writer.writerow(
                [
                    _sanitize_csv_cell(v)
                    for v in [
                        detail["id"],
                        detail["created_at"],
                        detail["inspection_mode"],
                        detail["model_provider"],
                        detail["model_name"],
                        detail["model_id"],
                        detail["model_version"],
                        detail["original_filename"],
                        detail["image_width"],
                        detail["image_height"],
                        0,
                        "",
                        "No Damage Detected",
                        "No Damage Detected",
                        "",
                        "",
                        "",
                        "",
                        "",
                        sev_status_label,
                        "Not Assessed" if is_cloud else "None",
                        "" if is_cloud else 0,
                        priority_score_cell,
                        priority_label_cell,
                        f"{detail['inference_time_ms']:.2f}" if detail["inference_time_ms"] is not None else "",
                        f"{detail['wall_time_ms']:.2f}" if detail["wall_time_ms"] is not None else "",
                        location_cell,
                        lat_cell,
                        lon_cell,
                        detail["warning_text"] or "",
                    ]
                ]
            )

        safe_stem = re.sub(r"[^A-Za-z0-9_-]+", "_", Path(detail["original_filename"]).stem).strip("_-") or "road"
        return buf.getvalue(), f"roadvision_{safe_stem}_{detail['id'][:8]}.csv"

    def export_combined_csv(
        self,
        *,
        model_id: Optional[str] = None,
        inspection_mode: Optional[str] = None,
        model_provider: Optional[str] = None,
        status: Optional[str] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        search: Optional[str] = None,
    ) -> Tuple[str, str]:
        """Export unified inspection history CSV preserving model origin & unassessed cloud fields."""
        rows = self.repo.list_all_for_export(
            model_id=model_id,
            inspection_mode=inspection_mode,
            model_provider=model_provider,
            status=status,
            date_from=date_from,
            date_to=date_to,
            search=search,
        )
        buf = io.StringIO()
        writer = csv.writer(buf, lineterminator="\r\n")
        writer.writerow(
            [
                "Inspection ID",
                "Timestamp (UTC)",
                "Status",
                "Inspection Mode",
                "Model Provider",
                "Model Name",
                "Model ID",
                "Model Version",
                "Image Filename",
                "Image Width (px)",
                "Image Height (px)",
                "Total Detections",
                "Severity Status",
                "Priority Score (0-100)",
                "Priority Label",
                "Inference Time (ms)",
                "Wall Time (ms)",
                "Location Name",
                "Latitude",
                "Longitude",
                "Cloud Consent Timestamp (UTC)",
                "Original Detected Classes",
            ]
        )
        for item in rows:
            is_cloud = item["severity_status"] == "not_assessed_experimental"
            writer.writerow(
                [
                    _sanitize_csv_cell(v)
                    for v in [
                        item["id"],
                        item["created_at"],
                        item["status"],
                        item["inspection_mode"],
                        item["model_provider"],
                        item["model_name"],
                        item["model_id"],
                        item["model_version"],
                        item["original_filename"],
                        item["image_width"],
                        item["image_height"],
                        item["total_detections"],
                        "Not Assessed (Experimental)" if is_cloud else "Assessed (Prototype)",
                        "" if is_cloud or item["priority_score"] is None else item["priority_score"],
                        "Not Assessed" if is_cloud else (item["priority_label"] or ""),
                        f"{item['inference_time_ms']:.2f}" if item["inference_time_ms"] is not None else "",
                        f"{item['wall_time_ms']:.2f}" if item["wall_time_ms"] is not None else "",
                        item.get("location_name") or "",
                        "" if item.get("latitude") is None else f"{item['latitude']:.6f}",
                        "" if item.get("longitude") is None else f"{item['longitude']:.6f}",
                        item["cloud_consent_timestamp"] or "",
                        "; ".join(item["class_summary"]) if item["class_summary"] else "None",
                    ]
                ]
            )

        stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        return buf.getvalue(), f"roadvision_unified_history_{stamp}.csv"


_default_inspection_service: Optional[InspectionService] = None


def get_inspection_service() -> InspectionService:
    """FastAPI dependency returning the active InspectionService (easily overridden in tests)."""
    global _default_inspection_service
    if _default_inspection_service is None:
        _default_inspection_service = InspectionService()
    return _default_inspection_service
