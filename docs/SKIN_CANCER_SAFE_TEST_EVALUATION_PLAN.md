# Skin Cancer Safe Internal Test Evaluation Plan

**Date:** 2026-12-30
**Inference or training:** not performed
**Original dataset, manifests, and checkpoint:** unchanged
**Recommendation:** **Conditional GO for a prespecified, screened same-source internal evaluation; NO-GO for an unfiltered or patient-independent evaluation**

## Executive summary

The unresolved candidate graph contains 49 connected components and 867 unique images. **32 components include held-out test images**; 17 contain only train and validation images. Of the 1,503 test images, **84** occur in at least one unresolved cross-split candidate edge: 75 have an edge to training, 35 have an edge to validation, and 26 are in both sets. All 84 have a direct edge to a non-test split, so transitive reachability does not add additional test images. No test-only candidate component exists.

A conservative pre-inference filter that excludes all 84 affected test images leaves **1,419 test images**. Each of the seven labels remains represented. This supports a possible *same-source, screened internal estimate* if an evaluation protocol is fixed before inference and the checkpoint remains frozen. It does not establish patient independence: HAM10000 has no patient IDs, and hash screening cannot detect every related capture. This is not external validation or clinical validation.

## Evidence and counting method

The analysis used the existing remaining-edge file and image-cluster index under `%TEMP%\HealthNova-HAM-CompleteReview-20261230-154200`, derived from the 3,168 unresolved cross-split candidate edges. Cluster membership is a connected-component relationship, not evidence that all images in a component are duplicates. Split and class counts were read from the saved candidate image index and compared with the original test counts recorded in `SKIN_CANCER_INDEPENDENT_EVALUATION_AUDIT.md`.

For each candidate test image, the analysis checked whether any unresolved edge linked it to train, validation, or both. The union is used for the conservative strategy because the frozen checkpoint was trained on train and selected using validation. Hash distances are heuristic screening values, not calibrated probabilities of duplication.

## All 49 connected clusters

Counts are distinct images by split. “Test” membership means that the component contains one or more held-out test images.

| Cluster | Train | Validation | Test | Total |
|---:|---:|---:|---:|---:|
| 1 | 638 | 56 | 50 | 744 |
| 2 | 2 | 1 | 3 | 6 |
| 3 | 4 | 1 | 1 | 6 |
| 4 | 2 | 1 | 1 | 4 |
| 5 | 3 | 1 | 0 | 4 |
| 6 | 3 | 0 | 1 | 4 |
| 7 | 2 | 0 | 2 | 4 |
| 8 | 3 | 1 | 0 | 4 |
| 9 | 3 | 0 | 1 | 4 |
| 10 | 3 | 0 | 1 | 4 |
| 11 | 2 | 1 | 0 | 3 |
| 12 | 1 | 1 | 1 | 3 |
| 13 | 2 | 0 | 1 | 3 |
| 14 | 2 | 0 | 1 | 3 |
| 15 | 2 | 0 | 1 | 3 |
| 16 | 1 | 1 | 0 | 2 |
| 17 | 0 | 1 | 1 | 2 |
| 18 | 1 | 0 | 1 | 2 |
| 19 | 0 | 1 | 1 | 2 |
| 20 | 1 | 1 | 0 | 2 |
| 21 | 1 | 0 | 1 | 2 |
| 22 | 1 | 1 | 0 | 2 |
| 23 | 1 | 0 | 1 | 2 |
| 24 | 1 | 0 | 1 | 2 |
| 25 | 0 | 1 | 1 | 2 |
| 26 | 1 | 1 | 0 | 2 |
| 27 | 1 | 0 | 1 | 2 |
| 28 | 1 | 0 | 1 | 2 |
| 29 | 1 | 1 | 0 | 2 |
| 30 | 0 | 1 | 1 | 2 |
| 31 | 0 | 1 | 1 | 2 |
| 32 | 1 | 1 | 0 | 2 |
| 33 | 1 | 0 | 1 | 2 |
| 34 | 1 | 1 | 0 | 2 |
| 35 | 1 | 1 | 0 | 2 |
| 36 | 1 | 1 | 0 | 2 |
| 37 | 1 | 0 | 1 | 2 |
| 38 | 1 | 0 | 1 | 2 |
| 39 | 1 | 0 | 1 | 2 |
| 40 | 1 | 0 | 1 | 2 |
| 41 | 1 | 1 | 0 | 2 |
| 42 | 1 | 0 | 1 | 2 |
| 43 | 1 | 1 | 0 | 2 |
| 44 | 1 | 1 | 0 | 2 |
| 45 | 1 | 1 | 0 | 2 |
| 46 | 1 | 1 | 0 | 2 |
| 47 | 1 | 0 | 1 | 2 |
| 48 | 1 | 0 | 1 | 2 |
| 49 | 1 | 0 | 1 | 2 |
| **Total distinct candidate images** | **701** | **82** | **84** | **867** |

