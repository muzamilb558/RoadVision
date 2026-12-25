"""Reproducible Day-0 YOLOv12s baseline evaluation on frozen holdout_test_v1 (Phase 6E).

Evaluates `backend/model_verification/weights/yolo12s_RDD2022_best.pt` separately on:
- Domain A: `domain_a_forward_facing` (3,156 RDD2022 images; POTENTIAL TRAINING OVERLAP)
- Domain B: `domain_b_closeup` (100 WFP images; D40 pothole GT only; unseen for RDD2022 model)

Uses exact production NMS/input settings (`iou=0.45`, `imgsz=640`, `batch=1`, `cuda:0`)
and logs a single raw pass at `conf=0.001` so:
- Operating-point P/R/F1/Mean IoU/FP-per-img use strictly `conf >= 0.25` (matching production).
- Exact 101-point COCO-interpolated AP@50 & AP@50-95 use `conf >= 0.001` with `iou_nms=0.45`
  (explicitly documented; Ultralytics val defaults to iou_nms=0.70).
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import torch
from PIL import Image, ImageDraw, ImageOps
from ultralytics import YOLO

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_FROZEN = PROJECT_ROOT / "datasets" / "roadvision_v2" / "frozen" / "holdout_test"
DEFAULT_WEIGHTS = PROJECT_ROOT / "backend" / "model_verification" / "weights" / "yolo12s_RDD2022_best.pt"
DEFAULT_OUT = PROJECT_ROOT / "outputs" / "evaluations" / "phase_6e_yolo12s"

CORE4_NAMES = {0: "D00", 1: "D10", 2: "D20", 3: "D40"}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_frozen_checksums(frozen_dir: Path) -> tuple[int, str]:
    cpath = frozen_dir / "checksums.sha256"
    if not cpath.is_file():
        raise RuntimeError(f"Missing frozen checksums file: {cpath}")
    bad = 0
    cnt = 0
    for ln in cpath.read_text(encoding="utf-8").splitlines():
        if not ln.strip():
            continue
        exp, rel = ln.split("  ", 1)
        fp = frozen_dir / rel
        if not fp.is_file() or sha256_file(fp) != exp:
            bad += 1
        cnt += 1
    if bad:
        raise RuntimeError(f"Frozen holdout checksum verification FAILED: {bad} mismatches in {cnt} files")
    return cnt, sha256_file(cpath)


def load_yolo_gt(label_path: Path, w: int, h: int) -> list[dict]:
    if not label_path.is_file():
        return []
    out = []
    for ln in label_path.read_text(encoding="utf-8").splitlines():
        ln = ln.strip()
        if not ln:
            continue
        cid_s, xc_s, yc_s, bw_s, bh_s = ln.split()
        cid = int(cid_s)
        xc, yc, bw, bh = map(float, (xc_s, yc_s, bw_s, bh_s))
        x1 = (xc - bw / 2.0) * w
        y1 = (yc - bh / 2.0) * h
        x2 = (xc + bw / 2.0) * w
        y2 = (yc + bh / 2.0) * h
        out.append({"class_id": cid, "bbox_xyxy": [x1, y1, x2, y2]})
    return out


def box_iou_matrix(boxes_a: np.ndarray, boxes_b: np.ndarray) -> np.ndarray:
    """Pairwise IoU `(len(a), len(b))` for `[x1, y1, x2, y2]` float arrays."""
    if len(boxes_a) == 0 or len(boxes_b) == 0:
        return np.zeros((len(boxes_a), len(boxes_b)), dtype=np.float64)
    ax1, ay1, ax2, ay2 = np.split(boxes_a, 4, axis=1)
    bx1, by1, bx2, by2 = np.split(boxes_b, 4, axis=1)
    ix1 = np.maximum(ax1, bx1.T)
    iy1 = np.maximum(ay1, by1.T)
    ix2 = np.minimum(ax2, bx2.T)
    iy2 = np.minimum(ay2, by2.T)
    iw = np.maximum(0.0, ix2 - ix1)
    ih = np.maximum(0.0, iy2 - iy1)
    inter = iw * ih
    area_a = np.maximum(0.0, ax2 - ax1) * np.maximum(0.0, ay2 - ay1)
    area_b = np.maximum(0.0, bx2 - bx1) * np.maximum(0.0, by2 - by1)
    union = area_a + area_b.T - inter
    return np.where(union > 0, inter / union, 0.0)


def compute_ap_101(rec: np.ndarray, prec: np.ndarray) -> float:
    """Exact 101-point COCO-interpolated Average Precision."""
    if len(rec) == 0:
        return 0.0
    mrec = np.concatenate(([0.0], rec, [1.0]))
    mpre = np.concatenate(([1.0], prec, [0.0]))
    for i in range(len(mpre) - 2, -1, -1):
        mpre[i] = max(mpre[i], mpre[i + 1])
    x = np.linspace(0.0, 1.0, 101)
    inds = np.searchsorted(mrec, x, side="left")
    vals = [mpre[i] if i < len(mpre) else 0.0 for i in inds]
    return float(np.mean(vals))


def eval_class_ap(records: list[dict], class_id: int) -> dict:
    """Compute AP@50 and AP@50-95 across IoU 0.50:0.05:0.95 for one class."""
    iou_thresholds = np.linspace(0.50, 0.95, 10)
    gts_by_img: dict[str, np.ndarray] = {}
    n_gt = 0
    preds = []
    for r in records:
        iid = r["image_id"]
        gboxes = [g["bbox_xyxy"] for g in r["gt"] if g["class_id"] == class_id]
        gts_by_img[iid] = np.array(gboxes, dtype=np.float64) if gboxes else np.zeros((0, 4), dtype=np.float64)
        n_gt += len(gboxes)
        for p in r["preds"]:
            if p["class_id"] == class_id:
                preds.append((p["conf"], iid, p["bbox_xyxy"]))
    if n_gt == 0:
        return {"gt_count": 0, "ap50": None, "ap50_95": None}
    if not preds:
        return {"gt_count": n_gt, "ap50": 0.0, "ap50_95": 0.0}

    preds.sort(key=lambda x: x[0], reverse=True)
    aps = []
    for thr in iou_thresholds:
        matched = {iid: np.zeros(len(arr), dtype=bool) for iid, arr in gts_by_img.items()}
        tp = np.zeros(len(preds), dtype=np.float64)
        fp = np.zeros(len(preds), dtype=np.float64)
        for idx, (_, iid, box) in enumerate(preds):
            g_arr = gts_by_img[iid]
            if len(g_arr) == 0:
                fp[idx] = 1.0
                continue
            ious = box_iou_matrix(np.array([box], dtype=np.float64), g_arr)[0]
            best_j = int(np.argmax(ious))
            if ious[best_j] >= thr and not matched[iid][best_j]:
                matched[iid][best_j] = True
                tp[idx] = 1.0
            else:
                fp[idx] = 1.0
        ctp = np.cumsum(tp)
        cfp = np.cumsum(fp)
        rec = ctp / float(n_gt)
        prec = ctp / np.maximum(ctp + cfp, 1e-12)
        aps.append(compute_ap_101(rec, prec))

    return {
        "gt_count": n_gt,
        "pred_count_conf001": len(preds),
        "ap50": round(aps[0], 4),
        "ap50_95": round(float(np.mean(aps)), 4),
    }


def eval_operating_point(
    records: list[dict],
    eval_classes: list[int],
    conf_thr: float = 0.25,
    match_iou: float = 0.50,
    imgsz: int = 640,
) -> dict:
    """Compute exact P/R/F1, Mean IoU, size-bucket D40 recall, negative FP/img, and crack confusions."""
    per_cls = {c: {"tp": 0, "fp": 0, "fn": 0, "ious": []} for c in eval_classes}
    d40_size_buckets = {"small_lt_32sq": [0, 0], "medium_32_96sq": [0, 0], "large_gt_96sq": [0, 0]}  # [tp, total]
    clean_imgs = 0
    clean_fp_boxes = 0
    clean_fp_imgs = 0
    repair_preds = 0
    unscored_preds = Counter()
    confusion_pairs = Counter()  # (gt_code, pred_code) when IoU>=0.50 across core4 classes

    for r in records:
        w, h = r["width"], r["height"]
        scale = imgsz / float(max(w, h))  # approximate letterbox resize factor at 640px
        all_gt = r["gt"]
        all_preds = [p for p in r["preds"] if p["conf"] >= conf_thr]
        for p in all_preds:
            if p["class_id"] == 4:
                repair_preds += 1
            elif p["class_id"] not in eval_classes:
                unscored_preds[CORE4_NAMES.get(p["class_id"], str(p["class_id"]))] += 1

        if len(all_gt) == 0:
            clean_imgs += 1
            eval_p = [p for p in all_preds if p["class_id"] in eval_classes]
            clean_fp_boxes += len(eval_p)
            if eval_p:
                clean_fp_imgs += 1

        # Class-specific greedy IoU matching
        unmatched_gt_all = []
        unmatched_pred_all = []
        for c in eval_classes:
            gt_c = [g for g in all_gt if g["class_id"] == c]
            pr_c = sorted([p for p in all_preds if p["class_id"] == c], key=lambda x: x["conf"], reverse=True)
            g_arr = np.array([g["bbox_xyxy"] for g in gt_c], dtype=np.float64) if gt_c else np.zeros((0, 4))
            p_arr = np.array([p["bbox_xyxy"] for p in pr_c], dtype=np.float64) if pr_c else np.zeros((0, 4))
            ious = box_iou_matrix(p_arr, g_arr)
            matched_g = set()
            matched_p = set()
            for pi in range(len(pr_c)):
                if len(gt_c) == 0:
                    continue
                best_j = int(np.argmax(ious[pi]))
                if ious[pi, best_j] >= match_iou and best_j not in matched_g:
                    matched_g.add(best_j)
                    matched_p.add(pi)
                    per_cls[c]["tp"] += 1
                    per_cls[c]["ious"].append(float(ious[pi, best_j]))
                    if c == 3:
                        x1, y1, x2, y2 = gt_c[best_j]["bbox_xyxy"]
                        area640 = max(0.0, x2 - x1) * max(0.0, y2 - y1) * (scale * scale)
                        key = "small_lt_32sq" if area640 < 1024 else ("medium_32_96sq" if area640 <= 9216 else "large_gt_96sq")
                        d40_size_buckets[key][0] += 1
                        d40_size_buckets[key][1] += 1
            for pi in range(len(pr_c)):
                if pi not in matched_p:
                    per_cls[c]["fp"] += 1
                    unmatched_pred_all.append(pr_c[pi])
            for gi in range(len(gt_c)):
                if gi not in matched_g:
                    per_cls[c]["fn"] += 1
                    unmatched_gt_all.append(gt_c[gi])
                    if c == 3:
                        x1, y1, x2, y2 = gt_c[gi]["bbox_xyxy"]
                        area640 = max(0.0, x2 - x1) * max(0.0, y2 - y1) * (scale * scale)
                        key = "small_lt_32sq" if area640 < 1024 else ("medium_32_96sq" if area640 <= 9216 else "large_gt_96sq")
                        d40_size_buckets[key][1] += 1

        # Cross-class confusion among unmatched core-4 boxes (IoU >= 0.50)
        if unmatched_gt_all and unmatched_pred_all and len(eval_classes) > 1:
            ga = np.array([g["bbox_xyxy"] for g in unmatched_gt_all], dtype=np.float64)
            pa = np.array([p["bbox_xyxy"] for p in unmatched_pred_all], dtype=np.float64)
            ciou = box_iou_matrix(pa, ga)
            used_g = set()
            for pi, p in enumerate(unmatched_pred_all):
                gj = int(np.argmax(ciou[pi]))
                if ciou[pi, gj] >= match_iou and gj not in used_g:
                    used_g.add(gj)
                    confusion_pairs[(CORE4_NAMES[unmatched_gt_all[gj]["class_id"]], CORE4_NAMES[p["class_id"]])] += 1

    cls_summary = {}
    tot_tp = tot_fp = tot_fn = 0
    all_ious: list[float] = []
    for c in eval_classes:
        s = per_cls[c]
        tp, fp, fn = s["tp"], s["fp"], s["fn"]
        tot_tp += tp
        tot_fp += fp
        tot_fn += fn
        all_ious.extend(s["ious"])
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) else 0.0
        cls_summary[CORE4_NAMES[c]] = {
            "tp": tp,
            "fp": fp,
            "fn": fn,
            "gt_count": tp + fn,
            "pred_count": tp + fp,
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1": round(f1, 4),
            "mean_iou_tp": round(float(np.mean(s["ious"])), 4) if s["ious"] else None,
        }

    m_prec = tot_tp / (tot_tp + tot_fp) if (tot_tp + tot_fp) else 0.0
    m_rec = tot_tp / (tot_tp + tot_fn) if (tot_tp + tot_fn) else 0.0
    m_f1 = (2 * m_prec * m_rec / (m_prec + m_rec)) if (m_prec + m_rec) else 0.0
    size_out = {}
    for k, (tp_k, tot_k) in d40_size_buckets.items():
        size_out[k] = {"tp": tp_k, "gt": tot_k, "recall": round(tp_k / tot_k, 4) if tot_k else None}

    return {
        "conf_threshold": conf_thr,
        "match_iou": match_iou,
        "image_count": len(records),
        "per_class": cls_summary,
        "micro": {
            "tp": tot_tp,
            "fp": tot_fp,
            "fn": tot_fn,
            "precision": round(m_prec, 4),
            "recall": round(m_rec, 4),
            "f1": round(m_f1, 4),
            "mean_iou_tp": round(float(np.mean(all_ious)), 4) if all_ious else None,
        },
        "d40_size_recall_at_640px": size_out,
        "clean_negative_controls": {
            "clean_images": clean_imgs,
            "images_with_fp": clean_fp_imgs,
            "total_fp_boxes": clean_fp_boxes,
            "fp_per_image": round(clean_fp_boxes / clean_imgs, 4) if clean_imgs else None,
        },
        "repair_class4_emitted_boxes": repair_preds,
        "unscored_cross_class_emitted_boxes": dict(sorted(unscored_preds.items())),
        "cross_class_confusion_pairs_iou50": {f"{g}->{p}": n for (g, p), n in confusion_pairs.most_common()},
    }


def _draw_tile(rec: dict, title_note: str, show_conf: float = 0.25, tw: int = 430, th: int = 330) -> Image.Image:
    with Image.open(rec["image_path"]) as raw:
        img = ImageOps.exif_transpose(raw).convert("RGB")
    iw, ih = img.size
    scale = min(tw / iw, (th - 34) / ih)
    nw, nh = max(1, int(iw * scale)), max(1, int(ih * scale))
    canvas = Image.new("RGB", (tw, th), (13, 23, 18))
    ox = (tw - nw) // 2
    oy = 30 + ((th - 30 - nh) // 2)
    canvas.paste(img.resize((nw, nh), Image.Resampling.LANCZOS), (ox, oy))
    draw = ImageDraw.Draw(canvas)

    # GT in green (#4ADE80)
    for g in rec["gt"]:
        x1, y1, x2, y2 = g["bbox_xyxy"]
        draw.rectangle([ox + x1 * scale, oy + y1 * scale, ox + x2 * scale, oy + y2 * scale], outline=(74, 222, 128), width=2)
        draw.text((ox + x1 * scale + 2, max(30, oy + y1 * scale - 11)), f"GT:{CORE4_NAMES.get(g['class_id'], g['class_id'])}", fill=(74, 222, 128))

    # Preds in red (#F87171) or amber (#FBBF24) for Repair
    for p in rec["preds"]:
        if p["conf"] < show_conf:
            continue
        x1, y1, x2, y2 = p["bbox_xyxy"]
        color = (251, 191, 36) if p["class_id"] == 4 else (248, 113, 113)
        name = CORE4_NAMES.get(p["class_id"], "Repair" if p["class_id"] == 4 else str(p["class_id"]))
        draw.rectangle([ox + x1 * scale, oy + y1 * scale, ox + x2 * scale, oy + y2 * scale], outline=color, width=2)
        draw.text((ox + x1 * scale + 2, min(th - 12, oy + y2 * scale + 1)), f"{name} {p['conf']:.2f}", fill=color)

    draw.text((6, 7), title_note[:60], fill=(241, 245, 240))
    return canvas


def _save_sheet(items: list[tuple[dict, str]], title: str, out_path: Path, cols: int = 3) -> int:
    if not items:
        return 0
    rows = (len(items) + cols - 1) // cols
    tw, th, pad, hh = 430, 330, 12, 42
    sheet = Image.new("RGB", (cols * tw + (cols + 1) * pad, hh + rows * th + (rows + 1) * pad), (16, 29, 21))
    d = ImageDraw.Draw(sheet)
    d.text((pad, 13), f"{title} (n={len(items)})  |  Green=GT  Red=Pred(>=0.25)  Amber=Repair", fill=(172, 225, 175))
    for i, (rec, note) in enumerate(items):
        r, c = divmod(i, cols)
        sheet.paste(_draw_tile(rec, note, show_conf=0.25, tw=tw, th=th), (pad + c * (tw + pad), hh + pad + r * (th + pad)))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, format="JPEG", quality=90)
    return len(items)


def _select_visuals(dom_a: list[dict], dom_b: list[dict], out_vis: Path) -> dict:
    # Helper counts
    def d40_stats(r):
        gts = [g for g in r["gt"] if g["class_id"] == 3]
        prs = [p for p in r["preds"] if p["class_id"] == 3 and p["conf"] >= 0.25]
        if not gts:
            return 0, 0, len(prs)
        ga = np.array([g["bbox_xyxy"] for g in gts])
        pa = np.array([p["bbox_xyxy"] for p in prs]) if prs else np.zeros((0, 4))
        ious = box_iou_matrix(pa, ga)
        mg = set()
        for pi in range(len(prs)):
            j = int(np.argmax(ious[pi]))
            if ious[pi, j] >= 0.50:
                mg.add(j)
        return len(mg), len(gts) - len(mg), len(prs) - len(mg)

    # Domain A selections
    missed_a = [(r, f"{r['image_id']} FN_D40={fn}") for r in dom_a if (fn := d40_stats(r)[1]) > 0]
    missed_a.sort(key=lambda x: x[0]["image_id"])
    missed_a = missed_a[:9]

    clean_fp_a = []
    for r in dom_a:
        if len(r["gt"]) == 0:
            fp_cnt = sum(1 for p in r["preds"] if p["conf"] >= 0.25 and p["class_id"] in CORE4_NAMES)
            if fp_cnt > 0:
                max_c = max(p["conf"] for p in r["preds"] if p["conf"] >= 0.25 and p["class_id"] in CORE4_NAMES)
                clean_fp_a.append((max_c, r, f"{r['image_id']} FP={fp_cnt} max={max_c:.2f}"))
    clean_fp_a.sort(key=lambda x: x[0], reverse=True)
    clean_fp_a = [(r, note) for _, r, note in clean_fp_a[:9]]

    confuse_a = []
    for r in dom_a:
        for g in r["gt"]:
            for p in r["preds"]:
                if p["conf"] >= 0.25 and p["class_id"] in CORE4_NAMES and p["class_id"] != g["class_id"]:
                    iou = box_iou_matrix(np.array([p["bbox_xyxy"]]), np.array([g["bbox_xyxy"]]))[0, 0]
                    if iou >= 0.50:
                        confuse_a.append((r, f"{r['image_id']} {CORE4_NAMES[g['class_id']]}->{CORE4_NAMES[p['class_id']]}"))
                        break
            else:
                continue
            break
        if len(confuse_a) >= 9:
            break

    good_a = []
    for r in dom_a:
        if len(r["gt"]) >= 2 and d40_stats(r)[1] == 0:
            prs = [p for p in r["preds"] if p["conf"] >= 0.25 and p["class_id"] in CORE4_NAMES]
            if len(prs) == len(r["gt"]):
                # Verify all match
                tp_ok = True
                for g in r["gt"]:
                    cand = [p for p in prs if p["class_id"] == g["class_id"]]
                    if not cand or max(box_iou_matrix(np.array([p["bbox_xyxy"] for p in cand]), np.array([g["bbox_xyxy"]]))[:, 0]) < 0.50:
                        tp_ok = False
                        break
                if tp_ok:
                    good_a.append((r, f"{r['image_id']} {len(r['gt'])}/{len(r['gt'])} TP"))
        if len(good_a) >= 9:
            break

    # Domain B selections
    missed_b = [(r, f"{r['image_id']} TP={d40_stats(r)[0]} FN={d40_stats(r)[1]}") for r in dom_b if d40_stats(r)[1] > 0][:9]
    det_b = [(r, f"{r['image_id']} TP={d40_stats(r)[0]} FN={d40_stats(r)[1]}") for r in dom_b if d40_stats(r)[0] > 0][:9]
    crack_b = [
        (r, f"{r['image_id']} crack_preds={sum(1 for p in r['preds'] if p['conf']>=0.25 and p['class_id'] in (0,1,2))}")
        for r in dom_b
        if any(p["conf"] >= 0.25 and p["class_id"] in (0, 1, 2) for p in r["preds"])
    ][:9]

    hist_6 = [
        (r, f"{r['matches_historical_fixture']} -> {r['image_id']}")
        for r in (dom_a + dom_b)
        if r.get("matches_historical_fixture")
    ]

    counts = {
        "domain_a_missed_potholes.jpg": _save_sheet(missed_a, "Domain A Missed D40 Potholes", out_vis / "domain_a_missed_potholes.jpg"),
        "domain_a_false_positives_negatives.jpg": _save_sheet(clean_fp_a, "Domain A Clean-Road False Positives", out_vis / "domain_a_false_positives_negatives.jpg"),
        "domain_a_crack_confusion.jpg": _save_sheet(confuse_a, "Domain A Cross-Class Confusion (IoU>=0.50)", out_vis / "domain_a_crack_confusion.jpg"),
        "domain_a_good_detections.jpg": _save_sheet(good_a, "Domain A Exact Multi-Box TP Examples", out_vis / "domain_a_good_detections.jpg"),
        "domain_b_missed_potholes.jpg": _save_sheet(missed_b, "Domain B Close-Up Missed Potholes (D40 FN)", out_vis / "domain_b_missed_potholes.jpg"),
        "domain_b_detected_potholes.jpg": _save_sheet(det_b, "Domain B Close-Up Detected Potholes (D40 TP)", out_vis / "domain_b_detected_potholes.jpg"),
        "domain_b_unscored_cracks.jpg": _save_sheet(crack_b, "Domain B Unscored Crack Predictions (No Crack GT)", out_vis / "domain_b_unscored_cracks.jpg"),
        "historical_6_fixtures.jpg": _save_sheet(hist_6, "6 Historical Phase 1/5 Fixtures (Separated)", out_vis / "historical_6_fixtures.jpg"),
    }
    return counts


def run_domain_inference(
    model: YOLO,
    rows: list[dict],
    frozen_dir: Path,
    domain: str,
    device: str,
    imgsz: int,
    iou_nms: float,
    conf_raw: float,
    raw_out: Path,
) -> tuple[list[dict], dict]:
    dom_dir = frozen_dir / domain
    img_dir = dom_dir / "images"
    lbl_dir = dom_dir / "labels"

    if device.startswith("cuda"):
        torch.cuda.empty_cache()
        torch.cuda.reset_peak_memory_stats()

    # Warm-up on first 5 images (excluded from steady-state latency percentiles)
    for wr in rows[: min(5, len(rows))]:
        img_p = next(img_dir.glob(f"{wr['image_id']}.*"))
        model.predict(source=str(img_p), conf=conf_raw, iou=iou_nms, imgsz=imgsz, device=device, verbose=False)
    if device.startswith("cuda"):
        torch.cuda.synchronize()
        torch.cuda.reset_peak_memory_stats()

    results_list: list[dict] = []
    lat_ms: list[float] = []
    raw_out.parent.mkdir(parents=True, exist_ok=True)
    with raw_out.open("w", encoding="utf-8") as fh:
        for idx, row in enumerate(rows):
            iid = row["image_id"]
            img_p = next(img_dir.glob(f"{iid}.*"))
            lbl_p = lbl_dir / f"{iid}.txt"
            with Image.open(img_p) as im:
                w, h = ImageOps.exif_transpose(im).size
            gt = load_yolo_gt(lbl_p, w, h)

            if device.startswith("cuda"):
                torch.cuda.synchronize()
            t0 = time.perf_counter()
            res = model.predict(
                source=str(img_p),
                conf=conf_raw,
                iou=iou_nms,
                imgsz=imgsz,
                device=device,
                verbose=False,
            )[0]
            if device.startswith("cuda"):
                torch.cuda.synchronize()
            dt = (time.perf_counter() - t0) * 1000.0
            lat_ms.append(dt)

            preds = []
            if res.boxes is not None and len(res.boxes) > 0:
                xyxy = res.boxes.xyxy.cpu().numpy()
                confs = res.boxes.conf.cpu().numpy()
                clss = res.boxes.cls.cpu().numpy().astype(int)
                for b, c_val, cid in zip(xyxy, confs, clss):
                    preds.append(
                        {
                            "class_id": int(cid),
                            "class_name": str(model.names[int(cid)]),
                            "conf": round(float(c_val), 6),
                            "bbox_xyxy": [round(float(v), 2) for v in b],
                        }
                    )

            rec = {
                "image_id": iid,
                "domain_type": domain,
                "source_dataset": row["source_dataset"],
                "source_country": row["source_country"],
                "matches_historical_fixture": row.get("matches_historical_fixture", ""),
                "width": w,
                "height": h,
                "latency_ms": round(dt, 3),
                "gt": gt,
                "preds": preds,
            }
            # Persist compact JSONL without absolute local path
            fh.write(json.dumps(rec) + "\n")
            rec["image_path"] = str(img_p)
            results_list.append(rec)
            if (idx + 1) % 500 == 0 or (idx + 1) == len(rows):
                print(f"  [{domain}] evaluated {idx + 1}/{len(rows)} (last={dt:.1f} ms)", flush=True)

    peak_alloc = round(torch.cuda.max_memory_allocated() / (1024**2), 2) if device.startswith("cuda") else 0.0
    peak_resv = round(torch.cuda.max_memory_reserved() / (1024**2), 2) if device.startswith("cuda") else 0.0
    arr = np.array(lat_ms, dtype=np.float64)
    runtime = {
        "image_count": len(rows),
        "cold_first_image_ms": round(float(arr[0]), 2) if len(arr) else 0.0,
        "mean_ms": round(float(np.mean(arr)), 2) if len(arr) else 0.0,
        "p50_ms": round(float(np.percentile(arr, 50)), 2) if len(arr) else 0.0,
        "p95_ms": round(float(np.percentile(arr, 95)), 2) if len(arr) else 0.0,
        "min_ms": round(float(np.min(arr)), 2) if len(arr) else 0.0,
        "max_ms": round(float(np.max(arr)), 2) if len(arr) else 0.0,
        "total_wall_s": round(float(np.sum(arr)) / 1000.0, 2),
        "peak_vram_allocated_mib": peak_alloc,
        "peak_vram_reserved_mib": peak_resv,
    }
    return results_list, runtime


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Evaluate frozen YOLOv12s baseline on holdout_test_v1.")
    parser.add_argument("--frozen-dir", type=Path, default=DEFAULT_FROZEN)
    parser.add_argument("--weights", type=Path, default=DEFAULT_WEIGHTS)
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--conf-op", type=float, default=0.25)
    parser.add_argument("--conf-raw", type=float, default=0.001)
    parser.add_argument("--iou-nms", type=float, default=0.45)
    parser.add_argument("--imgsz", type=int, default=640)
    args = parser.parse_args(argv)

    print("1) Verifying frozen holdout checksums...", flush=True)
    n_chk, chk_digest = verify_frozen_checksums(args.frozen_dir)
    print(f"   OK: {n_chk} files verified, digest={chk_digest}", flush=True)

    print("2) Verifying model checkpoint hash & loading model...", flush=True)
    ckpt_sha = sha256_file(args.weights)
    ckpt_bytes = args.weights.stat().st_size
    device = "cuda:0" if torch.cuda.is_available() else "cpu"
    model = YOLO(str(args.weights))
    gpu_name = torch.cuda.get_device_name(0) if device.startswith("cuda") else "CPU"
    vram_total = round(torch.cuda.get_device_properties(0).total_memory / (1024**2), 1) if device.startswith("cuda") else 0.0
    print(f"   Loaded {args.weights.name} ({ckpt_bytes} B, sha256={ckpt_sha[:16]}...) on {device} ({gpu_name})", flush=True)
    print(f"   Model names: {model.names}", flush=True)

    manifest_rows = list(csv.DictReader((args.frozen_dir / "frozen_manifest.csv").open(encoding="utf-8")))
    rows_a = [r for r in manifest_rows if r["domain_type"] == "domain_a_forward_facing"]
    rows_b = [r for r in manifest_rows if r["domain_type"] == "domain_b_closeup"]

    # Quick parity check: verify conf=0.001 filtered >=0.25 matches direct conf=0.25 call
    test_img = next((args.frozen_dir / "domain_a_forward_facing" / "images").glob(f"{rows_a[0]['image_id']}.*"))
    r_direct = model.predict(source=str(test_img), conf=args.conf_op, iou=args.iou_nms, imgsz=args.imgsz, device=device, verbose=False)[0]
    r_low = model.predict(source=str(test_img), conf=args.conf_raw, iou=args.iou_nms, imgsz=args.imgsz, device=device, verbose=False)[0]
    n_direct = len(r_direct.boxes) if r_direct.boxes is not None else 0
    n_filt = int((r_low.boxes.conf >= args.conf_op).sum().item()) if r_low.boxes is not None and len(r_low.boxes) else 0
    print(f"   NMS parity check on {rows_a[0]['image_id']}: direct_0.25={n_direct}, raw_0.001_filtered={n_filt}", flush=True)

    args.output_dir.mkdir(parents=True, exist_ok=True)
    print("3) Evaluating Domain A (forward-facing, POTENTIAL RDD2022 OVERLAP)...", flush=True)
    dom_a_res, rt_a = run_domain_inference(
        model, rows_a, args.frozen_dir, "domain_a_forward_facing", device, args.imgsz, args.iou_nms, args.conf_raw,
        args.output_dir / "raw" / "domain_a_predictions_raw.jsonl",
    )

    print("4) Evaluating Domain B (close-up WFP, D40 GT only, unseen for RDD2022 model)...", flush=True)
    dom_b_res, rt_b = run_domain_inference(
        model, rows_b, args.frozen_dir, "domain_b_closeup", device, args.imgsz, args.iou_nms, args.conf_raw,
        args.output_dir / "raw" / "domain_b_predictions_raw.jsonl",
    )

    print("5) Computing exact metrics & COCO 101-point AP curves...", flush=True)
    dom_a_no_hist = [r for r in dom_a_res if not r.get("matches_historical_fixture")]
    dom_a_india = [r for r in dom_a_res if r["source_country"] == "India"]
    dom_a_japan = [r for r in dom_a_res if r["source_country"] == "Japan"]
    dom_a_czech = [r for r in dom_a_res if r["source_country"] == "Czech"]
    dom_b_no_hist = [r for r in dom_b_res if not r.get("matches_historical_fixture")]

    def build_domain_metrics(recs: list[dict], eval_classes: list[int]) -> dict:
        op = eval_operating_point(recs, eval_classes, conf_thr=args.conf_op, match_iou=0.50, imgsz=args.imgsz)
        ap = {CORE4_NAMES[c]: eval_class_ap(recs, c) for c in eval_classes}
        ap50s = [v["ap50"] for v in ap.values() if v["ap50"] is not None]
        ap95s = [v["ap50_95"] for v in ap.values() if v["ap50_95"] is not None]
        return {
            "operating_point_conf025": op,
            "ap_conf001_iou_nms045": {
                "per_class": ap,
                "mAP50": round(float(np.mean(ap50s)), 4) if ap50s else None,
                "mAP50_95": round(float(np.mean(ap95s)), 4) if ap95s else None,
            },
        }

    # Descriptive Domain B recall curve (NOT tuning thresholds on holdout!)
    dom_b_desc_thresholds = {}
    for t in (0.05, 0.10, 0.25, 0.50):
        ev = eval_operating_point(dom_b_res, [3], conf_thr=t, match_iou=0.50, imgsz=args.imgsz)
        dom_b_desc_thresholds[f"{t:.2f}"] = ev["per_class"]["D40"]

    print("6) Generating visual error & comparison contact sheets...", flush=True)
    vis_counts = _select_visuals(dom_a_res, dom_b_res, args.output_dir / "visuals")

    # Individual summary of the 6 historical benchmark fixtures
    hist_summary = []
    for r in (dom_a_res + dom_b_res):
        if r.get("matches_historical_fixture"):
            hist_summary.append({
                "fixture": r["matches_historical_fixture"],
                "image_id": r["image_id"],
                "domain_type": r["domain_type"],
                "gt_classes": [CORE4_NAMES.get(g["class_id"], str(g["class_id"])) for g in r["gt"]],
                "pred_classes_conf025": [
                    f"{p['class_name']}:{p['conf']:.3f}"
                    for p in r["preds"] if p["conf"] >= args.conf_op
                ],
            })

    summary = {
        "evaluated_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "model": {
            "id": "rezzzq/yolo12s-road-damage-rdd2022",
            "weights_filename": args.weights.name,
            "weights_size_bytes": ckpt_bytes,
            "weights_sha256": ckpt_sha,
            "classes": model.names,
            "ultralytics_version": __import__("ultralytics").__version__,
        },
        "hardware": {
            "device": device,
            "gpu_name": gpu_name,
            "vram_total_mib": vram_total,
            "torch_version": torch.__version__,
        },
        "inference_settings": {
            "batch_size": 1,
            "imgsz": args.imgsz,
            "iou_nms": args.iou_nms,
            "conf_operating_point": args.conf_op,
            "conf_ap_raw_pass": args.conf_raw,
            "ap_note": "Exact 101-point COCO AP computed using iou_nms=0.45 (matching production NMS; Ultralytics val defaults to 0.70).",
            "nms_parity_check": {"image_id": rows_a[0]["image_id"], "direct_025": n_direct, "raw_filtered_025": n_filt},
        },
        "frozen_holdout_verification": {
            "checksums_verified": n_chk,
            "mismatches": 0,
            "checksums_sha256_digest": chk_digest,
        },
        "runtime": {
            "domain_a_forward_facing": rt_a,
            "domain_b_closeup": rt_b,
        },
        "domain_a_all_3156_POTENTIAL_OVERLAP": build_domain_metrics(dom_a_res, [0, 1, 2, 3]),
        "domain_a_excl_5_hist_3151_POTENTIAL_OVERLAP": build_domain_metrics(dom_a_no_hist, [0, 1, 2, 3]),
        "domain_a_slices_POTENTIAL_OVERLAP": {
            "India_1155": build_domain_metrics(dom_a_india, [0, 1, 2, 3]),
            "Japan_1579": build_domain_metrics(dom_a_japan, [0, 1, 2, 3]),
            "Czech_422": build_domain_metrics(dom_a_czech, [0, 1, 2, 3]),
        },
        "domain_b_all_100_D40_ONLY": build_domain_metrics(dom_b_res, [3]),
        "domain_b_excl_1_hist_99_D40_ONLY": build_domain_metrics(dom_b_no_hist, [3]),
        "domain_b_d40_descriptive_thresholds_not_tuned": dom_b_desc_thresholds,
        "historical_6_fixtures_individual": hist_summary,
        "visual_contact_sheets": vis_counts,
    }

    out_json = args.output_dir / "baseline_metrics.json"
    out_json.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(f"DONE. Wrote {out_json}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
