# Skin Cancer Cross-Split Near-Duplicate Review

**Scope:** review of one train/validation visual near-duplicate candidate
**Model inference, training, and fine-tuning:** not performed
**Source images, original manifests, and checkpoint:** unchanged
**Decision for the next held-out test evaluation:** **NO-GO**

## Decision

The pair is **not an exact duplicate**: its files have different byte lengths and SHA-256 hashes. It is a **strong visual near-duplicate pair**: the recorded perceptual-hash distance is 4/64, a focused dHash recomputation gives 8/64, and side-by-side viewing shows very similar lesion structure, scale placement, and surrounding skin markings.

The data do not establish whether these are two separate but similar lesions, two captures of the same lesion, or images from the same person. Their lesion identifiers differ, while the available non-unique demographic and location metadata is similar. HAM10000 has no patient identifier to resolve that provenance. Treat this pair as a possible same-lesion/same-patient cross-split dependency for evaluation planning.

This candidate is train-to-validation, not directly train-to-test. However, the broader cross-split near-duplicate review is incomplete: the prior dHash audit had 3,225 candidates, of which 3,168 were not individually reviewed. It is not established that the held-out test partition is free of visually similar cross-split candidates. Therefore, **do not run held-out test inference yet**.

## Candidate evidence

| Field | Training image | Validation image |
|---|---|---|
| ISIC image ID | `ISIC_0027027` | `ISIC_0029036` |
| Split | Train | Validation |
| HAM class | BKL | BKL |
| HAM lesion ID | `HAM_0007604` | `HAM_0000955` |
| Collection metadata lesion ID | `IL_9806988` | `IL_3904791` |
| Dimensions | 600 x 450 | 600 x 450 |
| File size | 302,076 bytes | 278,394 bytes |
| Actual SHA-256 | `1130f71254346ad63856b127ead2de157c67d9f6f2a26366198485c165bc5871` | `88bc9a4ac18d63429684b48cae839bb1580db77d05e10555a7a6796b6414223f` |
| pHash Hamming distance to paired image | 4 / 64 | 4 / 64 |
| dHash Hamming distance to paired image | 8 / 64 | 8 / 64 |

The two SHA-256 values differ, ruling out byte-identical copies. The pHash result matches the existing candidate record in `experiments/validation_error_analysis_20261229/near_duplicate_candidates.csv`.

### Visual review

The original images were inspected side by side through the existing review sheet:

`D:\HealthNova-LungResearch\skin-lesion\HAM10000\experiments\manual_review_20261229\near_duplicate_contact_sheets\pair_31_detail.png`

Both show a similarly lobulated tan-brown lesion with closely matching internal pale lines, lower lesion lobes, scale placement, and background marks. Color/illumination and some local appearance differ. This is strong visual similarity, but an image-only comparison cannot establish patient or lesion identity.

### Metadata comparison

Both records are dermoscopic images, labeled BKL, located at the trunk, and attributed to the same source collection. The ISIC collection metadata gives both the same approximate age and sex fields and the same diagnosis categories and confirmation method, but different lesion identifiers. Those shared fields are not unique patient identifiers and cannot prove a common patient. The distinct lesion IDs are evidence of separate labeled lesions in the source data, but do not resolve whether source provenance or repeated-capture relationships exist.

## Split and class-count implications

Original manifests remain unchanged. Their current counts are:

| Split | Current rows | Current BKL rows |
|---|---:|---:|
| Train | 7,010 | 769 |
| Validation | 1,502 | 165 |
| Test | 1,503 | 165 |
| **Total** | **10,015** | **1,099** |

If a future, newly trained experiment conservatively treats this near-duplicate pair as one group and places both images in training, a **derived** manifest would have 7,011 train rows, 1,501 validation rows, and 1,503 test rows. BKL counts would be 770 train, 164 validation, and 165 test; all other class counts would remain unchanged. The pair would then have no cross-split overlap by construction, and total image/class counts would remain 10,015 / 1,099 BKL.

This is a counterfactual count check only. No derived manifest was created. It does not resolve the other near-duplicate candidates, establish patient-level independence, or repair the existing checkpoint's training and validation history. The existing checkpoint was trained on the original training manifest and selected using the original validation manifest; moving this validation image into training after the fact would make the manifests no longer describe the checkpoint. A corrected split would require a newly approved training run to produce a model consistent with the derived manifest.

## Remaining evaluation blockers

1. The pair has strong visual near-duplicate evidence, but its source provenance is unresolved. Different lesion IDs do not establish different patients.
2. The full cross-split candidate review is incomplete. In the earlier 3,225-pair dHash candidate set, 3,168 pairs were not individually reviewed. The existing report states that the candidates span splits; test-related candidates have not all been cleared.
3. HAM10000 metadata has no patient identifier. Patient-level independence cannot be asserted even after visual candidates are resolved.
4. The candidate is in train/validation, so it may affect checkpoint selection by validation macro-F1. The original checkpoint and split cannot be retrospectively corrected without changing the experiment definition.

## Recommendation

Keep the original images, manifests, and checkpoint unchanged. Before test inference, have a qualified reviewer or dataset curator assess the pair's provenance and complete review of the cross-split candidates involving the test partition. If this pair is treated as one lesion group for future training, put both rows in one split in a new versioned manifest and retrain only after separate approval. Do not silently edit the current manifest or reinterpret the existing checkpoint as trained under a corrected split.

Even after this work, results on the existing test manifest would be a same-source, lesion-level internal holdout. They would not establish patient-independent or external validation. A genuinely independent evaluation still requires a separately sourced compatible cohort with patient-level identifiers.

**Final decision:** **NO-GO for the next held-out test inference** until the provenance/candidate review is completed and the test partition's cross-split near-duplicate risk is addressed. No test inference was run in this review.
