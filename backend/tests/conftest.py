"""Global pytest fixtures ensuring tests NEVER pollute `backend/data/roadvision.db`."""

from __future__ import annotations

from pathlib import Path
from typing import Iterator

import pytest

from app.database import StorageConfig
from app.inspection_service import InspectionService, get_inspection_service
from app.main import app


@pytest.fixture(autouse=True)
def isolated_inspection_storage(tmp_path_factory: pytest.TempPathFactory) -> Iterator[InspectionService]:
    """Provide a fresh isolated SQLite DB & media folder for every test."""
    root: Path = tmp_path_factory.mktemp("roadvision_db")
    cfg = StorageConfig(
        db_path=root / "test_roadvision.db",
        inspections_dir=root / "inspections",
    )
    service = InspectionService(config=cfg)
    app.dependency_overrides[get_inspection_service] = lambda: service
    try:
        yield service
    finally:
        app.dependency_overrides.pop(get_inspection_service, None)