The per-split totals in this table count image IDs in the candidate graph, not all rows in the original manifests. There are 32 test-containing components and 17 train/validation-only components.

## Test exposure and cluster risk ranking

The table is ranked first by number of affected test images, then by the smallest recorded pHash distance among edges touching test. A lower distance is a closer hash match, but it is not proof of a duplicate. `Test edges` counts unresolved edges incident to a test image. The large first component is highly connected through hash candidates; its 744 members must not be interpreted as a single lesion or duplicate group.

| Rank | Cluster | Test images | Test edges | Minimum test-edge pHash distance | Split composition (train/validation/test) |
|---:|---:|---:|---:|---:|---|
| 1 | 1 | 50 | 1,574 | 10 | 638 / 56 / 50 |
| 2 | 2 | 3 | 3 | 26 | 2 / 1 / 3 |
| 3 | 7 | 2 | 3 | 18 | 2 / 0 / 2 |
| 4 | 3 | 1 | 3 | 20 | 4 / 1 / 1 |
| 5 | 4 | 1 | 1 | 12 | 2 / 1 / 1 |
| 6 | 6 | 1 | 3 | 16 | 3 / 0 / 1 |
| 7 | 9 | 1 | 3 | 12 | 3 / 0 / 1 |
| 8 | 10 | 1 | 3 | 18 | 3 / 0 / 1 |
| 9 | 12 | 1 | 1 | 12 | 1 / 1 / 1 |
| 10 | 13 | 1 | 2 | 18 | 2 / 0 / 1 |
| 11 | 14 | 1 | 2 | 24 | 2 / 0 / 1 |
| 12 | 15 | 1 | 2 | 30 | 2 / 0 / 1 |
| 13 | 17 | 1 | 1 | 20 | 0 / 1 / 1 |
| 14 | 18 | 1 | 1 | 24 | 1 / 0 / 1 |
| 15 | 19 | 1 | 1 | 30 | 0 / 1 / 1 |
| 16 | 21 | 1 | 1 | 22 | 1 / 0 / 1 |
| 17 | 23 | 1 | 1 | 14 | 1 / 0 / 1 |
| 18 | 24 | 1 | 1 | 26 | 1 / 0 / 1 |
| 19 | 25 | 1 | 1 | 26 | 0 / 1 / 1 |
| 20 | 27 | 1 | 1 | 28 | 1 / 0 / 1 |
| 21 | 28 | 1 | 1 | 16 | 1 / 0 / 1 |
| 22 | 30 | 1 | 1 | 22 | 0 / 1 / 1 |
| 23 | 31 | 1 | 1 | 28 | 0 / 1 / 1 |
| 24 | 33 | 1 | 1 | 12 | 1 / 0 / 1 |
| 25 | 37 | 1 | 1 | 20 | 1 / 0 / 1 |
| 26 | 38 | 1 | 1 | 26 | 1 / 0 / 1 |
| 27 | 39 | 1 | 1 | 30 | 1 / 0 / 1 |
| 28 | 40 | 1 | 1 | 26 | 1 / 0 / 1 |
| 29 | 42 | 1 | 1 | 16 | 1 / 0 / 1 |
| 30 | 47 | 1 | 1 | 36 | 1 / 0 / 1 |
| 31 | 48 | 1 | 1 | 24 | 1 / 0 / 1 |
| 32 | 49 | 1 | 1 | 22 | 1 / 0 / 1 |

Clusters 5, 8, 11, 16, 20, 22, 26, 29, 32, 34, 35, 36, 41, 43, 44, 45, and 46 have no test image; each contains only training and validation images.

## Exclusion strategies and resulting test counts

The original test distribution is 1,503 rows:

| Class | Original test count |
|---|---:|
| AKIEC | 49 |
| BCC | 77 |
| BKL | 165 |
| DF | 18 |
| MEL | 167 |
| NV | 1,005 |
| VASC | 22 |
| **Total** | **1,503** |

