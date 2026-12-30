# Skin Cancer Model Independent Evaluation Audit

**Scope:** read-only dataset, split, checkpoint, and evaluation-script audit
**Training / fine-tuning:** not performed
**Independent test inference:** not performed
**Dataset downloads / installations / services:** none
**Decision:** **NO-GO for an independent-test or patient-independent claim**

## Executive finding

The local HAM10000/ISIC 2018 Task 3 data and seven-class labels reconcile to **10,015 images**. The committed split manifests contain 7,010 training, 1,502 validation, and 1,503 held-out test rows, with no image-ID, lesion/group-ID, or exact-content hash overlap across splits. These are lesion/content-level safeguards, not patient-level separation: the inspected HAM metadata and manifests have no patient identifier.

The selected MobileNetV2 checkpoint is present and its SHA-256 matches both the inference adapter pin and the frozen artifact record. The recorded results are validation-only. A held-out `test.csv` manifest exists and the existing training/analysis records state it was not accessed. It is drawn from the same HAM10000 source and has no patient key, so it is not a genuinely independent patient cohort. No separate independent skin-lesion test dataset was found in the inspected project and skin-research directory.

There is also an unresolved cross-split near-duplicate provenance concern from the later review, plus many unreviewed hash-based candidates. Do not use validation performance as independent-test performance and do not make patient-independent, external-validation, or clinical-validity claims.

## Dataset and label verification

The inspected dataset root is `D:\HealthNova-LungResearch\skin-lesion\HAM10000`. The local `images` directory contains 10,015 `.jpg` files. The combined train, validation, and test manifests contain 10,015 rows and 10,015 unique image IDs; all manifest image IDs resolve to a local file, and no local image ID is outside the manifests. The seven class totals agree across the local audit metadata and the split manifests:

| Class | Images | Share |
|---|---:|---:|
| AKIEC | 327 | 3.27% |
| BCC | 514 | 5.13% |
| BKL | 1,099 | 10.97% |
| DF | 115 | 1.15% |
| MEL | 1,113 | 11.11% |
| NV | 6,705 | 66.95% |
| VASC | 142 | 1.42% |
| **Total** | **10,015** | **100%** |

The NV class has about **58.3 times** as many images as DF. The training run used inverse-frequency class weights derived from the training split, but that does not remove small-support uncertainty in the rare classes.

## Existing split and leakage checks

The split audit records a fixed seed of `20261229` and a lesion-grouped, class-stratified 70/15/15 split:

| Split | Rows | AKIEC | BCC | BKL | DF | MEL | NV | VASC |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Train | 7,010 | 229 | 360 | 769 | 80 | 779 | 4,694 | 99 |
| Validation | 1,502 | 49 | 77 | 165 | 17 | 167 | 1,006 | 21 |
| Test manifest | 1,503 | 49 | 77 | 165 | 18 | 167 | 1,005 | 22 |

The existing audit reports and a read-only recount of the manifests show:

- No repeated image IDs across splits.
- No shared lesion/group IDs across splits.
- No shared exact file hashes across splits.
- The audit's 7,470 lesion groups were assigned without cross-split lesion overlap.
- HAM metadata includes lesion IDs and diagnosis-confirmation metadata, but no usable patient/subject identifier.

Therefore, the split can be described as lesion/group-disjoint and exact-content-disjoint according to the recorded checks. It cannot be described as patient-disjoint. Different lesions from the same person could occur in different splits, and the available metadata cannot confirm or rule that out.

## Checkpoint and experiment provenance

The selected checkpoint is:

`D:\HealthNova-LungResearch\skin-lesion\HAM10000\experiments\run_20261229_continued\best_checkpoint.pt`

| Check | Finding |
|---|---|
| File exists | Yes |
| Size | 9,177,163 bytes |
| Recorded epoch | 8 |
| Architecture | MobileNetV2, seven-class classifier |
| Selection criterion | Highest validation macro-F1 |
| SHA-256 recomputed in this audit | `70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229` |
| Adapter pin | Matches (`ml-service/hn_ml/skin_lesion.py`) |
| Frozen artifact record | Matches (`experiments/final_research_freeze_20261229/artifact_hashes.csv`) |

Only the checkpoint bytes were hashed; the checkpoint was not loaded for inference. The experiment record says training and checkpoint selection used the train and validation manifests and that `test_manifest_accessed` was false. The later validation analysis also records `test_manifest_accessed=false` and `training_performed=false`.

## Recorded metrics and evaluation-code review

These are the saved **validation** results for epoch 8, not test results:

| Metric | Recorded value |
|---|---:|
| Accuracy | 0.7623 |
| Macro precision | 0.5356 |
| Macro recall | 0.5731 |
| Macro F1 | 0.5494 |
| Macro one-vs-rest ROC-AUC | 0.9096 |

Code inspection found:

1. `experiments/run_20261229_continued/train_resume.py` builds a 7×7 confusion matrix. It calculates accuracy as diagonal total divided by all rows, then computes each class's precision, recall, and F1 and takes their unweighted mean. That is appropriate for the stated multiclass accuracy and macro precision/recall/F1 definitions. All seven validation classes have positive support; zero-prediction classes are assigned precision 0, the standard zero-division convention.
2. The training evaluator does **not** calculate ROC-AUC because it retains only argmax predictions for its confusion matrix.
3. `experiments/validation_error_analysis_20261229/analyze_validation.py` performs validation-only inference, applies softmax, computes one-vs-rest ROC-AUC for each class using a rank-based method that averages ranks for tied scores, and takes the arithmetic mean across classes. The saved analysis states each one-vs-rest class has positive and negative examples, so the macro AUC is defined.
4. The AUC implementation and macro aggregation appear mathematically appropriate for the recorded seven-class validation set. This audit reviewed code and saved outputs; it did not rerun model inference or independently recompute metric values.
5. The reviewed evaluation code does not establish any independent-test metric. No value in the table should be called test accuracy, external performance, patient-level performance, clinical accuracy, or diagnostic capability.

