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

SCHEMA_VERSION = 1

SCHEMA_V1_SQL = """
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
    inspection_mode TEXT NOT NULL CHECK (inspection_mode IN ('standard', 'experimental_cloud')),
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
    warning_text TEXT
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

    def initialize(self) -> None:
        """Create directories and apply pending schema migrations idempotently."""
        self.config.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.config.inspections_dir.mkdir(parents=True, exist_ok=True)

        conn = self.connect()
        try:
            with conn:
                conn.executescript(SCHEMA_V1_SQL)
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
