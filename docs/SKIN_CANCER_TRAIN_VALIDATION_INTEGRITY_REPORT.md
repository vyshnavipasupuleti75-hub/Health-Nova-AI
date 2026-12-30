# Skin Cancer Train/Validation Integrity Report

**Scope:** HAM10000/ISIC 2018 Task 3 training and validation split only
**Inference, training, source-image edits, manifest edits, and checkpoint edits:** none
**Old 1,419-image subset images/prediction artifacts:** not accessed or used for this review
**Decision:** **NO-GO** for another training experiment until the development split is adjudicated and a derived split is approved

## 1. Sources inspected

- `docs/SKIN_CANCER_MODEL_IMPROVEMENT_PLAN.md`
- `docs/SKIN_CANCER_DETAILED_ERROR_ANALYSIS.md`
- `docs/SKIN_CANCER_COMPLETE_DUPLICATE_REVIEW.md`
- `docs/SKIN_CANCER_SAFE_TEST_EVALUATION_PLAN.md`
- `D:\HealthNova-LungResearch\skin-lesion\HAM10000\manifests\train.csv`
- `D:\HealthNova-LungResearch\skin-lesion\HAM10000\manifests\validation.csv`
- `D:\HealthNova-LungResearch\skin-lesion\HAM10000\audit\split_audit.json`
- `D:\HealthNova-LungResearch\skin-lesion\HAM10000\experiments\validation_error_analysis_20261229\dataset_integrity_audit.md`
- `D:\HealthNova-LungResearch\skin-lesion\HAM10000\experiments\validation_error_analysis_20261229\near_duplicate_candidates.csv`
- `D:\HealthNova-LungResearch\skin-lesion\HAM10000\experiments\manual_review_20261229\duplicate_review.csv` and its report
- The existing unresolved candidate inventory under `%TEMP%\HealthNova-HAM-CompleteReview-20261230-154200\remaining_candidate_edges_with_clusters.csv`

`docs/SKIN_CANCER_DATASET_PREPARATION.md` was not present. The actual local manifests and audit files above were used. The test manifest and test images were not opened.

## 2. Original development split

The original manifests remain unchanged. Their recorded SHA-256 values are:

| Manifest | Rows | SHA-256 |
|---|---:|---|
| `manifests/train.csv` | 7,010 | `a28d303d0419423b02e7fe56014f29b2b87295778c400ddd248cf1d869a7befd` |
| `manifests/validation.csv` | 1,502 | `f9a6a7d987119c9872e058635f4bae01503d547dd94ebbdc6403c2aa938ade08` |

The original split audit reports zero train/validation image-ID, lesion-ID, group-ID, and exact-SHA overlaps. It also reports zero manifest-to-file SHA mismatches. These checks do not clear non-exact visual candidates. The dataset metadata inspected has lesion IDs but no patient IDs; patient-level separation cannot be established.

| Class | Train | Validation | Train candidate endpoints | Validation candidate endpoints |
|---|---:|---:|---:|---:|
| AKIEC | 229 | 49 | 6 | 1 |
| BCC | 360 | 77 | 27 | 5 |
| BKL | 769 | 165 | 51 | 10 |
| DF | 80 | 17 | 11 | 1 |
| MEL | 779 | 167 | 74 | 17 |
| NV | 4,694 | 1,006 | 383 | 42 |
| VASC | 99 | 21 | 17 | 0 |
| **Total** | **7,010** | **1,502** | **569 unique train IDs** | **76 unique validation IDs** |

Candidate endpoint counts are unique image IDs, not pair counts. Endpoints can appear in many candidate edges.

## 3. Unresolved train/validation candidate inventory

Filtering the unresolved all-split candidate file to edges whose endpoints are one train image and one validation image yielded **1,548 edges**. This is a separate screening set from the 80-pair pHash review described below.