Candidate-affected image counts overlap between train-linked and validation-linked groups: 75 + 35 = 110 incidences, but their union is 84 because **26 test images link to both**.

| Strategy | Exclusion rule applied before inference | Removed test images | Remaining count | Remaining class counts (AKIEC, BCC, BKL, DF, MEL, NV, VASC) |
|---|---|---:|---:|---|
| A. Train-link only | Exclude test IDs with an unresolved edge to train | 75 | 1,428 | 49, 69, 159, 16, 147, 967, 21 |
| B. Validation-link only | Exclude test IDs with an unresolved edge to validation | 35 | 1,468 | 49, 73, 163, 17, 161, 984, 21 |
| **C. Conservative union (recommended)** | Exclude test IDs with an unresolved edge to either train or validation; equivalently, exclude all test members of candidate components touching either development split | **84** | **1,419** | **49, 69, 158, 16, 147, 959, 21** |
| D. Hash-threshold sensitivity only | Exclude test IDs with at least one test-crossing pHash distance ≤12 | 18 | 1,485 | 49, 76, 164, 17, 163, 994, 22 |

Strategy D is not a safe primary filter: the ≤12 threshold is a screening cutoff, not a validated duplicate decision rule, and it leaves other unresolved edges. Strategies A and B also leave connections to the other development partition. Strategy C is the only recommended conservative filter for a test set intended to avoid candidate links to both training and validation.

The derived counts are counterfactual calculations only. No filtered manifest was written and no source manifest was altered. All seven classes remain present under Strategy C, but DF has only 16 examples, VASC 21, and AKIEC 49. Per-class estimates for those classes would have substantial uncertainty.

## Selection bias and interpretation

Exclusion is based on an image-similarity screen, and candidate images may be enriched for particular classes, visual styles, image quality, or acquisition characteristics. Strategy C removes a higher fraction of some classes than others: it removes 20/167 MEL images, 46/1,005 NV images, 8/77 BCC images, 7/165 BKL images, 2/18 DF images, and 1/22 VASC image. No AKIEC image is removed. The resulting subset may therefore differ from the original test distribution and can produce metrics that do not estimate performance on the full original HAM test partition.

The exclusion rule must be frozen before inference, applied without looking at model predictions or errors, and reported with both the original and retained counts. Do not compare filtered results as though they were directly interchangeable with scores on the original 1,503-image set. If a sensitivity analysis is later run, label it as a candidate-screened subset analysis and disclose the selection mechanism.

## Proposed protocol and decision

### Conditional internal evaluation protocol

If separately approved, a defensible limited internal evaluation could:

1. Freeze the existing checkpoint and hash; do not retrain or tune on this holdout.
2. Define a derived evaluation list in memory or as a separately versioned artifact that excludes the 84 Strategy C image IDs. Keep the existing source manifests untouched.
3. Record the exact exclusion rule and counts before a single inference run. Retain all seven-class metrics, confusion matrix, per-class support, and uncertainty intervals with the limitations of the available grouping key.
4. Report the result only as same-source, candidate-screened HAM10000 internal evaluation. Disclose unresolved hash candidates outside the filtered set, lack of patient IDs, class imbalance, and selection bias.
5. Do not use results to tune the checkpoint, thresholds, preprocessing, or future model choices and then continue to describe the same holdout as untouched.

**Decision:** **Conditional GO** for one frozen, prespecified evaluation on the 1,419-image Strategy C subset if the goal is a limited internal estimate and the protocol is approved. **NO-GO** for inference on the unfiltered 1,503-image test set as a leakage-cleared evaluation, and **NO-GO** for any claim of patient independence, external validation, clinical validation, or diagnostic capability. The present phase performed no inference.

## Requirements for patient-independent external evaluation

A future external cohort should be separately sourced and licensed for research and evaluation, use a documented mapping to the seven target classes (or a prespecified restricted class subset), provide reliable patient identifiers, and contain enough patients and cases per class for stable estimates. Split by patient, check exact and near duplicates against all development data where permitted, freeze inclusion and label adjudication rules before predictions, and document institution, device, population, and acquisition differences. Evaluation should report per-class precision, recall, F1, sensitivity/specificity where appropriate, calibration, confidence intervals clustered by patient, and limitations. If patient linkage or compatible labels are unavailable, it cannot establish patient-independent performance.

No dataset was downloaded or accessed for this plan. No patient-level independence or clinical validity is claimed.
