"""Parameterized SQLite repository for unified RoadVision inspections & detections."""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Tuple

from .database import DatabaseManager


def _public_urls(inspection_id: str) -> Dict[str, str]:
    return {
        "original_image_url": f"/api/inspections/{inspection_id}/original-image",
        "annotated_image_url": f"/api/inspections/{inspection_id}/annotated-image",
        "report_url": f"/api/inspections/{inspection_id}/report",
    }


def _row_to_inspection_summary(row: Any) -> Dict[str, Any]:
    iid = str(row["id"])
    return {
        "id": iid,
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "status": row["status"],
        "model_provider": row["model_provider"],
        "model_id": row["model_id"],
        "model_name": row["model_name"],
        "model_version": row["model_version"],
        "inspection_mode": row["inspection_mode"],
        "original_filename": row["original_filename"],
        "image_width": int(row["image_width"]),
        "image_height": int(row["image_height"]),
        "total_detections": int(row["total_detections"]),
        "inference_time_ms": row["inference_time_ms"],
        "wall_time_ms": row["wall_time_ms"],
        "confidence_threshold": row["confidence_threshold"],
        "iou_threshold": row["iou_threshold"],
        "severity_status": row["severity_status"],
        "priority_score": row["priority_score"],
        "priority_label": row["priority_label"],
        "cloud_consent_timestamp": row["cloud_consent_timestamp"],
        "warning_text": row["warning_text"],
        "latitude": row["latitude"],
        "longitude": row["longitude"],
        "location_name": row["location_name"],
        **_public_urls(iid),
    }


def _row_to_detection(row: Any) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "inspection_id": row["inspection_id"],
        "original_class_id": row["original_class_id"],
        "original_class_name": row["original_class_name"],
        "display_class_name": row["display_class_name"],
        "normalized_class_name": row["normalized_class_name"],
        "confidence": float(row["confidence"]),
        "bbox_xyxy": [
            int(row["bbox_x1"]),
            int(row["bbox_y1"]),
            int(row["bbox_x2"]),
            int(row["bbox_y2"]),
        ],
        "severity_level": row["severity_level"],
        "priority_weight": row["priority_weight"],
    }


def _build_inspection_where(
    *,
    model_id: Optional[str] = None,
    inspection_mode: Optional[str] = None,
    model_provider: Optional[str] = None,
    status: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
    table_alias: str = "",
) -> Tuple[str, List[Any]]:
    prefix = f"{table_alias}." if table_alias else ""
    clauses: List[str] = []
    params: List[Any] = []

    if model_id:
        clauses.append(f"{prefix}model_id = ?")
        params.append(model_id.strip())
    if inspection_mode:
        clauses.append(f"{prefix}inspection_mode = ?")
        params.append(inspection_mode.strip())
    if model_provider:
        clauses.append(f"{prefix}model_provider = ?")
        params.append(model_provider.strip())
    if status:
        clauses.append(f"{prefix}status = ?")
        params.append(status.strip())
    if date_from:
        val = date_from.strip()
        if len(val) == 10:
            val = f"{val}T00:00:00Z"
        clauses.append(f"{prefix}created_at >= ?")
        params.append(val)
    if date_to:
        val = date_to.strip()
        if len(val) == 10:
            val = f"{val}T23:59:59.999999Z"
        clauses.append(f"{prefix}created_at <= ?")
        params.append(val)
    if search:
        term = f"%{search.strip().lower()}%"
        clauses.append(
            f"(LOWER({prefix}original_filename) LIKE ? OR LOWER({prefix}id) LIKE ? OR LOWER({prefix}model_name) LIKE ?)"
        )
        params.extend([term, term, term])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    return where_sql, params


