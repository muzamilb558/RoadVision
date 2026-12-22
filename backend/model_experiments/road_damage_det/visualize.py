"""Render annotated detections and 3-panel side-by-side model comparison images."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Tuple

import cv2
import numpy as np

# Consistent high-contrast BGR colors for canonical damage categories.
CANONICAL_COLORS_BGR: Dict[str, Tuple[int, int, int]] = {
    "Pothole": (48, 48, 235),  # Red
    "Alligator Crack": (60, 110, 250),  # Orange-red
    "Transverse Crack": (20, 180, 245),  # Amber
    "Longitudinal Crack": (245, 190, 56),  # Sky blue
    "Edge Cracking (Cloud-only)": (200, 100, 220),  # Magenta
    "Rutting (Cloud-only)": (180, 180, 60),  # Teal
    "Patching (Related to Repair; non-identical taxonomy)": (150, 210, 90),  # Green
    "Repair (RDD2022)": (150, 210, 90),  # Green
}


def draw_detections(
    image_bgr: np.ndarray,
    detections: List[Dict[str, Any]],
) -> np.ndarray:
    """Draw normalized `[x1, y1, x2, y2]` detections cleanly on a copy of `image_bgr`."""
    canvas = image_bgr.copy()
    h, w = canvas.shape[:2]
    thickness = max(2, int(round(min(h, w) / 280)))
    font_scale = max(0.45, min(0.75, min(h, w) / 900.0))

    for det in detections:
        x1, y1, x2, y2 = det["bbox_xyxy"]
        label = det["raw_label"]
        conf = float(det["confidence"])
        color = CANONICAL_COLORS_BGR.get(det["canonical_label"], (0, 220, 255))

        cv2.rectangle(canvas, (x1, y1), (x2, y2), color, thickness)
        text = f"{label} {conf:.2f}"
        (tw, th), baseline = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, font_scale, 1)
        pad = 4
        top = max(th + baseline + pad * 2, y1)
        bg_y1 = max(0, top - th - baseline - pad * 2)
        bg_x2 = min(w - 1, x1 + tw + pad * 2)
        cv2.rectangle(canvas, (x1, bg_y1), (bg_x2, top), color, -1)
        cv2.putText(
            canvas,
            text,
            (x1 + pad, top - baseline - pad),
            cv2.FONT_HERSHEY_SIMPLEX,
            font_scale,
            (15, 15, 15),
            1,
            cv2.LINE_AA,
        )
    return canvas


def _add_header_bar(panel_bgr: np.ndarray, title: str, subtitle: str) -> np.ndarray:
    bar_h = 54
    h, w = panel_bgr.shape[:2]
    bar = np.full((bar_h, w, 3), (24, 24, 24), dtype=np.uint8)
    cv2.putText(bar, title, (12, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (245, 245, 245), 1, cv2.LINE_AA)
    cv2.putText(bar, subtitle, (12, 44), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (175, 175, 175), 1, cv2.LINE_AA)
    return np.vstack([bar, panel_bgr])


def _resize_to_height(img_bgr: np.ndarray, target_height: int) -> np.ndarray:
    h, w = img_bgr.shape[:2]
    if h == target_height:
        return img_bgr
    new_w = max(1, int(round(w * (target_height / h))))
    return cv2.resize(img_bgr, (new_w, target_height), interpolation=cv2.INTER_AREA)


def save_comparison_strip(
    original_bgr: np.ndarray,
    local_annotated_bgr: np.ndarray,
    local_summary: str,
    cloud_annotated_bgr: np.ndarray | None,
    cloud_summary: str,
    output_path: Path,
    target_height: int = 560,
) -> Path:
    """Create a 3-panel comparison (`Original | Local YOLOv12s | Cloud Road Damage DET`)."""
    orig = _resize_to_height(original_bgr, target_height)
    local_panel = _resize_to_height(local_annotated_bgr, target_height)

    if cloud_annotated_bgr is None:
        cloud_placeholder = np.full_like(orig, (32, 32, 32))
        cv2.putText(
            cloud_placeholder,
            "Cloud API not executed",
            (20, target_height // 2 - 10),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7,
            (180, 180, 180),
            1,
            cv2.LINE_AA,
        )
        cv2.putText(
            cloud_placeholder,
            "Configure ROBOFLOW_API_KEY in .env",
            (20, target_height // 2 + 22),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.52,
            (140, 140, 140),
            1,
            cv2.LINE_AA,
        )
        cloud_panel = cloud_placeholder
    else:
        cloud_panel = _resize_to_height(cloud_annotated_bgr, target_height)

    h, w = orig.shape[:2]
    panels = [
        _add_header_bar(orig, "Original", f"{original_bgr.shape[1]}x{original_bgr.shape[0]} px"),
        _add_header_bar(local_panel, "Local YOLOv12s (RDD2022)", local_summary),
        _add_header_bar(cloud_panel, "Cloud Road Damage DET", cloud_summary),
    ]

    sep = np.full((target_height + 54, 4, 3), (60, 60, 60), dtype=np.uint8)
    strip = np.hstack([panels[0], sep, panels[1], sep, panels[2]])
    output_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(output_path), strip, [cv2.IMWRITE_JPEG_QUALITY, 92])
    return output_path
