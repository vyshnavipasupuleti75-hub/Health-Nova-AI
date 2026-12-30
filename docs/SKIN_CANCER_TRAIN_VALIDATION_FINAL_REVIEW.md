# Skin Cancer Train/Validation Final Review

**Scope:** HAM10000 training/validation candidate review only
**Training, fine-tuning, inference, test-artifact access, and source-data edits:** not performed
**Decision:** **NO-GO** — the full candidate set was not individually adjudicated, and one separate strong pair remains a probable near-duplicate

## Executive result

The unresolved inventory contains **1,548 train/validation candidate edges**, **645 unique endpoint images**, and **27 connected components**. I generated 78 train/validation-only contact sheets with 20 pairs per sheet. Contact sheets 001-044 (candidate ranks 1-880) were visibly returned and screened at thumbnail scale. Contact sheets 045-052 could not be verified because their tool response was truncated; sheets 053-078 were not reviewed. Thus **880 pairs received only batch contact-sheet screening**, while **668 pairs (ranks 881-1,548) were not verified as visually inspected**. None of the 1,548 pairs received pair-level adjudication, so all remain **unresolved** for split decisions. No pair is declared safe based only on a hash distance or a batch-level visual impression.

The separately identified pair `ISIC_0027027` (train) / `ISIC_0029036` (validation) was inspected again at original resolution. The images appear extremely similar in lesion shape, internal pale structures, lobulation, nearby markings, and scale placement. Their SHA-256 values and lesion IDs differ. Existing review records pHash distance 4, aligned grayscale correlation 0.869, and an SSIM-style score of 0.873. This is a **probable near-duplicate**, not proof of shared lesion or source. Its provenance remains unresolved, and it is outside the 1,548-edge inventory.

## Scope and source records

Read the prior integrity report, complete duplicate review, model improvement plan, train and validation manifests, and the unresolved candidate inventory. Only train and validation image files were included in the generated contact sheets. The test manifest, test images, old 1,419-image subset, and its prediction artifacts were not accessed.

The original manifests remain unchanged:

| Manifest | Rows | SHA-256 |
|---|---:|---|
| Train | 7,010 | `a28d303d0419423b02e7fe56014f29b2b87295778c400ddd248cf1d869a7befd` |
| Validation | 1,502 | `f9a6a7d987119c9872e058635f4bae01503d547dd94ebbdc6403c2aa938ade08` |

Existing metadata shows no patient identifiers. No result in this report establishes patient-level separation.

## Candidate inventory and evidence

The 1,548 edges are filtered from the unresolved all-split candidate source to train↔validation edges. They were sorted for contact sheets by pHash distance, then dHash distance, then IDs. Each generated card contains both source images, IDs, split, class, lesion ID, dimensions, and abbreviated file hashes. The companion ledger provides the full pair-level metadata and status for every edge:

- [Pair-level candidate ledger](</C:/Users/Asus/OneDrive/Desktop/Health-Nova-AI/docs/SKIN_CANCER_TRAIN_VALIDATION_CANDIDATE_LEDGER.csv>)
- Temporary contact sheets: `%TEMP%\HealthNova-HAM-TrainValidation-Integrity-20261230\contact_sheets\train_val_pairs_001.jpg` through `train_val_pairs_078.jpg`

| Candidate evidence | Count/result |
|---|---:|
| Candidate edges | 1,548 |
| Unique train endpoints | 569 |
| Unique validation endpoints | 76 |
| Same-class edges | 580 |
| Different-class edges | 968 |
| Matching SHA-256 pairs | 0 |
| Same lesion-ID pairs | 0 |
| Same dimensions | 1,548 pairs; all 600 × 450 |
| dHash distances 1 / 2 / 3 / 4 | 19 / 134 / 432 / 963 |
| pHash distances 10 through 44 | 21 / 35 / 47 / 73 / 102 / 152 / 188 / 210 / 225 / 200 / 129 / 80 / 45 / 25 / 11 / 1 / 3 / 1, respectively |
| Contact-sheet pairs visibly screened in batches | 880 (ranks 1-880; sheets 001-044) |
| Pairs individually adjudicated as confirmed / probable / visually similar but distinct | 0 / 0 / 0 in this inventory |
| Pairs unresolved for split decisions | 1,548 |
| Pairs not verified as visually inspected | 668 (ranks 881-1,548; sheets 045-078; 045-052 response truncated, 053-078 not reviewed) |

The 880 visible contact-sheet cards showed recurring generic dermoscopy framing and many visibly different lesion shapes or colors. This is screening context only: cards were not individually adjudicated and no pair was cleared. Original-resolution review was not completed for the inventory. The candidate status remains unresolved for every edge. The separately flagged strong pair was compared at original resolution and remains a probable near-duplicate. The dHash/pHash thresholds are retrieval heuristics; matching dimensions are expected for this source dataset. Different labels or lesion IDs do not prove that two images are unrelated or from different patients.

### Pair classifications

| Classification | In the 1,548-edge inventory | Separate strong pair |
|---|---:|---:|
| Confirmed duplicate | 0 | 0 |
| Probable near-duplicate | 0 established | 1 (`ISIC_0027027` / `ISIC_0029036`) |
| Visually similar but distinct | 0 formally adjudicated | 0 |
| Unresolved | 1,548 | Provenance unresolved; visually probable near-duplicate |

“Zero established” is not a finding that duplicates are absent. The pair-by-pair evidence limitation is recorded on every row of the companion ledger.

## Connected components and decisions

Components were recalculated using only the 1,548 train↔validation edges. Candidate edges that share any endpoint belong to the same component. The 1,506-edge component is a transitive graph, not one confirmed duplicate cluster. Every component remains unresolved; none is approved to cross splits or to be collapsed as a single group without adjudication.