class InspectionRepository:
    """Data-access layer for `inspections` and `detections` tables."""

    def __init__(self, db: DatabaseManager) -> None:
        self.db = db

    def create_inspection(
        self,
        inspection: Dict[str, Any],
        detections: List[Dict[str, Any]],
    ) -> None:
        """Atomically insert an inspection and all of its detections in a single transaction."""
        self.db.ensure_initialized()
        conn = self.db.connect()
        try:
            with conn:
                conn.execute(
                    """
                    INSERT INTO inspections (
                        id, created_at, updated_at, status,
                        model_provider, model_id, model_name, model_version,
                        inspection_mode, original_filename, original_content_type,
                        image_width, image_height, total_detections,
                        inference_time_ms, wall_time_ms,
                        confidence_threshold, iou_threshold,
                        original_image_path, annotated_image_path,
                        severity_status, priority_score, priority_label,
                        cloud_consent_timestamp, warning_text,
                        latitude, longitude, location_name
                    ) VALUES (
                        :id, :created_at, :updated_at, :status,
                        :model_provider, :model_id, :model_name, :model_version,
                        :inspection_mode, :original_filename, :original_content_type,
                        :image_width, :image_height, :total_detections,
                        :inference_time_ms, :wall_time_ms,
                        :confidence_threshold, :iou_threshold,
                        :original_image_path, :annotated_image_path,
                        :severity_status, :priority_score, :priority_label,
                        :cloud_consent_timestamp, :warning_text,
                        :latitude, :longitude, :location_name
                    )
                    """,
                    inspection,
                )
                if detections:
                    conn.executemany(
                        """
                        INSERT INTO detections (
                            id, inspection_id, original_class_id,
                            original_class_name, display_class_name,
                            normalized_class_name, confidence,
                            bbox_x1, bbox_y1, bbox_x2, bbox_y2,
                            severity_level, priority_weight
                        ) VALUES (
                            :id, :inspection_id, :original_class_id,
                            :original_class_name, :display_class_name,
                            :normalized_class_name, :confidence,
                            :bbox_x1, :bbox_y1, :bbox_x2, :bbox_y2,
                            :severity_level, :priority_weight
                        )
                        """,
                        detections,
                    )
        finally:
            conn.close()

    def get_inspection(self, inspection_id: str) -> Optional[Dict[str, Any]]:
        self.db.ensure_initialized()
        conn = self.db.connect()
        try:
            row = conn.execute(
                "SELECT * FROM inspections WHERE id = ?",
                (inspection_id,),
            ).fetchone()
            if row is None:
                return None
            det_rows = conn.execute(
                "SELECT * FROM detections WHERE inspection_id = ? ORDER BY confidence DESC, id ASC",
                (inspection_id,),
            ).fetchall()
            detail = _row_to_inspection_summary(row)
            detail["detections"] = [_row_to_detection(d) for d in det_rows]
            return detail
        finally:
            conn.close()

    def get_image_metadata(self, inspection_id: str, kind: str) -> Optional[Tuple[str, str]]:
        """Return `(relative_path, content_type)` for `'original'` or `'annotated'` image."""
        self.db.ensure_initialized()
        conn = self.db.connect()
        try:
            row = conn.execute(
                "SELECT original_image_path, annotated_image_path, original_content_type FROM inspections WHERE id = ?",
                (inspection_id,),
            ).fetchone()
            if row is None:
                return None
            if kind == "original":
                return str(row["original_image_path"]), str(row["original_content_type"] or "image/jpeg")
            if kind == "annotated":
                return str(row["annotated_image_path"]), "image/jpeg"
            return None
        finally:
            conn.close()

    def list_inspections(
        self,
        *,
        page: int = 1,
        page_size: int = 20,
        model_id: Optional[str] = None,
        inspection_mode: Optional[str] = None,
        model_provider: Optional[str] = None,
        status: Optional[str] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        search: Optional[str] = None,
        sort: str = "newest",
    ) -> Dict[str, Any]:
        self.db.ensure_initialized()
        where_sql, params = _build_inspection_where(
            model_id=model_id,
            inspection_mode=inspection_mode,
            model_provider=model_provider,
            status=status,
            date_from=date_from,
            date_to=date_to,
            search=search,
        )
        order_sql = "created_at ASC" if sort == "oldest" else "created_at DESC"
        offset = max(0, (page - 1) * page_size)

        conn = self.db.connect()
        try:
            total_row = conn.execute(
                f"SELECT COUNT(*) AS cnt FROM inspections {where_sql}",
                params,
            ).fetchone()
            total = int(total_row["cnt"]) if total_row else 0
            rows = conn.execute(
                f"SELECT * FROM inspections {where_sql} ORDER BY {order_sql}, id DESC LIMIT ? OFFSET ?",
                [*params, page_size, offset],
            ).fetchall()
            total_pages = max(1, math.ceil(total / page_size)) if page_size > 0 else 1
            return {
                "items": [_row_to_inspection_summary(r) for r in rows],
                "total": total,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
            }
        finally:
            conn.close()

    def list_all_for_export(
        self,
        *,
        model_id: Optional[str] = None,
        inspection_mode: Optional[str] = None,
        model_provider: Optional[str] = None,
        status: Optional[str] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        search: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        self.db.ensure_initialized()
        where_sql, params = _build_inspection_where(
            model_id=model_id,
            inspection_mode=inspection_mode,
            model_provider=model_provider,
            status=status,
            date_from=date_from,
            date_to=date_to,
            search=search,
        )
        conn = self.db.connect()
        try:
            rows = conn.execute(
                f"SELECT * FROM inspections {where_sql} ORDER BY created_at DESC",
                params,
            ).fetchall()
            results: List[Dict[str, Any]] = []
            for r in rows:
                summary = _row_to_inspection_summary(r)
                det_rows = conn.execute(
                    "SELECT original_class_name, confidence FROM detections WHERE inspection_id = ? ORDER BY confidence DESC",
                    (summary["id"],),
                ).fetchall()
                summary["class_summary"] = [
                    f"{d['original_class_name']}({float(d['confidence']):.4f})" for d in det_rows
                ]
                results.append(summary)
            return results
        finally:
            conn.close()

    def list_detections(
        self,
        *,
        page: int = 1,
        page_size: int = 25,
        model_id: Optional[str] = None,
        inspection_mode: Optional[str] = None,
        class_name: Optional[str] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        min_conf: Optional[float] = None,
        search: Optional[str] = None,
    ) -> Dict[str, Any]:
        self.db.ensure_initialized()
        where_sql, params = _build_inspection_where(
            model_id=model_id,
            inspection_mode=inspection_mode,
            date_from=date_from,
            date_to=date_to,
            search=search,
            table_alias="i",
        )
        extra_clauses: List[str] = []
        if class_name:
            extra_clauses.append("d.original_class_name = ?")
            params.append(class_name.strip())
        if min_conf is not None:
            extra_clauses.append("d.confidence >= ?")
            params.append(float(min_conf))

        if extra_clauses:
            if where_sql:
                where_sql = f"{where_sql} AND {' AND '.join(extra_clauses)}"
            else:
                where_sql = f"WHERE {' AND '.join(extra_clauses)}"

        offset = max(0, (page - 1) * page_size)
        conn = self.db.connect()
        try:
            total_row = conn.execute(
                f"""
                SELECT COUNT(*) AS cnt
                FROM detections d
                INNER JOIN inspections i ON i.id = d.inspection_id
                {where_sql}
                """,
                params,
            ).fetchone()
            total = int(total_row["cnt"]) if total_row else 0

            rows = conn.execute(
                f"""
                SELECT
                    d.*,
                    i.created_at,
                    i.original_filename,
                    i.model_provider,
                    i.model_id,
                    i.model_name,
                    i.inspection_mode,
                    i.severity_status
                FROM detections d
                INNER JOIN inspections i ON i.id = d.inspection_id
                {where_sql}
                ORDER BY i.created_at DESC, d.confidence DESC
                LIMIT ? OFFSET ?
                """,
                [*params, page_size, offset],
            ).fetchall()

            local_cls_rows = conn.execute(
                """
                SELECT DISTINCT d.original_class_name
                FROM detections d
                INNER JOIN inspections i ON i.id = d.inspection_id
                WHERE i.model_provider = 'local_yolo'
                ORDER BY d.original_class_name ASC
                """
            ).fetchall()
            cloud_cls_rows = conn.execute(
                """
                SELECT DISTINCT d.original_class_name
                FROM detections d
                INNER JOIN inspections i ON i.id = d.inspection_id
                WHERE i.inspection_mode = 'experimental_cloud'
                ORDER BY d.original_class_name ASC
                """
            ).fetchall()

            items: List[Dict[str, Any]] = []
            for r in rows:
                det = _row_to_detection(r)
                iid = det["inspection_id"]
                det.update(
                    {
                        "created_at": r["created_at"],
                        "original_filename": r["original_filename"],
                        "model_provider": r["model_provider"],
                        "model_id": r["model_id"],
                        "model_name": r["model_name"],
                        "inspection_mode": r["inspection_mode"],
                        "severity_status": r["severity_status"],
                        **_public_urls(iid),
                    }
                )
                items.append(det)

            total_pages = max(1, math.ceil(total / page_size)) if page_size > 0 else 1
            return {
                "items": items,
                "total": total,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
                "available_local_classes": [str(r["original_class_name"]) for r in local_cls_rows],
                "available_cloud_classes": [str(r["original_class_name"]) for r in cloud_cls_rows],
            }
        finally:
            conn.close()

    def get_overview_summary(self) -> Dict[str, Any]:
        """Compute exact aggregate statistics strictly separating local and cloud models."""
        self.db.ensure_initialized()
        conn = self.db.connect()
        try:
            counts = conn.execute(
                """
                SELECT
                    COUNT(*) AS total_inspections,
                    COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_inspections,
                    COALESCE(SUM(CASE WHEN model_provider = 'local_yolo' THEN 1 ELSE 0 END), 0) AS local_inspections,
                    COALESCE(SUM(CASE WHEN inspection_mode = 'experimental_cloud' THEN 1 ELSE 0 END), 0) AS cloud_inspections,
                    COALESCE(SUM(total_detections), 0) AS total_detections,
                    COALESCE(SUM(CASE WHEN model_provider = 'local_yolo' THEN total_detections ELSE 0 END), 0) AS local_detections,
                    COALESCE(SUM(CASE WHEN inspection_mode = 'experimental_cloud' THEN total_detections ELSE 0 END), 0) AS cloud_detections,
                    COALESCE(SUM(CASE WHEN severity_status = 'assessed_prototype' THEN 1 ELSE 0 END), 0) AS assessed_local,
                    COALESCE(SUM(CASE WHEN severity_status = 'not_assessed_experimental' THEN 1 ELSE 0 END), 0) AS unassessed_cloud
                FROM inspections
                """
            ).fetchone()

            local_cats = conn.execute(
                """
                SELECT d.original_class_name, COUNT(*) AS cnt
                FROM detections d
                INNER JOIN inspections i ON i.id = d.inspection_id
                WHERE i.model_provider = 'local_yolo'
                GROUP BY d.original_class_name
                ORDER BY cnt DESC, d.original_class_name ASC
                """
            ).fetchall()

            cloud_cats = conn.execute(
                """
                SELECT d.original_class_name, COUNT(*) AS cnt
                FROM detections d
                INNER JOIN inspections i ON i.id = d.inspection_id
                WHERE i.inspection_mode = 'experimental_cloud'
                GROUP BY d.original_class_name
                ORDER BY cnt DESC, d.original_class_name ASC
                """
            ).fetchall()

            model_dist = conn.execute(
                """
                SELECT model_id, model_name, model_provider, inspection_mode, COUNT(*) AS cnt
                FROM inspections
                GROUP BY model_id, model_name, model_provider, inspection_mode
                ORDER BY cnt DESC, model_id ASC
                """
            ).fetchall()

            sev_dets = conn.execute(
                """
                SELECT d.severity_level, COUNT(*) AS cnt
                FROM detections d
                INNER JOIN inspections i ON i.id = d.inspection_id
                WHERE i.severity_status = 'assessed_prototype' AND d.severity_level IS NOT NULL
                GROUP BY d.severity_level
                """
            ).fetchall()

            sev_insps = conn.execute(
                """
                SELECT priority_label, COUNT(*) AS cnt
                FROM inspections
                WHERE severity_status = 'assessed_prototype' AND priority_label IS NOT NULL
                GROUP BY priority_label
                """
            ).fetchall()

            recent_rows = conn.execute(
                "SELECT * FROM inspections ORDER BY created_at DESC, id DESC LIMIT 8"
            ).fetchall()

            return {
                "total_inspections": int(counts["total_inspections"]),
                "completed_inspections": int(counts["completed_inspections"]),
                "local_inspections": int(counts["local_inspections"]),
                "cloud_inspections": int(counts["cloud_inspections"]),
                "total_detections": int(counts["total_detections"]),
                "local_detections": int(counts["local_detections"]),
                "cloud_detections": int(counts["cloud_detections"]),
                "assessed_local_inspections": int(counts["assessed_local"]),
                "unassessed_cloud_inspections": int(counts["unassessed_cloud"]),
                "local_category_counts": {str(r["original_class_name"]): int(r["cnt"]) for r in local_cats},
                "cloud_category_counts": {str(r["original_class_name"]): int(r["cnt"]) for r in cloud_cats},
                "model_distribution": [
                    {
                        "model_id": str(r["model_id"]),
                        "model_name": str(r["model_name"]),
                        "model_provider": str(r["model_provider"]),
                        "inspection_mode": str(r["inspection_mode"]),
                        "count": int(r["cnt"]),
                    }
                    for r in model_dist
                ],
                "severity_distribution_detections": {
                    str(r["severity_level"]): int(r["cnt"]) for r in sev_dets
                },
                "severity_distribution_inspections": {
                    str(r["priority_label"]): int(r["cnt"]) for r in sev_insps
                },
                "recent_inspections": [_row_to_inspection_summary(r) for r in recent_rows],
            }
        finally:
            conn.close()

    def list_geo_inspections(self) -> List[Dict[str, Any]]:
        """Return all inspections with valid latitude & longitude for map plotting."""
        self.db.ensure_initialized()
        conn = self.db.connect()
        try:
            rows = conn.execute(
                """
                SELECT
                    id, original_filename, location_name, latitude, longitude,
                    inspection_mode, model_name, priority_score, priority_label,
                    total_detections, created_at
                FROM inspections
                WHERE latitude IS NOT NULL AND longitude IS NOT NULL
                ORDER BY created_at DESC, id DESC
                """
            ).fetchall()
            return [
                {
                    "id": str(r["id"]),
                    "original_filename": str(r["original_filename"]),
                    "location_name": r["location_name"],
                    "latitude": float(r["latitude"]),
                    "longitude": float(r["longitude"]),
                    "inspection_mode": str(r["inspection_mode"]),
                    "model_name": str(r["model_name"]),
                    "priority_score": r["priority_score"],
                    "priority_label": r["priority_label"],
                    "total_detections": int(r["total_detections"]),
                    "created_at": str(r["created_at"]),
                }
                for r in rows
            ]
        finally:
            conn.close()

    def delete_inspection(self, inspection_id: str) -> Tuple[bool, List[str]]:
        """Delete inspection and cascade-delete detections; return stored relative paths to remove."""
        self.db.ensure_initialized()
        conn = self.db.connect()
        try:
            with conn:
                row = conn.execute(
                    "SELECT original_image_path, annotated_image_path FROM inspections WHERE id = ?",
                    (inspection_id,),
                ).fetchone()
                if row is None:
                    return False, []
                paths = [str(row["original_image_path"]), str(row["annotated_image_path"])]
                conn.execute("DELETE FROM inspections WHERE id = ?", (inspection_id,))
            return True, paths
        finally:
            conn.close()
