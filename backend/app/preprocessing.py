"""Image validation, decoding, and safe annotated-output persistence."""

from __future__ import annotations

import io
import re
import uuid
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from .config import (
    ALLOWED_CONTENT_TYPES,
    ALLOWED_EXTENSIONS,
    ALLOWED_PIL_FORMATS,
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
    )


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
