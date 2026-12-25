"""Exact SHA-256 and 64-bit perceptual difference hashing (dHash) utilities."""

from __future__ import annotations

import hashlib
from pathlib import Path
from typing import BinaryIO

from PIL import Image, ImageOps


def sha256_file(path: Path, chunk_size: int = 1024 * 1024) -> str:
    """Compute lowercase hex SHA-256 digest of a file."""
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(chunk_size), b""):
            digest.update(chunk)
    return digest.hexdigest()


def sha256_stream(fh: BinaryIO, chunk_size: int = 1024 * 1024) -> str:
    """Compute lowercase hex SHA-256 digest from an open binary stream."""
    digest = hashlib.sha256()
    for chunk in iter(lambda: fh.read(chunk_size), b""):
        digest.update(chunk)
    return digest.hexdigest()


def md5_file(path: Path, chunk_size: int = 1024 * 1024) -> str:
    """Compute lowercase hex MD5 digest (used only to verify upstream Figshare MD5)."""
    digest = hashlib.md5()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(chunk_size), b""):
            digest.update(chunk)
    return digest.hexdigest()


def compute_dhash64(image_path: Path, hash_size: int = 8) -> str:
    """Compute a 64-bit horizontal difference hash (dHash) as a 16-char hex string.

    Uses EXIF orientation correction, grayscale conversion, and Lanczos resize
    to `(hash_size + 1, hash_size)`.
    """
    with Image.open(image_path) as raw:
        img = ImageOps.exif_transpose(raw).convert("L")
        resized = img.resize((hash_size + 1, hash_size), Image.Resampling.LANCZOS)
        pixels = list(resized.getdata())

    bits = 0
    row_width = hash_size + 1
    for row in range(hash_size):
        offset = row * row_width
        for col in range(hash_size):
            bits = (bits << 1) | (1 if pixels[offset + col] < pixels[offset + col + 1] else 0)
    return f"{bits:016x}"


def hamming_distance_hex64(hash_a: str, hash_b: str) -> int:
    """Return Hamming distance (0..64) between two 64-bit hex dHash strings."""
    return (int(hash_a, 16) ^ int(hash_b, 16)).bit_count()


def read_image_size(image_path: Path) -> tuple[int, int]:
    """Read `(width, height)` after verifying the image can be fully decoded."""
    with Image.open(image_path) as raw:
        img = ImageOps.exif_transpose(raw)
        img.load()
        return img.size
