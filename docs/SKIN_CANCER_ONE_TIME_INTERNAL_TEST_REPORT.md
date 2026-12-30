# Skin Cancer One-Time Internal Test Evaluation

**Evaluation:** frozen MobileNetV2, one inference pass over a predeclared screened HAM10000 test subset
**Run window (UTC):** 2026-12-30 10:30:32–10:31:13
**Inference passes:** one
**Training, fine-tuning, threshold tuning, and checkpoint selection:** not performed
**Conclusion:** a same-source, candidate-screened internal estimate only; no patient-independent, external, clinical, or diagnostic claim

## Pre-inference safety gate

All required checks passed before the model forward pass:

| Gate | Result | Evidence |
|---|---|---|
| Original split sizes | PASS | Train 7,010; validation 1,502; test 1,503; no repeated image IDs across these manifests. |
| Exact selected allow-list | PASS | 1,419 unique test image IDs, reproduced as the original test rows minus the union of test IDs linked by unresolved candidate edges to train or validation. |
| Affected image exclusion | PASS | All 84 affected test IDs excluded. |
| Development-link check | PASS | Zero unresolved candidate edges connect a selected test image to train or validation. |
| Class representation | PASS | All seven classes remain; counts are listed below. |
| Checkpoint identity | PASS | SHA-256 matches the recorded adapter pin and frozen checkpoint record. |
| Architecture and state | PASS | Epoch-8 MobileNetV2 with seven-output linear classifier; checkpoint state loaded strictly. No forward pass occurred during the gate. |
| Preprocessing and mapping | PASS | Matches the training configuration: RGB, 224 × 224 resize, tensor conversion, ImageNet normalization, and the original seven-class order. |
| Evaluation-only execution | PASS | `eval()` plus `torch.inference_mode()`; no optimizer, backward pass, parameter update, test augmentation, or test-time expansion. |
| Prior test use | PASS based on saved records | Training config and experiment summary say the test manifest was not accessed; validation analysis also records no test-manifest access. The training script loads train and validation only. |
| Source files | PASS | Every selected file matched its test-manifest SHA-256 and decoded as JPEG before inference. |

The allow-list rule was fixed before inference: select rows from `manifests/test.csv` whose image IDs do not occur as the test endpoint of any unresolved edge to a train or validation endpoint. The selected IDs were sorted by image ID for the allow-list artifact. This removed 84 images and left 1,419. No original manifest was changed.

## Dataset and reproducibility identifiers

### Selected subset

| Class | Images |
|---|---:|
| AKIEC | 49 |
| BCC | 69 |
| BKL | 158 |
| DF | 16 |
| MEL | 147 |
| NV | 959 |
| VASC | 21 |
| **Total** | **1,419** |

### Hashes

| Artifact | SHA-256 |
|---|---|
| Checkpoint `best_checkpoint.pt` | `70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229` |
| Original `manifests/test.csv` | `f9eaef637c08d7ce6bb6f64701726d2dc621297bd137daa6055055008ed2783d` |
| Screened `screened_allowlist.csv` | `fda15521ec39377dd4a91f48dda9ba06d0f60800cad0d654bf98006d3c9d3a0a` |
| Unresolved candidate edge input | `402921fab95b91a38dff6b6cb72e671fbd8ad0e2382d86c98cb0ec6ce89781a7` |
| Training `experiment_config.json` | `6457e3d393b102cf3cfee70657ed1f723261ef9475add6cec53e13690754a654` |
| Evaluation `evaluation_config.json` | `40e4270f7e75374cc2ee81a41eb4989af4bf81f7f1b926537f1006ac4bcc839a` |
| Image-level prediction artifact | `4d0785796484fac901f807a049024e8e88239c0b651ed9c008c9e21a1a8799f7` |

### Execution configuration

- Architecture: MobileNetV2 with the verified seven-class classifier; strict checkpoint state loading succeeded.
- Device: CPU; eight torch threads; batch size 8; no data-loader workers.
- Preprocessing: PIL RGB conversion, `Resize((224,224))`, `ToTensor()`, then `Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])`. No augmentation.
- Class order: AKIEC, BCC, BKL, DF, MEL, NV, VASC.
- Software: Python 3.12.10, torch 2.14.1+cpu, torchvision 0.29.1+cpu, NumPy 2.5.5, Pillow 13.0.0.
- Elapsed inference/evaluation time: approximately 41.4 seconds.

## Results

All 1,419 selected images produced one finite seven-class score vector. There were **zero inference failures**. The saved prediction artifact has 1,419 unique IDs and matches the allow-list IDs exactly. All classes had positive support and positive prediction counts, so the reported precision, recall, F1, sensitivity, specificity, and one-vs-rest ROC-AUC values are defined; no undefined metric was replaced with a numeric value.

| Metric | Result |
|---|---:|
| Accuracy | 0.7745 |
| Macro precision | 0.5369 |
| Macro recall | 0.5094 |
| Macro F1 | 0.5120 |
| Weighted precision | 0.7849 |
| Weighted recall | 0.7745 |
| Weighted F1 | 0.7777 |
| Macro one-vs-rest ROC-AUC | 0.9314 |

### Per-class metrics

