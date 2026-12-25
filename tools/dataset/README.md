# RoadVision 2.0 Dataset Engineering Tooling (`tools/dataset/`)

Isolated, standard-library-first dataset pipeline for **Phase 6D** (uses existing Pillow/NumPy from `.venv/` without installing or upgrading PyTorch, CUDA, Ultralytics, or FastAPI packages).

## End-to-End Reproduction Commands (PowerShell, Project Root)

```powershell
# 1. Read-only inspection of official source metadata & licenses
.\.venv\Scripts\python.exe -m tools.dataset.inspect_sources

# 2. Resume-safe checksum-verified pilot download (~2.0 GiB total: WFP + RDD2022 Czech/India/Japan)
.\.venv\Scripts\python.exe -m tools.dataset.download_datasets --countries Czech India Japan --workers 6

# 3. Inventory immutable raw images + SHA-256 + 64-bit dHash
.\.venv\Scripts\python.exe -m tools.dataset.inventory

# 4. Validate Pascal VOC XML / YOLO TXT annotations (quarantines invalid entries without silent repair)
.\.venv\Scripts\python.exe -m tools.dataset.validate_annotations

# 5. Cross-source exact SHA-256 + 64-bit dHash dedup + Phase 1/5 fixture overlap check
.\.venv\Scripts\python.exe -m tools.dataset.deduplicate --near-threshold 4 --review-threshold 8

# 6. Build separate Domain A and Domain B group-disjoint splits (target 70/15/15)
.\.venv\Scripts\python.exe -m tools.dataset.build_splits --seed 42 --train-ratio 0.70 --val-ratio 0.15

# 7. Write master_manifest.csv + schema documentation
.\.venv\Scripts\python.exe -m tools.dataset.build_manifest

# 8. Freeze immutable holdout test set with SHA-256 checksums & access policy
.\.venv\Scripts\python.exe -m tools.dataset.freeze_holdout

# 9. Compute JSON statistics report
.\.venv\Scripts\python.exe -m tools.dataset.generate_statistics

# 10. Generate ground-truth annotated contact sheets & verify XML/YOLO parity
.\.venv\Scripts\python.exe -m tools.dataset.generate_contact_sheets --seed 42 --per-sheet 9
```

All commands support `--dry-run` where applicable (inspection, download, inventory, annotation validation).
Raw downloads, extracted images, manifests, splits, and contact sheets live under `datasets/` (gitignored).
