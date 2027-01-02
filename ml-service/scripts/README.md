# Reusable training scripts

## BUSI breast ultrasound

The dataset must contain `benign/`, `malignant/`, and `normal/` directories. The trainer recursively reads JPG/JPEG/PNG images and excludes mask files including BUSI's multiple-mask forms such as `*_mask_1.png`. It creates a deterministic stratified image-level 80/20 train/validation split, trains ImageNet-initialized EfficientNet-B0 with class-weighted cross-entropy, and selects the checkpoint by validation macro-F1. The three output files go to `ml-service/models/breast-ultrasound/`.

### Local GPU (PowerShell, from the repository root)

```powershell
python .\ml-service\scripts\train_breast_ultrasound.py `
  --data-dir "D:\datasets\Dataset_BUSI_with_GT" `
  --device cuda `
  --epochs 20 `
  --batch-size 16
```

Use `--device cpu` for CPU training, `--seed 20270101` to reproduce the default split, and `--no-pretrained` only when ImageNet weights are unavailable or intentionally not used. CUDA-enabled PyTorch/torchvision must already be installed in the active environment.

### Google Colab

Clone/upload the repository and mount Drive if the BUSI dataset is stored there, then run:

```python
!python /content/Health-Nova-AI/ml-service/scripts/train_breast_ultrasound.py \
  --data-dir "/content/drive/MyDrive/Dataset_BUSI_with_GT" \
  --device cuda --epochs 20 --batch-size 16
```

Download or copy these generated files back into the same repository directory after training:

```text
ml-service/models/breast-ultrasound/best_checkpoint.pt
ml-service/models/breast-ultrasound/idx_to_class.json
ml-service/models/breast-ultrasound/evaluation_metrics.json
```

The split is image-level; it does not assert patient-level independence. Review dataset licensing and provenance before use. Checkpoints are excluded from Git by the repository `.gitignore`.

## Retinal fundus diabetic retinopathy

The trainer reads the `image`, `dr_grade`, and `dr_grade_name` columns from the DR-Grading Parquet training shard. It uses only the fundus image and grade; the card's synthetic demographic/context fields are ignored. Grades map to `no_dr`, `mild`, `moderate`, `severe`, and `proliferative_dr`. A fresh seeded stratified 80/20 image-level split is made from the supplied training shard. The dataset card states Apache-2.0 and identifies its images as APTOS-derived; retain the dataset attribution and review source terms.

```powershell
python .\ml-service\scripts\train_retinal_fundus.py `
  --data-file "D:\hn-ml\datasets\retinal-fundus\train.parquet" `
  --device cuda `
  --epochs 12 `
  --batch-size 16
```

Use `--device cpu` on a CPU-only host. Outputs are written to `ml-service/models/retinal-fundus/`.