| Evidence | Result |
|---|---:|
| Candidate edges | 1,548 |
| Unique endpoints | 645 (569 train, 76 validation) |
| Connected components | 27 |
| Largest component | 577 endpoints (527 train, 50 validation) |
| Remaining components | 26, sizes 2–5 |
| Same-class edges | 580 |
| Different-class edges | 968 |
| Same lesion-ID edges | 0 |
| Matching actual SHA-256 pairs | 0 |
| Same image dimensions | 1,548 / 1,548; all are 600 × 450 |
| dHash distance 1 / 2 / 3 / 4 | 19 / 134 / 432 / 963 |
| pHash distance 10 / 12 / 14 / 16 / 18 / 20 / 22 / 24 / 26 / 28 / 30 / 32 / 34 / 36 / 38 / 40 / 42 / 44 | 21 / 35 / 47 / 73 / 102 / 152 / 188 / 210 / 225 / 200 / 129 / 80 / 45 / 25 / 11 / 1 / 3 / 1 |

These thresholds are candidate-retrieval signals, not duplicate criteria. The graph’s 577-image component is transitive: a chain of pairwise hash matches does not mean every image in it is a duplicate or even visually similar to every other member. It must not be merged as one duplicate group without pair-level evidence.

### Review status and contact sheets

I generated 78 temporary contact sheets containing only train/validation pairs, up to 20 pair cards per sheet, sorted by pHash and then dHash distance. The cards show both original images, image IDs, split, class, lesion ID, dimensions, and abbreviated SHA-256. They are under `%TEMP%\HealthNova-HAM-TrainValidation-Integrity-20261230\contact_sheets`; a CSV with full per-edge identifiers and hashes is beside that directory. No source image or manifest was changed.

The first four sheets (80 top-ranked edges) were visually inspected at contact-sheet scale. They show a mix of broadly similar dermoscopic framing and visibly different lesion appearance. This screening did not provide sufficient detail or a recorded per-edge adjudication to label all 80 as duplicates or unrelated. **All 1,548 edges therefore remain `Unresolved` for split decisions.** There are no confirmed duplicates in this candidate inventory; that statement means none was established, not that duplication was ruled out. Exact-hash duplicate count is independently zero.

The older, separate pHash review contains 80 different train/validation candidates: 0 byte-exact pairs, 1 visually strong near-identical candidate, 54 broad-appearance similarities, and 25 with no clear pairwise match at contact-sheet scale. Its strong pair is `ISIC_0027027` (train, BKL, `HAM_0007604`) / `ISIC_0029036` (validation, BKL, `HAM_0000955`). The prior review records different hashes and lesion IDs, matching 600 × 450 dimensions, and high visual/pixel similarity. It is a **probable near-duplicate/provenance candidate**, not a confirmed shared lesion. This pair is not one of the 1,548 edges above and is not included in their endpoint totals. The two sets must not be added as if they were disjoint image sets.

### Candidate classification summary

| Classification | 1,548-edge inventory | Separate 80-pair pHash review |
|---|---:|---:|
| Confirmed duplicate | 0 established | 0 |
| Probable near-duplicate | 0 established | 1 |
| Unrelated | Not fully adjudicated | 25 no clear visual match; 54 broad similarity are not adjudicated as unrelated |
| Unresolved for split decisions | 1,548 | 0 reported as unresolved by that prior review, but its one strong candidate still needs provenance resolution |

The 1,548-edge set has not been exhaustively examined at original resolution. A pair with different lesion IDs can still represent the same source lesion, while similar images can be unrelated. No patient identity inference is made.

## 4. Leakage risk and validation reliability

There is no verified exact-content or lesion-ID leakage across the original train/validation manifests. The unresolved perceptual-hash candidates and separate strong visual pair create a **potential** leakage risk, not proof of leakage. If a validation image is a duplicate or near-duplicate of a training image, the validation score may overstate generalization to new lesions. Conversely, hash false positives can exclude valid, distinct examples and reduce precision of validation estimates.

The validation split has already been used for checkpoint selection and experiment comparisons. This integrity issue can affect the interpretation of those development metrics. It does not justify changing the existing checkpoint’s recorded results after the fact. Since HAM lacks patient identifiers, even a cleared image/lesion-level split cannot establish patient independence.

## 5. Proposed correction strategies (not applied)

