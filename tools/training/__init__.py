"""RoadVision Phase 6F isolated dual-domain training & validation tooling.

Strictly reads `datasets/roadvision_v2/splits/train/` and `splits/validation/`.
Frozen holdout (`frozen/holdout_test/`) is NEVER referenced during training,
augmentation, hyperparameter selection, or early stopping.
"""