| Class | Support | Precision | Recall / sensitivity | F1 | Specificity | ROC-AUC OVR | FP | FN |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| AKIEC | 49 | 0.3425 | 0.5102 | 0.4098 | 0.9650 | 0.9515 | 48 | 24 |
| BCC | 69 | 0.4253 | 0.5362 | 0.4744 | 0.9630 | 0.9469 | 50 | 32 |
| BKL | 158 | 0.4765 | 0.5127 | 0.4939 | 0.9294 | 0.8901 | 89 | 77 |
| DF | 16 | 0.2222 | 0.1250 | 0.1600 | 0.9950 | 0.9508 | 7 | 14 |
| MEL | 147 | 0.5118 | 0.4422 | 0.4745 | 0.9513 | 0.8786 | 62 | 82 |
| NV | 959 | 0.9340 | 0.9155 | 0.9247 | 0.8652 | 0.9545 | 62 | 81 |
| VASC | 21 | 0.8462 | 0.5238 | 0.6471 | 0.9986 | 0.9474 | 2 | 10 |

ROC AUC is one-vs-rest for each class. The full ROC curve coordinates for all seven classes (9,939 threshold points) are saved in the restricted artifact; no threshold was selected or tuned from these curves.

### Confusion matrix

Rows are true labels; columns are predicted labels, in the class order above.

| True \ Predicted | AKIEC | BCC | BKL | DF | MEL | NV | VASC |
|---|---:|---:|---:|---:|---:|---:|---:|
| AKIEC | 25 | 5 | 12 | 0 | 6 | 1 | 0 |
| BCC | 9 | 37 | 17 | 0 | 2 | 4 | 0 |
| BKL | 17 | 11 | 81 | 2 | 20 | 27 | 0 |
| DF | 1 | 0 | 7 | 2 | 0 | 6 | 0 |
| MEL | 17 | 18 | 27 | 2 | 65 | 18 | 0 |
| NV | 4 | 12 | 26 | 3 | 34 | 878 | 2 |
| VASC | 0 | 4 | 0 | 0 | 0 | 6 | 11 |

## Error analysis

There were **320 misclassified images** (22.6%). The most frequent directed confusions were:

| True class | Predicted class | Count | Share of errors |
|---|---|---:|---:|
| NV | MEL | 34 | 10.6% |
| BKL | NV | 27 | 8.4% |
| MEL | BKL | 27 | 8.4% |
| NV | BKL | 26 | 8.1% |
| BKL | MEL | 20 | 6.3% |
| MEL | BCC | 18 | 5.6% |
| MEL | NV | 18 | 5.6% |
| BCC | BKL | 17 | 5.3% |
| BKL | AKIEC | 17 | 5.3% |
| MEL | AKIEC | 17 | 5.3% |

Examples of errors, using dataset identifiers only:

| Image ID | HAM label | Model class |
|---|---|---|
| ISIC_0024321 | NV | BKL |
| ISIC_0024377 | NV | MEL |
| ISIC_0024382 | BKL | AKIEC |
| ISIC_0024400 | MEL | BKL |
| ISIC_0024432 | BCC | NV |
| ISIC_0024475 | VASC | NV |
| ISIC_0024505 | BKL | AKIEC |
| ISIC_0024516 | MEL | NV |
| ISIC_0024581 | BKL | NV |
| ISIC_0024588 | NV | BKL |
| ISIC_0024673 | BCC | AKIEC |
| ISIC_0024702 | MEL | BKL |

The error artifact contains all 320 IDs with true and predicted HAM classes. The image-level scores are raw, uncalibrated model outputs, not clinical probabilities. Errors are model disagreements with the dataset labels; they do not establish that a label is wrong.

NV makes up 959/1,419 (67.6%) of this subset, while DF has 16 examples (1.1%). Accuracy and weighted metrics are therefore strongly influenced by NV. The low DF recall (2/16) and the smaller supports for VASC and AKIEC make their estimates especially uncertain. The screened exclusion also changes class composition: it removes 20 MEL, 46 NV, 8 BCC, 7 BKL, 2 DF, and 1 VASC test images, with no AKIEC removal. This creates selection bias and means these metrics do not estimate performance on the original full 1,503-image partition.

## Restricted research artifacts

The local artifact directory is:

`C:\Users\Asus\AppData\Local\Temp\HealthNova-Skin-OneTimeEval-20261230-160029`

It contains the exact screened allow-list, execution configuration, image-level predictions and ground-truth labels, confusion matrix, one-vs-rest ROC coordinate data, misclassified image IDs, run summary, and an inference-start marker. The original dataset, manifests, and checkpoint were not modified. The artifact is outside the Git repository. Keep it local and restrict access as appropriate for research records.

## Limitations and conclusion

This was a one-time evaluation on a **candidate-screened subset of the same HAM10000 source**. Excluding the 84 images linked to train or validation reduces the identified unresolved hash-candidate overlap under the documented screening strategy, but perceptual screening can miss related images. Patient identifiers are unavailable, so patient overlap cannot be assessed. The exclusion rule may select a visually or class-distributionally different subset. HAM labels and this model evaluation do not establish clinical performance.

The results establish only how this frozen checkpoint performed on these 1,419 selected HAM10000 images under the recorded preprocessing and class mapping. They do **not** establish patient-independent performance, external validation, clinical validation, cancer diagnosis, or the ability to confirm or rule out disease. No threshold or checkpoint was selected from these results. The model was not retrained, and the evaluation was not repeated.