| Component | Endpoints | Train | Validation | Edges | Decision |
|---:|---:|---:|---:|---:|---|
| 1 | 577 | 527 | 50 | 1,506 | Unresolved; do not treat as one duplicate group |
| 2 | 5 | 4 | 1 | 4 | Unresolved |
| 3 | 5 | 4 | 1 | 4 | Unresolved |
| 4 | 4 | 3 | 1 | 3 | Unresolved |
| 5 | 4 | 3 | 1 | 3 | Unresolved |
| 6 | 4 | 3 | 1 | 3 | Unresolved |
| 7 | 3 | 2 | 1 | 2 | Unresolved |
| 8 | 3 | 2 | 1 | 2 | Unresolved |
| 9 | 3 | 2 | 1 | 2 | Unresolved |
| 10 | 3 | 2 | 1 | 2 | Unresolved |
| 11 | 2 | 1 | 1 | 1 | Unresolved |
| 12 | 2 | 1 | 1 | 1 | Unresolved |
| 13 | 2 | 1 | 1 | 1 | Unresolved |
| 14 | 2 | 1 | 1 | 1 | Unresolved |
| 15 | 2 | 1 | 1 | 1 | Unresolved |
| 16 | 2 | 1 | 1 | 1 | Unresolved |
| 17 | 2 | 1 | 1 | 1 | Unresolved |
| 18 | 2 | 1 | 1 | 1 | Unresolved |
| 19 | 2 | 1 | 1 | 1 | Unresolved |
| 20 | 2 | 1 | 1 | 1 | Unresolved |
| 21 | 2 | 1 | 1 | 1 | Unresolved |
| 22 | 2 | 1 | 1 | 1 | Unresolved |
| 23 | 2 | 1 | 1 | 1 | Unresolved |
| 24 | 2 | 1 | 1 | 1 | Unresolved |
| 25 | 2 | 1 | 1 | 1 | Unresolved |
| 26 | 2 | 1 | 1 | 1 | Unresolved |
| 27 | 2 | 1 | 1 | 1 | Unresolved |
| **Total** | **645** | **569** | **76** | **1,548** | **All unresolved** |

The separate strong pair is not connected to these 27 components in the 1,548-edge inventory. It must nevertheless be treated as a train/validation crossing probable candidate until provenance is resolved or its validation endpoint is conservatively excluded.

## Conservative derived split proposal

No manifest was created. If a conservative screening-based development split is later approved, retain the original training rows and remove from validation every one of the 76 validation endpoints in the candidate inventory plus the separate strong-pair validation endpoint. This gives **7,010 train / 1,425 validation** rows. It removes all enumerated train↔validation candidate edges and the separate probable pair from validation, but it does not prove that other duplicates or shared patients are absent.

| Class | Train unchanged | Validation original | Proposed validation retained | Validation excluded |
|---|---:|---:|---:|---:|
| AKIEC | 229 | 49 | 48 | 1 |
| BCC | 360 | 77 | 72 | 5 |
| BKL | 769 | 165 | 154 | 11 |
| DF | 80 | 17 | 16 | 1 |
| MEL | 779 | 167 | 150 | 17 |
| NV | 4,694 | 1,006 | 964 | 42 |
| VASC | 99 | 21 | 21 | 0 |
| **Total** | **7,010** | **1,502** | **1,425** | **77** |

All seven classes remain represented. DF would have only 16 validation examples and VASC 21; DF remains too small for stable class-specific conclusions. Exclusions disproportionately affect NV and MEL, creating selection bias. This estimate is not an approved corrected manifest and should not be used for model selection until the review rule is prespecified and the exact selected IDs are verified.

Preferred alternative: complete pair-level review and curator provenance checks, then build new derived manifests from adjudicated groups with a fixed seed. Confirmed/probable duplicate groups must be kept within a single split; unresolved groups must be excluded from validation under a rule set before training. Do not assign the entire 577-endpoint component to one side based solely on transitive hash links.

## Old evaluated subset embargo

The prior 1,419-image screened subset and all artifacts derived from its evaluation remain permanently excluded from training, validation, tuning, threshold choice, checkpoint selection, and model comparison. No images or prediction artifacts from that subset were accessed here. The old result is not an untouched test set.

## Limitations and next steps

- Only 880 of 1,548 candidate pairs were visibly screened at contact-sheet scale; 668 were not verified as visually inspected. The response for sheets 045-052 was truncated and is not counted as review.
- None of the 1,548 pairs received documented pair-level adjudication or original-resolution comparison, so all remain unresolved.
- Contact-sheet inspection cannot establish patient or lesion provenance; no reliable patient IDs are available.
- The separate strong pair looks highly similar at original resolution but has conflicting lesion IDs and no curator provenance record.
- The conservative exclusion estimate removes enumerated endpoints but cannot establish complete candidate recall or patient independence.
- A dermatologist or dataset curator should review potential same-source pairs and label/provenance questions; visual similarity alone should not relabel data.

**GO/NO-GO: NO-GO.** Do not train or select a new model using the current train/validation split. Complete the 1,548 pair reviews with pair-level evidence, including original-resolution comparison where needed; resolve the separate strong candidate; record classifications and reasons; and approve a versioned derived split first. Do not claim patient-level independence.

## Integrity checks performed

- Confirmed the pair inventory contains 1,548 train↔validation rows and no test split endpoints.
- Confirmed 27 connected components, 645 unique endpoint IDs, and component edge counts sum to 1,548.
- Recomputed the conservative validation counts from the original validation manifest and excluded endpoint IDs; all seven classes remain.
- Preserved original manifests, image files, checkpoints, and source code.
- No model training or inference occurred. No tests were run. `git diff --check` and a trailing-whitespace check were run on the new documentation files.
