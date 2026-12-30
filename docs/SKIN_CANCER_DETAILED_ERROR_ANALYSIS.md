# Skin Cancer Detailed Error Analysis

**Source:** the completed one-time evaluation artifact for the 1,419-image screened HAM10000 subset
**New inference:** none
**Training, fine-tuning, checkpoint changes, and dataset changes:** none
**Recommendation for another training experiment using this evaluation as an untouched test set:** **NO-GO**

## Artifact integrity

The analysis used the saved predictions, allow-list, ground-truth labels, confusion matrix, summary, configuration, and ROC point files in:

`C:\Users\Asus\AppData\Local\Temp\HealthNova-Skin-OneTimeEval-20261230-160029`

The source image review used original HAM10000 images under `D:\HealthNova-LungResearch\skin-lesion\HAM10000\images`. The review contact sheet is a temporary derivative outside the dataset and repository.

| Check | Result |
|---|---|
| Prediction rows | PASS: 1,419 |
| Unique prediction IDs | PASS: 1,419 |
| Allow-list rows and unique IDs | PASS: 1,419 and 1,419 |
| Prediction ID set equals allow-list ID set | PASS |
| Every saved ground-truth label matches its allow-list `diagnostic_class` | PASS |
| Labels are in the documented order AKIEC, BCC, BKL, DF, MEL, NV, VASC | PASS |
| Excluded candidate-linked IDs | PASS: 84 identified; none appears in predictions |
| Missing or duplicate prediction IDs | PASS: none |
| Recomputed confusion matrix matches the saved summary | PASS |
| ROC point artifact | PASS: seven one-vs-rest curves, 9,939 saved points; trapezoidal areas match the saved per-class AUC values |
| Prediction CSV SHA-256 | `4d0785796484fac901f807a049024e8e88239c0b651ed9c008c9e21a1a8799f7` |
| Allow-list SHA-256 | `fda15521ec39377dd4a91f48dda9ba06d0f60800cad0d654bf98006d3c9d3a0a` |

The documented class mapping agrees with the model's seven-class order. Ground-truth labels here are HAM10000 dataset labels, not confirmed diagnoses. No checkpoint was loaded and no inference was run during this error analysis.

## Class-level results

The following values are read from the saved image-level prediction artifact and checked against its saved confusion matrix and summary. Specificity and ROC-AUC are one-vs-rest. `TP`, `FP`, and `FN` use each class as the positive class.

| Class | Support | TP | FP | FN | Precision | Recall | F1 | Specificity | ROC-AUC OVR |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| AKIEC | 49 | 25 | 48 | 24 | 0.3425 | 0.5102 | 0.4098 | 0.9650 | 0.9515 |
| BCC | 69 | 37 | 50 | 32 | 0.4253 | 0.5362 | 0.4744 | 0.9630 | 0.9469 |
| BKL | 158 | 81 | 89 | 77 | 0.4765 | 0.5127 | 0.4939 | 0.9294 | 0.8901 |
| DF | 16 | 2 | 7 | 14 | 0.2222 | 0.1250 | 0.1600 | 0.9950 | 0.9508 |
| MEL | 147 | 65 | 62 | 82 | 0.5118 | 0.4422 | 0.4745 | 0.9513 | 0.8786 |
| NV | 959 | 878 | 62 | 81 | 0.9340 | 0.9155 | 0.9247 | 0.8652 | 0.9545 |
| VASC | 21 | 11 | 2 | 10 | 0.8462 | 0.5238 | 0.6471 | 0.9986 | 0.9474 |

Aggregate results are accuracy **0.7745**, macro precision **0.5369**, macro recall **0.5094**, macro F1 **0.5120**, weighted precision **0.7849**, weighted recall **0.7745**, weighted F1 **0.7777**, and macro one-vs-rest ROC-AUC **0.9314**. No metric was undefined: all seven classes have positive support and predictions, and all one-vs-rest tasks have positive and negative examples.

### Strongest and weakest results

- **NV** has the strongest F1 (0.9247) and recall (0.9155), with 959 examples.
- **VASC** has precision 0.8462 and F1 0.6471, but only 21 examples; its estimate is imprecise.
- **DF** is weakest by F1 (0.1600) and recall (0.1250): 2 of 16 were correctly classified, with 14 false negatives.
- **MEL** recall is 0.4422 (65 of 147); 82 MEL examples were missed by the argmax classifier.
- Macro ROC-AUC is higher than macro F1 because AUC evaluates score ranking across thresholds, while the reported precision/recall/F1 use the fixed argmax decision. The AUC does not remove class-support uncertainty or make the outputs clinical probabilities.

NV accounts for **67.6%** of the subset (959/1,419), while DF accounts for **1.1%** (16/1,419). The 0.2624 gap between accuracy and macro F1 is consistent with the class imbalance and the strong NV result: the accuracy and weighted metrics are dominated by NV, while macro F1 gives each class equal weight. Imbalance is a plausible contributor, not a complete causal explanation of the class differences.

## Confusion matrix

Rows are actual HAM labels; columns are model classes, ordered AKIEC, BCC, BKL, DF, MEL, NV, VASC.

