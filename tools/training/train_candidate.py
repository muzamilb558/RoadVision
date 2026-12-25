"""Isolated, reproducible Ultralytics trainer for Phase 6F candidates (YOLO11s / YOLO26s).

Saves all weights, logs, plots, and run metadata under gitignored `experiments/phase_6f/`.
Never modifies production weights, `.venv/`, `backend/`, `frontend/`, or `frozen/holdout_test/`.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import os
import sys
import time
import traceback
from datetime import datetime, timezone
from pathlib import Path

import torch
import ultralytics
from ultralytics import YOLO

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PROJECT_DIR = PROJECT_ROOT / "experiments" / "phase_6f" / "runs"
WEIGHTS_CACHE_DIR = PROJECT_ROOT / "experiments" / "phase_6f" / "pretrained"


class NaNAbortError(RuntimeError):
    """Raised immediately when any training or validation loss becomes NaN or Inf."""


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _to_finite_dict(mapping) -> tuple[dict[str, float | str], list[str]]:
    parsed: dict[str, float | str] = {}
    bad: list[str] = []
    if not mapping:
        return parsed, bad
    items = mapping.items() if isinstance(mapping, dict) else enumerate(mapping)
    for k, v in items:
        key = str(k)
        try:
            fv = float(v.detach().cpu().item() if hasattr(v, "detach") else v)
        except (TypeError, ValueError):
            parsed[key] = repr(v)
            continue
        if math.isfinite(fv):
            parsed[key] = round(fv, 6)
        else:
            parsed[key] = str(fv)
            bad.append(f"{key}={fv}")
    return parsed, bad


def _write_json(path: Path, payload: dict) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Train one Phase 6F candidate model reproducibly.")
    parser.add_argument("--arch", choices=["yolo11s", "yolo26s", "yolo11n", "yolo26n"], required=True)
    parser.add_argument("--data-yaml", type=Path, required=True)
    parser.add_argument("--run-name", type=str, required=True)
    parser.add_argument("--project-dir", type=Path, default=DEFAULT_PROJECT_DIR)
    parser.add_argument("--epochs", type=int, default=15)
    parser.add_argument("--batch", type=int, default=4)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--lr0", type=float, default=0.01)
    parser.add_argument("--optimizer", type=str, default="auto")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--patience", type=int, default=10)
    parser.add_argument("--mosaic", type=float, default=0.8)
    parser.add_argument("--close-mosaic", type=int, default=5)
    parser.add_argument("--no-amp", action="store_true")
    parser.add_argument("--resume-ckpt", type=Path, default=None)
    parser.add_argument("--stop-on-nan", action="store_true", help="Abort immediately if any train/val loss becomes NaN or Inf.")
    parser.add_argument("--coco-only", action="store_true", help="Assert initial checkpoint is COCO-pretrained (80 classes, coco.yaml).")
    args = parser.parse_args(argv)

    # Guardrail: forbid any active YAML path or referenced manifest line pointing to holdout/frozen
    yaml_active = "\n".join(
        ln for ln in args.data_yaml.read_text(encoding="utf-8").splitlines()
        if not ln.strip().startswith("#")
    )
    if "holdout_test" in yaml_active.lower() or "frozen" in yaml_active.lower():
        raise RuntimeError(f"SECURITY GUARD: Refusing to train with YAML referencing holdout/frozen: {args.data_yaml}")
    for ln in yaml_active.splitlines():
        if ln.startswith(("train:", "val:")):
            target = Path(ln.split(":", 1)[1].strip())
            if target.is_file():
                body = target.read_text(encoding="utf-8").lower()
                if "holdout_test" in body or "frozen" in body:
                    raise RuntimeError(f"SECURITY GUARD: Manifest {target} references holdout/frozen!")

    WEIGHTS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    args.project_dir.mkdir(parents=True, exist_ok=True)

    device = 0 if torch.cuda.is_available() else "cpu"
    if device == 0:
        torch.cuda.empty_cache()
        torch.cuda.reset_peak_memory_stats()

    ckpt_path = args.resume_ckpt if args.resume_ckpt else (WEIGHTS_CACHE_DIR / f"{args.arch}.pt")
    if args.coco_only:
        if args.resume_ckpt is not None:
            raise RuntimeError("SECURITY GUARD: --coco-only cannot be combined with --resume-ckpt.")
        if "rdd2022" in str(ckpt_path).lower() or "backend" in str(ckpt_path).lower():
            raise RuntimeError(f"SECURITY GUARD: Refusing non-COCO checkpoint: {ckpt_path}")
    init_sha = sha256_file(ckpt_path) if ckpt_path.is_file() else None
    model = YOLO(str(ckpt_path))
    init_nc = len(model.names) if isinstance(getattr(model, "names", None), dict) else None
    init_data = None
    if isinstance(getattr(model, "ckpt", None), dict):
        targs = model.ckpt.get("train_args", {})
        if isinstance(targs, dict):
            init_data = targs.get("data")
    if args.coco_only:
        if init_nc != 80 or not (init_data and "coco" in str(init_data).lower()):
            raise RuntimeError(
                f"SECURITY GUARD: Expected COCO-pretrained checkpoint (80 classes, coco dataset), "
                f"got nc={init_nc}, train_args.data={init_data!r} from {ckpt_path}"
            )

    run_dir = args.project_dir / args.run_name
    run_dir.mkdir(parents=True, exist_ok=True)
    status_path = run_dir / "status.json"
    events_path = run_dir / "events.log"
    nan_path = run_dir / "nan_abort.json"

    def _log_event(msg: str) -> None:
        line = f"[{_utc_now()}] {msg}"
        with events_path.open("a", encoding="utf-8") as fh:
            fh.write(line + "\n")
        print(line, flush=True)

    t0 = time.perf_counter()
    state = {"epoch_start_t": t0, "last_epoch_end_t": t0, "epochs_completed": 0, "nan_detected": False}

    def _abort_nan(stage: str, epoch: int, bad: list[str], snapshot: dict) -> None:
        state["nan_detected"] = True
        payload = {
            "state": "aborted_nan",
            "aborted_at_utc": _utc_now(),
            "pid": os.getpid(),
            "run_name": args.run_name,
            "stage": stage,
            "epoch_1based": epoch,
            "bad_values": bad,
            "snapshot": snapshot,
            "elapsed_s": round(time.perf_counter() - t0, 2),
        }
        _write_json(nan_path, payload)
        _write_json(status_path, payload)
        _log_event(f"NAN ABORT at {stage} epoch={epoch}: {', '.join(bad)}")
        raise NaNAbortError(f"Non-finite loss detected at {stage} epoch {epoch}: {', '.join(bad)}")

    def _on_train_batch_end(trainer) -> None:
        if not args.stop_on_nan:
            return
        ep = int(getattr(trainer, "epoch", 0)) + 1
        li_vals, li_bad = _to_finite_dict(getattr(trainer, "loss_items", None))
        tl_vals, tl_bad = _to_finite_dict(getattr(trainer, "tloss", None))
        bad = [f"loss_items.{b}" for b in li_bad] + [f"tloss.{b}" for b in tl_bad]
        if bad:
            trainer.stop = True
            _abort_nan("on_train_batch_end", ep, bad, {"loss_items": li_vals, "tloss": tl_vals})

    def _on_train_epoch_end(trainer) -> None:
        if not args.stop_on_nan:
            return
        ep = int(getattr(trainer, "epoch", 0)) + 1
        tl_vals, tl_bad = _to_finite_dict(getattr(trainer, "tloss", None))
        if tl_bad:
            trainer.stop = True
            _abort_nan("on_train_epoch_end", ep, [f"tloss.{b}" for b in tl_bad], {"tloss": tl_vals})

    def _on_fit_epoch_end(trainer) -> None:
        now = time.perf_counter()
        ep = int(getattr(trainer, "epoch", 0)) + 1
        ep_dur = now - state["last_epoch_end_t"]
        state["last_epoch_end_t"] = now
        state["epochs_completed"] = ep

        tloss_raw = trainer.label_loss_items(trainer.tloss) if getattr(trainer, "tloss", None) is not None else {}
        tl_vals, tl_bad = _to_finite_dict(tloss_raw)
        mt_vals, mt_bad = _to_finite_dict(getattr(trainer, "metrics", None))
        csv_bad: list[str] = []
        csv_last: dict[str, str] = {}
        csv_path = run_dir / "results.csv"
        if csv_path.is_file():
            with csv_path.open(encoding="utf-8") as fh:
                rows = list(csv.DictReader(fh))
            if rows:
                csv_last = {k.strip(): v.strip() for k, v in rows[-1].items() if k}
                for ck, cv in csv_last.items():
                    if "loss" in ck.lower():
                        try:
                            if not math.isfinite(float(cv)):
                                csv_bad.append(f"results_csv.{ck}={cv}")
                        except ValueError:
                            csv_bad.append(f"results_csv.{ck}={cv}")

        peak_alloc_now = round(torch.cuda.max_memory_allocated() / (1024**2), 2) if device == 0 else 0.0
        peak_resv_now = round(torch.cuda.max_memory_reserved() / (1024**2), 2) if device == 0 else 0.0

        loss_bad = [f"train.{b}" for b in tl_bad] + [f"val.{b}" for b in mt_bad if "loss" in b.lower()] + csv_bad
        if args.stop_on_nan and loss_bad:
            trainer.stop = True
            _abort_nan("on_fit_epoch_end", ep, loss_bad, {"train_losses": tl_vals, "val_metrics": mt_vals, "csv_last": csv_last})

        payload = {
            "state": "running",
            "updated_at_utc": _utc_now(),
            "pid": os.getpid(),
            "run_name": args.run_name,
            "arch": args.arch,
            "epoch": ep,
            "epochs_total": args.epochs,
            "elapsed_s": round(now - t0, 2),
            "last_epoch_s": round(ep_dur, 2),
            "peak_vram_allocated_mib": peak_alloc_now,
            "peak_vram_reserved_mib": peak_resv_now,
            "train_losses": tl_vals,
            "val_metrics": mt_vals,
            "nan_detected": False,
        }
        _write_json(status_path, payload)
        _log_event(
            f"EPOCH {ep}/{args.epochs} ({ep_dur:.1f}s) VRAM={peak_alloc_now:.0f}/{peak_resv_now:.0f} MiB "
            f"tr_loss={tl_vals} val_metrics={mt_vals}"
        )

    model.add_callback("on_train_batch_end", _on_train_batch_end)
    model.add_callback("on_train_epoch_end", _on_train_epoch_end)
    model.add_callback("on_fit_epoch_end", _on_fit_epoch_end)

    _write_json(
        status_path,
        {
            "state": "running",
            "started_at_utc": _utc_now(),
            "updated_at_utc": _utc_now(),
            "pid": os.getpid(),
            "run_name": args.run_name,
            "arch": args.arch,
            "epoch": 0,
            "epochs_total": args.epochs,
            "init_weights": str(ckpt_path),
            "init_weights_sha256": init_sha,
            "init_weights_nc": init_nc,
            "init_weights_data": init_data,
            "amp": not args.no_amp,
            "stop_on_nan": args.stop_on_nan,
            "nan_detected": False,
        },
    )
    _log_event(
        f"Starting Phase 6F run '{args.run_name}' (pid={os.getpid()}): arch={args.arch} "
        f"epochs={args.epochs} batch={args.batch} imgsz={args.imgsz} amp={not args.no_amp} "
        f"stop_on_nan={args.stop_on_nan} coco_only={args.coco_only} seed={args.seed} device={device} "
        f"init_sha256={init_sha}"
    )

    train_kwargs = dict(
        data=str(args.data_yaml.resolve()),
        epochs=args.epochs,
        batch=args.batch,
        imgsz=args.imgsz,
        device=device,
        project=str(args.project_dir.resolve()),
        name=args.run_name,
        exist_ok=True,
        seed=args.seed,
        deterministic=True,
        amp=not args.no_amp,
        workers=args.workers,
        cache=False,
        optimizer=args.optimizer,
        lr0=args.lr0,
        patience=args.patience,
        mosaic=args.mosaic,
        close_mosaic=min(args.close_mosaic, max(1, args.epochs // 3)),
        save=True,
        save_period=-1,
        plots=True,
        verbose=False,
    )
    if args.resume_ckpt:
        train_kwargs["resume"] = True

    try:
        model.train(**train_kwargs)
    except NaNAbortError as exc:
        print(f"\n[STOPPED] {exc}\n", file=sys.stderr, flush=True)
        return 42
    except Exception as exc:
        _write_json(
            status_path,
            {
                "state": "failed",
                "failed_at_utc": _utc_now(),
                "pid": os.getpid(),
                "run_name": args.run_name,
                "error": repr(exc),
                "traceback": traceback.format_exc(),
                "elapsed_s": round(time.perf_counter() - t0, 2),
            },
        )
        _log_event(f"FAILED: {exc!r}")
        raise

    wall_s = time.perf_counter() - t0

    peak_alloc = round(torch.cuda.max_memory_allocated() / (1024**2), 2) if device == 0 else 0.0
    peak_resv = round(torch.cuda.max_memory_reserved() / (1024**2), 2) if device == 0 else 0.0

    best_pt = run_dir / "weights" / "best.pt"
    last_pt = run_dir / "weights" / "last.pt"

    # Final full-history NaN check on results.csv
    csv_nan_hits: list[str] = []
    csv_path = run_dir / "results.csv"
    epochs_ran = state["epochs_completed"]
    if csv_path.is_file():
        with csv_path.open(encoding="utf-8") as fh:
            rows = list(csv.DictReader(fh))
        epochs_ran = len(rows)
        for r in rows:
            ep_s = r.get("epoch", "?").strip()
            for ck, cv in r.items():
                if ck and "loss" in ck.lower():
                    try:
                        if not math.isfinite(float(cv.strip())):
                            csv_nan_hits.append(f"ep{ep_s}:{ck.strip()}={cv.strip()}")
                    except ValueError:
                        csv_nan_hits.append(f"ep{ep_s}:{ck.strip()}={cv.strip()}")

    meta = {
        "run_name": args.run_name,
        "completed_at_utc": _utc_now(),
        "arch": args.arch,
        "init_weights": {
            "path": str(ckpt_path),
            "sha256": init_sha,
            "nc": init_nc,
            "train_args_data": init_data,
        },
        "data_yaml": str(args.data_yaml.relative_to(PROJECT_ROOT)).replace("\\", "/") if args.data_yaml.is_relative_to(PROJECT_ROOT) else str(args.data_yaml),
        "hyperparameters": {
            "epochs": args.epochs,
            "epochs_ran": epochs_ran,
            "batch": args.batch,
            "imgsz": args.imgsz,
            "lr0": args.lr0,
            "optimizer": args.optimizer,
            "seed": args.seed,
            "amp": not args.no_amp,
            "workers": args.workers,
            "patience": args.patience,
            "mosaic": args.mosaic,
            "close_mosaic": train_kwargs["close_mosaic"],
            "stop_on_nan": args.stop_on_nan,
        },
        "loss_integrity": {
            "nan_detected": bool(state["nan_detected"] or csv_nan_hits),
            "csv_nan_hits": csv_nan_hits,
        },
        "software": {
            "python": sys.version.split()[0],
            "torch": torch.__version__,
            "ultralytics": ultralytics.__version__,
            "cuda_available": torch.cuda.is_available(),
            "bf16_supported": torch.cuda.is_bf16_supported() if torch.cuda.is_available() else False,
            "gpu_name": torch.cuda.get_device_name(0) if device == 0 else "CPU",
        },
        "training_runtime": {
            "wall_time_s": round(wall_s, 2),
            "sec_per_epoch": round(wall_s / max(epochs_ran, 1), 2),
            "peak_vram_allocated_mib": peak_alloc,
            "peak_vram_reserved_mib": peak_resv,
        },
        "artifacts": {
            "best_pt_exists": best_pt.is_file(),
            "best_pt_size_bytes": best_pt.stat().st_size if best_pt.is_file() else 0,
            "best_pt_sha256": sha256_file(best_pt) if best_pt.is_file() else None,
            "last_pt_sha256": sha256_file(last_pt) if last_pt.is_file() else None,
        },
    }
    _write_json(run_dir / "run_metadata.json", meta)
    _write_json(
        status_path,
        {
            "state": "completed_with_nan" if csv_nan_hits else "completed",
            "completed_at_utc": _utc_now(),
            "pid": os.getpid(),
            "run_name": args.run_name,
            "epoch": epochs_ran,
            "epochs_total": args.epochs,
            "elapsed_s": round(wall_s, 2),
            "peak_vram_allocated_mib": peak_alloc,
            "peak_vram_reserved_mib": peak_resv,
            "nan_detected": bool(csv_nan_hits),
            "csv_nan_hits": csv_nan_hits,
            "best_pt_sha256": meta["artifacts"]["best_pt_sha256"],
        },
    )
    _log_event(
        f"COMPLETED run '{args.run_name}' epochs_ran={epochs_ran}/{args.epochs} "
        f"wall={wall_s:.1f}s nan_hits={len(csv_nan_hits)} best_sha256={meta['artifacts']['best_pt_sha256']}"
    )
    print(json.dumps(meta, indent=2), flush=True)
    return 42 if csv_nan_hits else 0


if __name__ == "__main__":
    sys.exit(main())
