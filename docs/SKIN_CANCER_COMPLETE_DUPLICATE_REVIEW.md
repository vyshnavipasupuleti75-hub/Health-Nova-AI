# HAM10000 Complete Cross-Split Duplicate Review

**Date:** 2026-12-30
**Scope:** remaining dHash cross-split candidates and their saved metadata
**Training, fine-tuning, test inference, downloads, and installations:** not performed
**Source images, original manifests, and checkpoint:** unchanged
**Decision for one-time held-out test inference:** **NO-GO**

## Executive finding

The saved Phase 4 review status has **3,168 cross-split candidate pair edges not manually reviewed**. They connect **867 unique images** across train, validation, and test. Candidate images were grouped into **49 connected components** and cluster overview sheets were generated in temporary storage in pages of at most 32 images. The largest connected component contains 744 images.

The cluster sheets help avoid repeatedly displaying the same image, but a connected component is only a graph of hash-screened candidate edges. It is not a duplicate group. In particular, the 744-image component is too large to infer that every image is related to every other image, and images on different pages are not shown side by side. The sheets therefore do not replace visual adjudication of each candidate pair. The pair-level candidate set has not been fully reviewed.

The remaining candidates include **1,534 train/test** and **86 validation/test** edges. Since test-partition candidates remain unresolved, evidence is insufficient to approve held-out test inference. No patient identifiers are available, so patient-level independence cannot be established even if all image-level candidates are resolved.

## Candidate inventory and methodology

### Inputs and artifacts

- Source dataset: `D:\HealthNova-LungResearch\skin-lesion\HAM10000`
- Candidate status and ranked pair lists: `%TEMP%\HealthNova-HAM-Phase4-Review\ham_candidate_review_status.csv` and `ham_cross_split_ranked_candidates.csv`
- Existing pair contact sheets: 81 sheets, up to 40 pair cards per sheet, under `%TEMP%\HealthNova-HAM-Phase4-Review`
- New unique-image cluster index, candidate-edge mapping, summary, and cluster contact sheets: `%TEMP%\HealthNova-HAM-CompleteReview-20261230-154200`

The remaining set was selected from rows marked `not_manually_reviewed`. The pair CSV was grouped as an undirected graph by shared image ID. This produced 49 connected components and 867 unique image IDs. Each unique image was placed once in the cluster overview sheets, with at most 32 images per page; 72 sheets were generated. All 867 source image files were present. The new files are temporary review artifacts and are outside the repository and dataset.

The original screen combines dHash candidate generation with a recorded pHash distance. Hash distance is a triage signal, not proof of image identity. SHA-256 was recomputed for the 867 source images and compared over the 3,168 remaining pair edges. Split, label, and lesion-ID fields were taken from the saved candidate image index derived from the existing manifests and metadata.

### Remaining edge counts

| Candidate split pair | Edges |
|---|---:|
| Train / validation | 1,548 |
| Train / test | 1,534 |
| Validation / test | 86 |
| **Total unresolved** | **3,168** |

The pHash-distance distribution for these edges is:

| pHash distance | Edges | pHash distance | Edges |
|---:|---:|---:|---:|
| 10 | 40 | 28 | 396 |
| 12 | 69 | 30 | 293 |
| 14 | 98 | 32 | 187 |
| 16 | 153 | 34 | 100 |
| 18 | 222 | 36 | 51 |
| 20 | 295 | 38 | 37 |
| 22 | 369 | 40 | 2 |
| 24 | 414 | 42 | 4 |
| 26 | 436 | 44 | 2 |

All 867 candidate images are recorded as 600 × 450 pixels. Across the 3,168 candidate edges, **0** pairs have matching SHA-256 content, **0** pairs have the same lesion ID, **1,149** pairs have the same class, and **2,019** have different classes. Different labels, hashes, or lesion IDs do not establish different patients or rule out a visually similar capture.

## Visual review and classifications

Unique-image cluster overview sheets were generated for the whole remaining set. A thumbnail-level visual sample of cluster pages was inspected, including pages from the largest component and smaller components. No exact or probable duplicate was confirmed from that sample. This is not a complete pairwise review: not all 72 sheets were visually adjudicated, and the cluster layout does not put every connected candidate edge side by side.

| Finding class | Remaining-set count | Interpretation |
|---|---:|---|
| Confirmed exact duplicate pair edges | 0 | No SHA-256-equal pair was found among these 3,168 edges. |
| Probable near-duplicate pair edges | 0 confirmed | None was established from the sampled cluster thumbnails; the remaining pairs were not all visually adjudicated. |
| Unrelated pair edges | 0 confirmed | Not assigned without complete pair-level review. |
| **Unresolved pair edges** | **3,168** | Candidate status remains unreviewed; do not treat these as duplicates or as cleared lookalikes. |

The previous Phase 4 review of 45 high-ranked pairs and 12 dHash-zero pairs is a separate, already screened subset and is not included in the 3,168 count. Its “no duplicate confirmed” result does not clear this remaining set. The later pHash review of 80 candidates is another separate set; it recorded one strong train/validation near-visual match, `ISIC_0027027` / `ISIC_0029036`, whose provenance is unresolved. Do not add those separate review counts to the remaining-set count.

## Recommended handling in a future corrected split

Do not modify the current dataset, manifests, or checkpoint. For any future experiment, review each candidate edge using original-resolution side-by-side images and retain the review decision with the pair IDs, reviewer, evidence, and date.

- **Confirmed exact duplicates:** keep the entire exact-content group within one split; if a duplicate is redundant, exclude a copy only in a new derived manifest with a recorded reason. Never delete source images.
- **Probable near-duplicates:** conservatively group the images into one split for a newly defined experiment, or exclude the ambiguous group from the evaluation cohort with a documented rule. Preserve the original rows and record the decision.
- **Unrelated lookalikes:** retain separate rows, while recording that visual similarity was reviewed. This does not resolve patient identity.
- **Unresolved pairs:** do not use an affected evaluation partition for a leakage-sensitive held-out result until reviewed or excluded under a predeclared rule.

Any corrected split must be versioned separately, retain class-count summaries, assert that no reviewed duplicate group crosses partitions, and be treated as a new experiment. Moving rows after training would invalidate the original checkpoint's recorded split provenance; it would not retroactively correct that checkpoint.

## Independence and evaluation limits

HAM10000 metadata and the inspected manifests contain image and lesion identifiers but no reliable patient identifier. Different lesion IDs do not prove different patients. Therefore, this review cannot establish patient-level independence, regardless of the candidate classifications. The existing test manifest is a same-source HAM10000 partition, not an external cohort.

## Decision and next steps

**NO-GO for one-time held-out test inference at this stage.** There are unresolved edges involving the test split, including 1,534 train/test and 86 validation/test pairs, and the candidate images are not all cleared through pairwise review. A thumbnail sample and hash-distance thresholds cannot provide the missing adjudication. Patient-level separation also remains unknowable from the available metadata.

Before reconsidering a same-source internal holdout, complete pair-level review for all remaining edges, or define and document a conservative exclusion/grouping rule that removes all unresolved test-crossing candidates from a new evaluation cohort. Prespecify the evaluation protocol and keep the checkpoint and source manifests unchanged. Even then, describe any result only as a same-source internal evaluation with patient overlap unassessable; do not call it patient-independent, external, clinically validated, or diagnostic.

No inference, training, fine-tuning, download, package installation, database access, or service start was performed for this report.