| Actual \ Predicted | AKIEC | BCC | BKL | DF | MEL | NV | VASC |
|---|---:|---:|---:|---:|---:|---:|---:|
| AKIEC | 25 | 5 | 12 | 0 | 6 | 1 | 0 |
| BCC | 9 | 37 | 17 | 0 | 2 | 4 | 0 |
| BKL | 17 | 11 | 81 | 2 | 20 | 27 | 0 |
| DF | 1 | 0 | 7 | 2 | 0 | 6 | 0 |
| MEL | 17 | 18 | 27 | 2 | 65 | 18 | 0 |
| NV | 4 | 12 | 26 | 3 | 34 | 878 | 2 |
| VASC | 0 | 4 | 0 | 0 | 0 | 6 | 11 |

## Directed error pairs

There were **320 errors**. Every nonzero off-diagonal pair is listed below, sorted by count.

| Actual class | Predicted class | Count |
|---|---|---:|
| NV | MEL | 34 |
| BKL | NV | 27 |
| MEL | BKL | 27 |
| NV | BKL | 26 |
| BKL | MEL | 20 |
| MEL | BCC | 18 |
| MEL | NV | 18 |
| BCC | BKL | 17 |
| BKL | AKIEC | 17 |
| MEL | AKIEC | 17 |
| AKIEC | BKL | 12 |
| NV | BCC | 12 |
| BKL | BCC | 11 |
| BCC | AKIEC | 9 |
| DF | BKL | 7 |
| AKIEC | MEL | 6 |
| DF | NV | 6 |
| VASC | NV | 6 |
| AKIEC | BCC | 5 |
| BCC | NV | 4 |
| NV | AKIEC | 4 |
| VASC | BCC | 4 |
| NV | DF | 3 |
| BKL | DF | 2 |
| BCC | MEL | 2 |
| MEL | DF | 2 |
| NV | VASC | 2 |
| DF | AKIEC | 1 |
| DF | MEL | 1 |

## Original-image sample review

Twelve original images were inspected at contact-sheet scale: three examples from each of the four most frequent directional pairs (NV→MEL, BKL→NV, MEL→BKL, and NV→BKL). The sample IDs are:

| Actual → predicted | Image IDs |
|---|---|
| NV → MEL | ISIC_0024377, ISIC_0024959, ISIC_0025047 |
| BKL → NV | ISIC_0024581, ISIC_0025366, ISIC_0025376 |
| MEL → BKL | ISIC_0024400, ISIC_0024702, ISIC_0024932 |
| NV → BKL | ISIC_0024321, ISIC_0024588, ISIC_0024937 |

The sampled images vary in lesion size and pigmentation, background/illumination, contrast, and visible hair or other image overlays. Some show pink/red areas or vignetting. No single shared acquisition defect or repeated-capture pattern was apparent across these 12 examples. This small visual sample cannot establish why the model made each prediction, verify a diagnosis, or establish that any dataset label is incorrect. A domain expert would need to review images and source labels independently.

The broader error set has class-pair counts in the table above; visual review was limited to the stated 12 examples. No patient identity, history, or clinical status was inferred.

## Limitations

- This is post-hoc analysis of a single, same-source, candidate-screened HAM10000 subset. The test results have now been inspected and must not be treated as an untouched holdout for future model selection or tuning.
- The 84 exclusion rule reduces the documented unresolved candidate links to train and validation, but perceptual screening can miss related captures. HAM10000 patient identifiers are unavailable, so patient independence cannot be tested.
- Exclusions alter class composition and may select for particular visual styles or image characteristics. These results do not estimate performance on the original 1,503-image test split without qualification.
- Small supports for DF (16), VASC (21), and AKIEC (49) make class-specific values sensitive to a few images. The high overall accuracy should not obscure DF recall of 0.125.
- One-vs-rest ROC-AUC is based on the saved raw score rankings. Scores are not calibrated probabilities and are not clinical risk estimates.
- The images and labels are research dataset material. These model disagreements are not confirmed clinical misdiagnoses.
- No clinical validation, external validation, or patient-independent performance is established.

## Prioritized research recommendations

1. **Do not tune against this subset.** Preserve the one-time result as a completed report. It is no longer an untouched test set for a new experiment.
2. **Resolve data and label questions without automatic relabeling.** Have qualified reviewers inspect high-count error groups and the original label provenance. Record disagreements independently of model output.
3. **Design a patient-aware evaluation cohort.** Use compatible dermoscopy data with reliable patient IDs and an agreed class mapping. Split by patient and keep a new external test cohort untouched until the protocol and model are frozen. HAM10000 alone cannot establish patient-disjoint performance because it lacks patient IDs.
4. **Address imbalance using training data only.** For a separately approved experiment, compare class-weighted loss or balanced sampling using train-only statistics. Select settings on a development validation set, not this analyzed test subset.
5. **Track class-specific outcomes.** Predefine per-class recall/F1, confusion analysis, and uncertainty reporting. Give particular attention to DF and MEL recall, while retaining specificity and calibration checks on development data.
6. **Audit image quality consistently.** Define checks for contrast, borders/vignetting, hair/occlusion, resolution, and color variation before splitting; apply identical inclusion rules across classes and partitions.

## GO/NO-GO for future training

**NO-GO for starting another training experiment that treats these 1,419 images as an untouched test set or uses their error results for model tuning while retaining the same test claim.** This detailed analysis has now exposed class-level errors and example images. A future research training run requires a new, prespecified development protocol and a genuinely untouched evaluation cohort; a patient-independent claim additionally requires reliable patient identifiers. Any future model must remain research-only and clinically unvalidated.

No inference was rerun. No model, dataset, manifest, checkpoint, production code, or frontend file was changed.
