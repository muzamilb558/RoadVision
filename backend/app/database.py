"""SQLite database initialization, schema migrations, and storage configuration.

Uses Python's built-in `sqlite3` (zero extra dependencies).
Paths are configurable via environment variables or `StorageConfig` overrides
so automated tests always run against isolated temporary databases.
"""

from __future__ import annotations

import os
import sqlite3
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from .config import PROJECT_ROOT

DEFAULT_DATA_DIR = PROJECT_ROOT / "backend" / "data"
DEFAULT_DB_PATH = DEFAULT_DATA_DIR / "roadvision.db"
DEFAULT_INSPECTIONS_DIR = DEFAULT_DATA_DIR / "inspections"

SCHEMA_VERSION = 2

SCHEMA_V2_SQL = """
CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inspections (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('completed', 'failed')),
    model_provider TEXT NOT NULL,
    model_id TEXT NOT NULL,
    model_name TEXT NOT NULL,
    model_version TEXT NOT NULL,
    inspection_mode TEXT NOT NULL CHECK (inspection_mode IN ('standard', 'local_closeup', 'experimental_cloud')),
    original_filename TEXT NOT NULL,
    original_content_type TEXT NOT NULL DEFAULT 'image/jpeg',
    image_width INTEGER NOT NULL CHECK (image_width > 0),
    image_height INTEGER NOT NULL CHECK (image_height > 0),
    total_detections INTEGER NOT NULL CHECK (total_detections >= 0),
    inference_time_ms REAL,
    wall_time_ms REAL,
    confidence_threshold REAL,
    iou_threshold REAL,
    original_image_path TEXT NOT NULL,
    annotated_image_path TEXT NOT NULL,
    severity_status TEXT NOT NULL CHECK (severity_status IN ('assessed_prototype', 'not_assessed_experimental')),
    priority_score INTEGER,
    priority_label TEXT,
    cloud_consent_timestamp TEXT,
    warning_text TEXT,
    latitude REAL,
    longitude REAL,
    location_name TEXT
);

CREATE TABLE IF NOT EXISTS detections (
    id TEXT PRIMARY KEY,
    inspection_id TEXT NOT NULL,
    original_class_id INTEGER,
    original_class_name TEXT NOT NULL,
    display_class_name TEXT NOT NULL,
    normalized_class_name TEXT,
    confidence REAL NOT NULL CHECK (confidence >= 0.0 AND confidence <= 1.0),
    bbox_x1 INTEGER NOT NULL,
    bbox_y1 INTEGER NOT NULL,
    bbox_x2 INTEGER NOT NULL,
    bbox_y2 INTEGER NOT NULL,
    severity_level TEXT,
    priority_weight INTEGER,
    FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_inspections_created_at ON inspections(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inspections_model_id ON inspections(model_id);
CREATE INDEX IF NOT EXISTS idx_inspections_mode ON inspections(inspection_mode);
CREATE INDEX IF NOT EXISTS idx_inspections_status ON inspections(status);
CREATE INDEX IF NOT EXISTS idx_inspections_provider ON inspections(model_provider);
CREATE INDEX IF NOT EXISTS idx_detections_inspection_id ON detections(inspection_id);
CREATE INDEX IF NOT EXISTS idx_detections_class_name ON detections(original_class_name);
"""

_INSPECTIONS_INDEXES_SQL = """
CREATE INDEX IF NOT EXISTS idx_inspections_created_at ON inspections(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inspections_model_id ON inspections(model_id);
CREATE INDEX IF NOT EXISTS idx_inspections_mode ON inspections(inspection_mode);
CREATE INDEX IF NOT EXISTS idx_inspections_status ON inspections(status);
CREATE INDEX IF NOT EXISTS idx_inspections_provider ON inspections(model_provider);
"""

_V2_OPTIONAL_COLUMNS = (
    ("latitude", "REAL"),
    ("longitude", "REAL"),
    ("location_name", "TEXT"),
)


def utc_now_iso() -> str:
    """Return current UTC timestamp in strict ISO-8601 format (`...Z`)."""
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


@dataclass(frozen=True)
class StorageConfig:
    """Configurable SQLite DB and inspection-media storage locations."""

    db_path: Path = field(
        default_factory=lambda: Path(os.getenv("ROADVISION_DB_PATH", str(DEFAULT_DB_PATH)))
    )
    inspections_dir: Path = field(
        default_factory=lambda: Path(
            os.getenv("ROADVISION_INSPECTIONS_DIR", str(DEFAULT_INSPECTIONS_DIR))
        )
    )