## Duplicates and other evaluation risks

### Exact duplicates

The existing split audit reports **two exact-content duplicate groups** in the full dataset. The duplicate records are grouped together within training; the audit reports no exact-hash group crossing a split. The read-only manifest recount also found only two repeated SHA-256 groups (four rows total) and no cross-split exact hash overlap. Exact duplicates were not removed or changed.

### Near-duplicate candidates

Prior read-only audits used different candidate-generation/review sets; their counts should not be added together:

- The Phase 4 dHash review regenerated **3,225 cross-split candidate pairs** over 875 image IDs. A screen of the 45 highest-ranked pairs and 12 dHash-zero collisions confirmed no likely duplicate in that screen; **3,168 pairs remained unreviewed**. A perceptual-hash candidate is not proof of a duplicate.
- The later freeze's separate pHash review screened 80 candidates and recorded one **strong near-identical visual candidate** across train and validation: `ISIC_0027027` (train) and `ISIC_0029036` (validation). Their lesion/group IDs and file hashes differ. The review explicitly marks common provenance as unresolved, not confirmed leakage.

The later unresolved pair is a material evaluation risk and should be resolved through source provenance or qualified manual review before stronger claims. It must not be automatically merged, deleted, or relabeled. Distinct lesion IDs and image hashes do not prove different patients.

Other limitations include class imbalance, small validation supports for DF (17), VASC (21), and AKIEC (49), and mixed source diagnosis-confirmation methods. These limit the precision of per-class conclusions and the representativeness of results.

## Independent test availability

**No genuinely independent, patient-linked test dataset was identified in the inspected project and `D:\HealthNova-LungResearch\skin-lesion` research tree.** The existing `manifests/test.csv` has 1,503 held-out HAM10000 images and is recorded as not accessed by training/selection or the existing validation analysis. It is still a partition of the same 10,015-image HAM10000/ISIC source, not a separately collected cohort. Since patient IDs are unavailable, it cannot establish patient-level independence even if evaluated once.

The test manifest is therefore a possible **same-source internal lesion-disjoint holdout**, subject to the unresolved near-duplicate concern. It is not a substitute for a genuinely independent external test dataset.

## Recommended next scientifically valid step

1. Preserve this checkpoint and its verified hash unchanged.
2. Resolve or formally document the cross-split near-duplicate provenance candidate before interpreting internal test results.
3. If an interim estimate is needed, write and approve a prespecified protocol, then evaluate the existing 1,503-row test manifest exactly once with the frozen checkpoint. Do not tune thresholds or model choices against it. Label the result as same-source, lesion/group-disjoint internal holdout; disclose that patient overlap cannot be assessed.
4. For a genuinely independent evaluation, identify a separately sourced, compatible seven-class dermoscopy cohort with patient-level identifiers and a documented label mapping. Define inclusion/exclusion, image quality, label harmonization, and patient-level split rules before accessing predictions. Acquire or access it only after the required approval and licensing review.
5. Report per-class metrics and uncertainty with the grouping level supported by the dataset. Do not claim patient-level confidence intervals when patient keys are unavailable.

## Evidence reviewed

- Project audits: [`CANCER_RESEARCH_SYSTEMS_AUDIT.md`](CANCER_RESEARCH_SYSTEMS_AUDIT.md), [`CANCER_DATASET_VERIFICATION.md`](CANCER_DATASET_VERIFICATION.md), [`CANCER_DATASET_PREPARATION.md`](CANCER_DATASET_PREPARATION.md), and [`CANCER_PHASE4_BLOCKER_REVIEW.md`](CANCER_PHASE4_BLOCKER_REVIEW.md).
- Integration/model status: [`SKIN_INTEGRATION_AUDIT.md`](skin-lesion-integration-audit/SKIN_INTEGRATION_AUDIT.md), [`PROJECT_CAPABILITY_MATRIX.md`](universal-medical-analyzer-audit/PROJECT_CAPABILITY_MATRIX.md), and [`CANCER_DATASET_CANDIDATES.md`](../ml-service/reports/CANCER_DATASET_CANDIDATES.md).
- External dataset evidence: `D:\HealthNova-LungResearch\skin-lesion\HAM10000\audit\split_audit.json`, `manifests\{train,validation,test}.csv`, and `metadata\ISIC2018_Task3_Training_LesionGroupings.csv`.
- Training/checkpoint evidence: `experiments\run_20261229_continued\REPORT.md`, `best_validation_metrics.json`, `experiment_summary.json`, and `experiments\final_research_freeze_20261229\artifact_hashes.csv` and `FINAL_RESEARCH_REPORT.md`.
- Evaluation implementation and saved validation analysis: `experiments\run_20261229_continued\train_resume.py`, `experiments\validation_error_analysis_20261229\analyze_validation.py`, and `error_analysis_summary.json`.

**Final decision:** **NO-GO** for an independent-test, patient-independent, external-validation, or clinical claim. The existing internal held-out split may support a carefully labeled one-time same-source evaluation under a separately approved protocol, but it does not meet the independent-patient evaluation requirement.
