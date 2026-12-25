"""Image validation, decoding, and safe annotated-output persistence."""

from __future__ import annotations

import io
import math
import re
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from .config import (
    ALLOWED_CONTENT_TYPES,
    ALLOWED_EXTENSIONS,
    ALLOWED_PIL_FORMATS,
    MAX_LOCATION_NAME_LENGTH,
    settings,
)


class ImageValidationError(ValueError):
    """Raised when an uploaded file fails validation or decoding."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


@dataclass(frozen=True)
class DecodedImage:
    """Validated image ready for Ultralytics/OpenCV inference."""

    filename: str
    width: int
    height: int
    image_format: str
    image_bgr: np.ndarray
    latitude: float | None = None
    longitude: float | None = None


def _rational_to_float(value: Any) -> float | None:
    """Convert EXIF IFDRational, `(num, den)` tuple, or numeric value into a finite float."""
    try:
        if isinstance(value, tuple) and len(value) == 2:
            num, den = float(value[0]), float(value[1])
            if den == 0.0:
                return None
            out = num / den
        else:
            out = float(value)
    except (TypeError, ValueError, ZeroDivisionError):
        return None
    return out if math.isfinite(out) else None


def _dms_to_decimal(dms: Any, ref: Any) -> float | None:
    """Convert EXIF DMS sequence `(deg, min, sec)` + hemisphere ref (`N/S/E/W`) to decimal degrees."""
    if not isinstance(dms, (tuple, list)) or len(dms) != 3:
        return None
    deg = _rational_to_float(dms[0])
    minutes = _rational_to_float(dms[1])
    seconds = _rational_to_float(dms[2])
    if deg is None or minutes is None or seconds is None:
        return None
    decimal = deg + (minutes / 60.0) + (seconds / 3600.0)
    if not math.isfinite(decimal):
        return None

    if isinstance(ref, bytes):
        ref_str = ref.decode("ascii", errors="ignore").strip().upper()
    elif isinstance(ref, str):
        ref_str = ref.strip().upper()
    else:
        return None

    if ref_str in ("S", "W"):
        decimal = -decimal
    elif ref_str not in ("N", "E"):
        return None
    return decimal


def extract_exif_gps(image: Image.Image) -> tuple[float | None, float | None]:
    """Safely extract decimal `(latitude, longitude)` from EXIF `GPSInfo`, or `(None, None)`."""
    try:
        exif = image.getexif()
        if not exif:
            return None, None
        gps_ifd: Any = None
        if hasattr(exif, "get_ifd"):
            try:
                gps_ifd = exif.get_ifd(0x8825)
            except Exception:
                gps_ifd = None
        if not gps_ifd:
            raw_gps = exif.get(34853)
            if isinstance(raw_gps, dict):
                gps_ifd = raw_gps
        if not isinstance(gps_ifd, dict) or not gps_ifd:
            return None, None

        lat = _dms_to_decimal(gps_ifd.get(2), gps_ifd.get(1))
        lon = _dms_to_decimal(gps_ifd.get(4), gps_ifd.get(3))
        if lat is None or lon is None:
            return None, None
        if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lon <= 180.0):
            return None, None
        return round(lat, 6), round(lon, 6)
    except Exception:
        return None, None


def validate_and_normalize_location(
    location_name: str | None = None,
    latitude: float | None = None,
    longitude: float | None = None,
    exif_latitude: float | None = None,
    exif_longitude: float | None = None,
) -> tuple[str | None, float | None, float | None]:
    """Validate optional location metadata and fall back to EXIF GPS when coords are omitted."""
    clean_name: str | None = None
    if location_name is not None:
        stripped = location_name.strip()
        if stripped:
            clean_name = stripped[:MAX_LOCATION_NAME_LENGTH]

    has_lat = latitude is not None
    has_lon = longitude is not None
    if has_lat != has_lon:
        raise ImageValidationError(
            "Both latitude and longitude must be provided together.",
            status_code=400,
        )

    if has_lat and has_lon:
        lat_val = float(latitude)  # type: ignore[arg-type]
        lon_val = float(longitude)  # type: ignore[arg-type]
        if not (math.isfinite(lat_val) and -90.0 <= lat_val <= 90.0):
            raise ImageValidationError(
                "Latitude must be a finite number between -90 and 90.",
                status_code=400,
            )
        if not (math.isfinite(lon_val) and -180.0 <= lon_val <= 180.0):
            raise ImageValidationError(
                "Longitude must be a finite number between -180 and 180.",
                status_code=400,
            )
        return clean_name, round(lat_val, 6), round(lon_val, 6)

    if (
        exif_latitude is not None
        and exif_longitude is not None
        and math.isfinite(exif_latitude)
        and math.isfinite(exif_longitude)
        and -90.0 <= exif_latitude <= 90.0
        and -180.0 <= exif_longitude <= 180.0
    ):
        return clean_name, round(float(exif_latitude), 6), round(float(exif_longitude), 6)

    return clean_name, None, None


def sanitize_filename_stem(filename: str) -> str:
    """Reduce an uploaded filename to a safe alphanumeric stem (prevents path traversal)."""
    base = Path(filename).stem
    cleaned = re.sub(r"[^A-Za-z0-9_-]+", "_", base).strip("_-")
    if not cleaned:
        return "road_image"
    return cleaned[:48]


def validate_and_decode_image(
    file_bytes: bytes,
    filename: str | None,
    content_type: str | None = None,
    max_bytes: int | None = None,
    max_dimension: int | None = None,
    max_pixels: int | None = None,
) -> DecodedImage:
    """Validate upload metadata/bytes and decode into a contiguous BGR NumPy array.

    Supported formats: JPG, JPEG, PNG.
    Applies EXIF orientation transposition so rotated camera photos match model output boxes.
    """
    max_bytes = max_bytes if max_bytes is not None else settings.max_upload_bytes
    max_dimension = max_dimension if max_dimension is not None else settings.max_image_dimension
    max_pixels = max_pixels if max_pixels is not None else settings.max_image_pixels

    safe_name = Path(filename or "upload.jpg").name
    ext = Path(safe_name).suffix.lower()

    if not file_bytes:
        raise ImageValidationError("Uploaded file is empty.", status_code=400)

    if len(file_bytes) > max_bytes:
        limit_mb = max_bytes / (1024 * 1024)
        raise ImageValidationError(
            f"Uploaded file exceeds the maximum allowed size of {limit_mb:.0f} MB.",
            status_code=413,
        )

    if ext not in ALLOWED_EXTENSIONS:
        raise ImageValidationError(
            f"Unsupported file extension '{ext or '(none)'}'. Allowed formats: JPG, JPEG, PNG.",
            status_code=415,
        )

    if content_type:
        normalized_ct = content_type.split(";", 1)[0].strip().lower()
        if normalized_ct and normalized_ct not in ALLOWED_CONTENT_TYPES:
            raise ImageValidationError(
                f"Unsupported content type '{normalized_ct}'. Allowed formats: image/jpeg, image/png.",
                status_code=415,
            )

    try:
        with Image.open(io.BytesIO(file_bytes)) as img:
            img_format = (img.format or "").upper()
            if img_format not in ALLOWED_PIL_FORMATS:
                raise ImageValidationError(
                    f"Unsupported image format '{img_format or 'unknown'}'. Allowed formats: JPEG, PNG.",
                    status_code=415,
                )

            # Force full decode to catch truncated or corrupted files.
            img.load()
            width, height = img.size
            if width <= 0 or height <= 0:
                raise ImageValidationError("Image has invalid dimensions.", status_code=400)
            if width > max_dimension or height > max_dimension or (width * height) > max_pixels:
                raise ImageValidationError(
                    f"Image dimensions ({width}x{height}) exceed allowed limits.",
                    status_code=400,
                )

            # Extract EXIF GPS before orientation transposition.
            exif_lat, exif_lon = extract_exif_gps(img)

            oriented = ImageOps.exif_transpose(img)
            # Ensure 3-channel RGB only when needed (handles RGBA, grayscale, CMYK PNG/JPEG cleanly).
            rgb = oriented if oriented.mode == "RGB" else oriented.convert("RGB")
            rgb_array = np.asarray(rgb, dtype=np.uint8)
            final_height, final_width = rgb_array.shape[:2]
    except ImageValidationError:
        raise
    except Image.DecompressionBombError as exc:
        raise ImageValidationError(
            "Image dimensions are too large to process safely.", status_code=400
        ) from exc
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as exc:
        raise ImageValidationError(
            "Invalid or corrupted image file. Please upload a valid JPG, JPEG, or PNG image.",
            status_code=400,
        ) from exc

    # Convert RGB -> BGR once for Ultralytics / OpenCV inference and annotation.
    image_bgr = cv2.cvtColor(rgb_array, cv2.COLOR_RGB2BGR)

    return DecodedImage(
        filename=safe_name,
        width=int(final_width),
        height=int(final_height),
        image_format=img_format,
        image_bgr=image_bgr,
        latitude=exif_lat,
        longitude=exif_lon,
    )


def encode_bgr_to_jpeg_bytes(image_bgr: np.ndarray, quality: int = 92) -> bytes:
    """Encode a BGR NumPy image array directly to in-memory JPEG bytes."""
    ok, buf = cv2.imencode(".jpg", image_bgr, [cv2.IMWRITE_JPEG_QUALITY, int(quality)])
    if not ok:
        raise RuntimeError("Failed to encode image as JPEG.")
    return buf.tobytes()


def save_annotated_image(
    annotated_bgr: np.ndarray,
    original_filename: str,
    output_dir: Path | None = None,
) -> str:
    """Persist an annotated BGR image with a unique safe filename and return its filename."""
    target_dir = output_dir or settings.output_dir
    target_dir.mkdir(parents=True, exist_ok=True)

    stem = sanitize_filename_stem(original_filename)
    unique_name = f"{stem}_{uuid.uuid4().hex[:12]}_annotated.jpg"
    dest = (target_dir / unique_name).resolve()

    # Defense-in-depth: confirm destination remains inside output_dir.
    if target_dir.resolve() not in dest.parents:
        raise ValueError("Resolved output path escapes the configured output directory.")

    ok = cv2.imwrite(str(dest), annotated_bgr, [cv2.IMWRITE_JPEG_QUALITY, 92])
    if not ok:
        raise RuntimeError("Failed to encode and save the annotated output image.")

    return unique_name