class DatabaseManager:
    """Manages SQLite connections, WAL mode, FK enforcement, and safe migrations."""

    def __init__(self, config: StorageConfig | None = None) -> None:
        self.config = config or StorageConfig()
        self._initialized = False

    def connect(self) -> sqlite3.Connection:
        self.config.db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(str(self.config.db_path), timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA busy_timeout = 5000;")
        conn.execute("PRAGMA journal_mode = WAL;")
        return conn

    def _migrate_to_v2_if_needed(self, conn: sqlite3.Connection) -> None:
        """Idempotently upgrade v1 `inspections` table to Schema v2 without losing rows."""
        table_row = conn.execute(
            "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'inspections'"
        ).fetchone()
        if table_row is None:
            return

        ddl = str(table_row["sql"] or "")
        existing_cols = {
            str(r["name"]) for r in conn.execute("PRAGMA table_info(inspections)").fetchall()
        }
        needs_mode_rebuild = "'local_closeup'" not in ddl

        if needs_mode_rebuild:
            # SQLite cannot ALTER a CHECK constraint in place; rebuild with FK enforcement paused
            # outside the transaction so existing `detections` rows are preserved (never cascaded).
            conn.execute("PRAGMA foreign_keys = OFF;")
            try:
                with conn:
                    conn.execute("DROP TABLE IF EXISTS inspections_v2;")
                    conn.execute(
                        """
                        CREATE TABLE inspections_v2 (
                            id TEXT PRIMARY KEY,
                            created_at TEXT NOT NULL,
                            updated_at TEXT NOT NULL,
                            status TEXT NOT NULL CHECK (status IN ('completed', 'failed')),
                            model_provider TEXT NOT NULL,
                            model_id TEXT NOT NULL,
                            model_name TEXT NOT NULL,
                            model_version TEXT NOT NULL,
                            inspection_mode TEXT NOT NULL CHECK (inspection_mode IN ('standard', 'local_closeup', 'experimental_cloud')),
                            original_filename TEXT NOT NULL,
                            original_content_type TEXT NOT NULL DEFAULT 'image/jpeg',
                            image_width INTEGER NOT NULL CHECK (image_width > 0),
                            image_height INTEGER NOT NULL CHECK (image_height > 0),
                            total_detections INTEGER NOT NULL CHECK (total_detections >= 0),
                            inference_time_ms REAL,
                            wall_time_ms REAL,
                            confidence_threshold REAL,
                            iou_threshold REAL,
                            original_image_path TEXT NOT NULL,
                            annotated_image_path TEXT NOT NULL,
                            severity_status TEXT NOT NULL CHECK (severity_status IN ('assessed_prototype', 'not_assessed_experimental')),
                            priority_score INTEGER,
                            priority_label TEXT,
                            cloud_consent_timestamp TEXT,
                            warning_text TEXT,
                            latitude REAL,
                            longitude REAL,
                            location_name TEXT
                        );
                        """
                    )
                    lat_expr = "latitude" if "latitude" in existing_cols else "NULL"
                    lon_expr = "longitude" if "longitude" in existing_cols else "NULL"
                    loc_expr = "location_name" if "location_name" in existing_cols else "NULL"
                    conn.execute(
                        f"""
                        INSERT INTO inspections_v2 (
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
                        )
                        SELECT
                            id, created_at, updated_at, status,
                            model_provider, model_id, model_name, model_version,
                            inspection_mode, original_filename, original_content_type,
                            image_width, image_height, total_detections,
                            inference_time_ms, wall_time_ms,
                            confidence_threshold, iou_threshold,
                            original_image_path, annotated_image_path,
                            severity_status, priority_score, priority_label,
                            cloud_consent_timestamp, warning_text,
                            {lat_expr}, {lon_expr}, {loc_expr}
                        FROM inspections;
                        """
                    )
                    conn.execute("DROP TABLE inspections;")
                    conn.execute("ALTER TABLE inspections_v2 RENAME TO inspections;")
                    conn.executescript(_INSPECTIONS_INDEXES_SQL)
            finally:
                conn.execute("PRAGMA foreign_keys = ON;")
            fk_issues = conn.execute("PRAGMA foreign_key_check;").fetchall()
            if fk_issues:
                raise RuntimeError(f"Foreign key check failed after v2 migration: {fk_issues}")
        else:
            with conn:
                for col_name, col_type in _V2_OPTIONAL_COLUMNS:
                    if col_name not in existing_cols:
                        conn.execute(
                            f"ALTER TABLE inspections ADD COLUMN {col_name} {col_type};"
                        )

    def initialize(self) -> None:
        """Create directories and apply pending schema migrations idempotently."""
        self.config.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.config.inspections_dir.mkdir(parents=True, exist_ok=True)

        conn = self.connect()
        try:
            with conn:
                conn.executescript(SCHEMA_V2_SQL)
            self._migrate_to_v2_if_needed(conn)
            with conn:
                row = conn.execute(
                    "SELECT version FROM schema_migrations WHERE version = ?",
                    (SCHEMA_VERSION,),
                ).fetchone()
                if row is None:
                    conn.execute(
                        "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)",
                        (SCHEMA_VERSION, utc_now_iso()),
                    )
            self._initialized = True
        finally:
            conn.close()

    def ensure_initialized(self) -> None:
        if not self._initialized or not self.config.db_path.is_file():
            self.initialize()

    def get_schema_version(self) -> int:
        self.ensure_initialized()
        conn = self.connect()
        try:
            row = conn.execute("SELECT MAX(version) AS max_ver FROM schema_migrations").fetchone()
            return int(row["max_ver"]) if row and row["max_ver"] is not None else 0
        finally:
            conn.close()