### Strategy A — Pair adjudication, then rebuild only the derived development manifest

Review every candidate edge at original resolution, retaining pair IDs, reviewer, decision, evidence, and date. Have a qualified data curator resolve provenance for visually strong pairs. Keep confirmed/probable groups on one side, and exclude unresolved validation members under a rule fixed before model comparison. Rebuild a versioned derived train/validation manifest with a fixed seed (for example `20261230`), preserving the original files and manifests. Assert no confirmed/probable group crosses partitions. Do not describe the result as patient-disjoint.

This is the preferred path because it can distinguish true candidate groups from hash collisions before assigning splits. It requires completing 1,548 pair decisions plus resolving the separate strong pair. A simple “same class” or hash-distance decision is insufficient.

### Strategy B — Conservative validation exclusion estimate

As a conservative planning calculation, exclude all 76 unique validation endpoints in the 1,548-edge set and the separate strong-pair validation endpoint. The latter is outside the 1,548-edge endpoint set, so the proposed exclusion is **77 unique validation images**. Keep the original 7,010 training rows unchanged. This removes all enumerated candidate edges from the retained validation cohort, but it does not prove that all possible duplicates were detected or that remaining images are patient-independent.

| Class | Train unchanged | Validation original | Proposed validation retained | Excluded validation IDs |
|---|---:|---:|---:|---:|
| AKIEC | 229 | 49 | 48 | 1 |
| BCC | 360 | 77 | 72 | 5 |
| BKL | 769 | 165 | 154 | 11 |
| DF | 80 | 17 | 16 | 1 |
| MEL | 779 | 167 | 150 | 17 |
| NV | 4,694 | 1,006 | 964 | 42 |
| VASC | 99 | 21 | 21 | 0 |
| **Total** | **7,010** | **1,502** | **1,425** | **77** |

This is a count estimate only; no derived manifest was written. It creates selection bias because removals are concentrated in NV and MEL and chosen by visual-hash screening. Validation DF falls from 17 to 16, so minority-class estimates remain very unstable. It should be used only if its exclusion rule is approved in advance and all matching IDs are verified against the exact manifest version.

### Strategy C — Component grouping

Do not assign the 577-endpoint component as a single group based solely on transitive hash edges. That could overmerge many visibly unrelated images and materially distort class balance. After pair review, build groups only from adjudicated confirmed/probable links, then perform a deterministic group-level split. If unresolved links remain, conservatively keep their affected images out of validation or defer the experiment.

## 6. Recommended reproducible protocol

1. Freeze candidate inventory and manifest versions; preserve their SHA-256 values.
2. Complete and record pair-level review for all 1,548 train/validation candidates and resolve the separate strong pHash pair. Do not infer patient identity from lesion IDs.
3. Define the decision rule before reviewing results: confirmed/probable links stay in one split; unresolved links are excluded from validation; unrelated pairs remain separate with a rationale.
4. Produce a new derived manifest without overwriting the originals. Record all included/excluded IDs, labels, lesion IDs, actual file SHA-256 values, review decision, fixed split seed, algorithm, and software versions.
5. Run automated assertions for one row per image, class totals, no exact SHA or lesion overlap, and no adjudicated near-duplicate group crossing train/validation. State explicitly that patient-level separation remains unknown.
6. Keep the old evaluated 1,419-image subset and all old test-partition images out of training, validation, tuning, and model selection. The 1,419 subset is already consumed and is not an untouched test set.
7. Only after a separately approved plan, compare experiments on the new development data using prespecified metrics and fixed seeds. Do not present this same-source development validation as independent or clinical validation.

## 7. Decision

**NO-GO for a new training experiment on the current split.** The 1,548 train/validation candidate edges have not been exhaustively adjudicated; the separate visually strong candidate also lacks provenance resolution. The proposed exclusion count can remove the known candidate endpoints from a derived validation set, but it cannot establish that the remaining sample is free of all near-duplicates or patient overlap. Resolve the candidate inventory and approve a versioned derived split first. The existing manifests, dataset, checkpoints, production code, and frontend remain unchanged.
