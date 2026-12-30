# Cancer Phase 4A: Remaining Dataset Blocker Review

**Date:** 2026-12-30
**Scope:** Read-only HAM review and public-source C-NMC/hardware research. No dataset download, model training, package installation, production-code change, database/service access, or checkpoint/dataset modification was performed.

## Executive result

- **HAM10000:** all 3,225 dHash cross-split candidate pairs were regenerated from the 10,015 local images; both images for every pair were found. The pairs were ranked using pHash and dHash and rendered into 81 contact sheets of 40 pairs each, outside the dataset and project. A thumbnail-level visual screen of the top 45 pHash-ranked pairs and the 12 dHash-zero collisions found **no confirmed likely duplicate**. The 12 dHash-zero pairs are non-exact by SHA-256 and have pHash distances 14–30; the sheets show materially different lesion appearance. The remaining 3,168 pairs were not individually reviewed and remain pending. Do not treat the dHash candidates as 3,225 confirmed duplicates.
- **Patient independence:** not established for HAM10000. Checked HAM metadata and manifests have lesion/image IDs but no patient IDs; different lesions from one person can cross splits.
- **C-NMC:** the 21-record difference remains **unresolved**. Official TCIA inventory is 15,135; the three challenge phases sum to 15,114. A 2026 paper notes this discrepancy and says it did not reconcile it. No local C-NMC archive or verified static downloadable manifest was found. No final manifest is prepared.
- **Hardware/storage:** D: has 288,053,657,600 bytes free (about 268.2 GiB). TCIA lists a 10.44 GB package. The current Python environment is CPU-only (`torch 2.14.1+cpu`, no CUDA, XPU unavailable). Intel Iris Xe will not be used by the current PyTorch environment.

## 1. HAM10000 near-duplicate investigation

### Candidate locations and image availability

The source images remain under `D:\HealthNova-LungResearch\skin-lesion\HAM10000\images`. Candidate IDs resolve to `<image_id>.jpg` there. The regenerated cross-split candidate set contains **3,225 pairs / 875 unique image IDs**; all 875 files exist. No candidate output was written inside the dataset.

Review artifacts were written under the local Windows temporary directory:

- Ranked list with image IDs, split names, dHash distance, pHash distance and review status: `%TEMP%\HealthNova-HAM-Phase4-Review\ham_cross_split_ranked_candidates.csv`
- Review status for every pair: `%TEMP%\HealthNova-HAM-Phase4-Review\ham_candidate_review_status.csv`
- 81 manageable contact sheets, 40 pairs per sheet: `%TEMP%\HealthNova-HAM-Phase4-Review\ham_candidates_*.jpg`
- Source dHash candidate file: `%TEMP%\hn_ham_cross_split_candidates.csv`

These paths are outside Git and can be removed by normal temporary-file cleanup. Keep the ranked CSV if manual review will continue.

### Ranking and visual review

All cross-split pairs were ranked by a second perceptual hash first (32×32 grayscale DCT, top-left 8×8 median threshold), then by the original 64-bit dHash Hamming distance. Both are approximate similarity signals; neither identifies a duplicate on its own.

| pHash Hamming distance | Candidate pairs | Thumbnail screen |
|---:|---:|---|
| 4 | 8 | Reviewed; no confirmed duplicate |
| 6 | 17 | Reviewed; no confirmed duplicate |
| 8 | 20 | Reviewed; no confirmed duplicate |
| **≤8** | **45** | **Reviewed at contact-sheet resolution; all remain identity-uncertain** |
| ≥10 | 3,180 | 12 dHash-zero collisions visually screened separately; remaining 3,168 not individually reviewed |

Examples among the highest-ranked visually distinct lookalikes include `ISIC_0024876` with `ISIC_0031064`, `ISIC_0024876` with `ISIC_0031933`, and `ISIC_0026516` with `ISIC_0027151`. Their thumbnails have similar dermoscopic background/lesion appearance but visibly different lesion shapes or detail; no same-frame or obvious transformed-copy match was established. “Visually distinct” here means no duplicate was confirmed from the contact sheet; it does **not** establish that the images came from different patients.

All **12 dHash-distance-zero** cross-split pairs have different SHA-256 content and pHash distances from 14 through 30. The inspected sheets show distinct appearances rather than a simple crop/encoding duplicate. These are dHash collisions, not exact duplicates. They remain in the candidate log for traceability.

**Classification at this phase:**

- Exact duplicates: two exact groups exist in the whole local dataset, but both pairs are in **train** and neither crosses a split. Verified SHA-256 pairs: `ISIC_0024366` / `ISIC_0029861` and `ISIC_0024777` / `ISIC_0029938`.
- Likely cross-split duplicates: **none confirmed** among the 45 highest pHash-ranked pairs reviewed. This is not proof of absence.
- Visually distinct similar images: the examples above and the other reviewed top-ranked pairs look like distinct lesions at thumbnail level, but same-patient relationship is unknown.
- Uncertain/unreviewed pairs: all 57 visually screened pairs remain uncertain regarding patient identity; the other **3,168** candidates still need manual review. The CSV records rank and review status for every pair.

### Impact and independence limits

The current split audit shows zero cross-split lesion IDs, group IDs, and exact hashes. That is useful lesion-level leakage control. It does not prove patient-level separation because HAM10000 does not expose a reliable patient identifier. A patient can have separate lesions, so two distinct lesion IDs (and visibly different images) can still belong to one person. Neither near-duplicate review nor a new random seed can recover a missing patient key.

Until all candidate pairs are resolved and a patient-keyed cohort exists, the old checkpoint’s reported score remains same-source lesion-disjoint validation only. It cannot be called patient-disjoint or external. Do not change the old split or checkpoint in this phase.

## 2. C-NMC 2019 inventory and label findings

### Official inventory versus challenge phases

The [TCIA C-NMC collection page](https://www.cancerimagingarchive.net/collection/c-nmc-2019/) reports 118 participants and 15,135 image records. The [official C-NMC README](https://wiki.cancerimagingarchive.net/download/attachments/52758223/CNMC_readme.pdf?api=v2) reports:

| Challenge phase | Subjects | Cells/images | Per-file label evidence |
|---|---:|---:|---|
| Training | 73 | 10,661 (7,272 `all`, 3,389 `hem`) | README documents expert-oncologist ground truth and `all`/`hem` filename convention. |
| Preliminary test | 28 | 1,867 (1,219 ALL, 648 HEM) | Phase-level class counts are documented. A recent paper reports publicly available train and preliminary image labels; validate the actual package rows before manifesting. |
| Final test | 17 | 2,586 | README explicitly says final-test ground-truth labels are not provided; evaluation is via the challenge leaderboard. |
| **Phase total** | **118** | **15,114** | — |

The official TCIA inventory exceeds the challenge phase sum by **21**. The reviewed official pages and README do not account for those records or say whether they are extra images, duplicates, non-challenge objects, or metadata-only entries. The TCIA collection entry also has a “No labels” catalog field while the README describes filename-encoded training labels. This should be treated as a catalog/phase-label distinction that needs package-level verification, not as proof that every file is unlabeled.

A [2026 paper discussing C-NMC](https://pertanika.upm.edu.my/resources/files/Pertanika%20PAPERS/JST%20Vol.%2034%20%28S3%29%202026%20%28View%20Full%20Journal%29.pdf) explicitly reports the 15,135 vs 15,114 difference and states that it did not reconcile the count convention. It describes train and preliminary-test labels as public and final-test labels as unavailable. This confirms that the discrepancy is known, but it does not explain the 21 records.

**Finding:** no evidence supports classifying the extra 21 as duplicates, additional challenge images, or metadata-only files. They remain unexplained. No final dataset manifest can safely be made until the acquired official package is enumerated and every record/phase is reconciled.

### Subject IDs, license, download method, and manifest

The README documents subject IDs in filenames and says subject data do not overlap across challenge folds. A future C-NMC manifest can use these IDs as grouping keys only after each path/filename and phase is validated. Do not infer final-test labels.

TCIA lists **CC BY 3.0** and requires attribution/citation and compliance with [TCIA usage restrictions](https://wiki.cancerimagingarchive.net/display/Public/Data%2BUsage%2BPolicies%2Band%2BRestrictions). The official collection DOI is [10.7937/tcia.2019.dc64i46r](https://doi.org/10.7937/tcia.2019.dc64i46r). The TCIA page lists a **10.44 GB** package and links to an IBM Aspera/Faspex external-delivery flow that requires the IBM Aspera Connect plugin. It also exposes a Search option, but no stable C-NMC `.tcia` manifest or complete file-level count reconciliation was verified. Current local checks found no `ascp`/Aspera command or TCIA Data Retriever executable. No download was attempted.

The official [TCIA Data Retriever page](https://www.cancerimagingarchive.net/tcia-data-retriever/) describes pause/resume and CLI support for saved manifests. Its public CLI documentation uses `--skip-existing` for resume. That behavior does not establish that the current C-NMC Faspex handoff can be driven through TDR. The prepared `c_nmc_tcia_download.py` wrapper is limited to an already verified `.tcia` manifest; it does not embed the Faspex URL/passcode and was not run. The existing `c_nmc_inventory.py` only creates a post-acquisition observed inventory, never a finalized training manifest.

### Independent test data

The official C-NMC final phase is subject-disjoint but has withheld per-image labels, so it supports only leaderboard-based scoring under the challenge process. The preliminary phase is the only documented labelled subject-held-out candidate, subject to package verification and no tuning on it. Neither is a separate external institution cohort. Other AML or marrow datasets have different labels/tasks and are not independent test sets for B-ALL.

## 3. Download readiness, storage, and hardware

### Download readiness

- Official method shown by TCIA: 10.44 GB Faspex package via IBM Aspera Connect; the TCIA Search route is also listed.
- Local tool check: `ascp`, `TCIA_Data_Retriever`, and `tcia-data-retriever` were not found. Nothing was installed.
- No static supported C-NMC `.tcia` manifest was verified. Therefore, the existing TDR wrapper is not ready to start a C-NMC transfer. The approved direct transfer is not automated by project code.
- No credentials or transfer tokens were read or added to scripts.

### D-drive capacity and estimate

Read-only `DriveInfo` check: D: total 302,393,585,664 bytes; free **288,053,657,600 bytes** (288.05 decimal GB / about 268.2 GiB).

TCIA’s 10.44 GB figure is the published package size; the official page does not give the post-extraction byte count or preprocessing-cache size. Budget **at least 30–40 GB** for a download, extracted copy, hashes/manifests, and temporary preprocessing artifacts while preserving the archive. Streaming preprocessing and avoiding a second decoded-image copy can reduce usage. The current free space is sufficient for that conservative single-dataset budget, but recheck immediately before any separately approved transfer.

### CPU/GPU and recommended future training setup

The project’s external interpreter reports `torch 2.14.1+cpu`, `torch.version.cuda=None`, `torch.cuda.is_available()=False`, and `torch.xpu.is_available()=False`. Thus, the Intel Iris Xe iGPU is not available to the current environment. The CPU (previously identified as Intel i5-1235U, 12 logical processors) can run a small research classifier, but should be expected to train substantially slower than a supported discrete GPU. No training was performed here.

For 16 GB system RAM and this CPU-only environment, a cautious future B-ALL baseline is MobileNetV2 or ResNet-18 at **224×224**, batch size **8** (reduce to 4 if system memory/throughput is unstable), data-loader workers 0–2, and streaming image decode. Start with a frozen backbone and a small classifier head; evaluate any later fine-tuning separately. For 450×450 inputs, start at batch size 4 or downsample consistently to 224/256 for the initial baseline. Keep subject-disjoint splits, use class weighting only from training subjects, and calculate confidence intervals clustered by subject. This is a resource recommendation, not a performance guarantee; CPU training may take hours and should be timed on a small approved smoke run before the full experiment.

## 4. Dataset readiness and remaining blockers

| Dataset/task | Ready to train? | Remaining blockers |
|---|---|---|
| HAM10000 seven-class dermoscopy | **No for a stronger independence claim.** Existing images decode, but candidate review is incomplete and no patient IDs exist. | 3,180 pairs unreviewed; 45 high-ranked pairs remain identity-uncertain; patient independence unavailable. Keep old checkpoint/splits intact. |
| C-NMC B-ALL cell classification | **No.** | 21-record inventory discrepancy unexplained; no local archive; no verified downloadable manifest/tool; validate phase filenames and preliminary labels; final labels withheld. |

Exact next steps, after approval:

1. Preserve the temp HAM ranked CSV and contact sheets; manually review the remaining 3,180 pairs in batches, annotate confirmed duplicates/lookalikes, and retain original files. If temp cleanup has removed them, regenerate with `verify_ham10000.py` then `review_ham_dhash_candidates.py`.
2. Do not claim patient-disjoint HAM results unless a legitimate patient-keyed dataset is selected for a separate compatible task.
3. Obtain approval for C-NMC acquisition. Use the official TCIA route only. After transfer, hash and enumerate all package objects, reconcile all 21 records against phases, verify train/preliminary labels, mark final labels withheld, and then create a versioned final manifest with subject-group assertions.
4. Confirm whether TCIA Search can produce a supported `.tcia` manifest for this pathology package. If not, document the official Aspera Connect transfer/resume process rather than routing a Faspex token through code.
5. Recheck disk space and preserve the raw archive. Build training code only after manifest reconciliation and a separate training approval.

## 5. Files and checks

New project files in this phase:

- `docs/CANCER_PHASE4_BLOCKER_REVIEW.md` (this report)
- `tools/cancer-datasets/review_ham_dhash_candidates.py` (candidate ranking and contact sheets)

Safe commands/results:

- Existing HAM verifier plus candidate CSV export: 10,015 images decoded, 3,225 cross-split dHash pairs, all present.
- Candidate ranking/contact sheets: 3,225 pairs ranked; 875 unique images available; 81 sheets generated in 40-pair batches; pHash-primary top 45 visually screened.
- Runtime capability and D-drive free space inspected locally; no download/network process started.
- No model, browser, backend, MongoDB, or production service test was run.
- `git diff --check` is required after writing this report.

## Sources

- [TCIA C-NMC collection (inventory, license, package size, download route)](https://www.cancerimagingarchive.net/collection/c-nmc-2019/)
- [Official C-NMC README (phase sizes, filename labels, subject grouping, final withheld labels)](https://wiki.cancerimagingarchive.net/download/attachments/52758223/CNMC_readme.pdf?api=v2)
- [TCIA C-NMC collection wiki, version/catalog details](https://wiki.cancerimagingarchive.net/pages/viewpage.action?pageId=179568685)
- [2026 paper noting but not resolving the 21-record difference and discussing label availability](https://pertanika.upm.edu.my/resources/files/Pertanika%20PAPERS/JST%20Vol.%2034%20%28S3%29%202026%20%28View%20Full%20Journal%29.pdf)
- [TCIA Data Retriever and official transfer documentation](https://www.cancerimagingarchive.net/tcia-data-retriever/), [CLI flags and resume behavior](https://github.com/TCIA/data-retriever/blob/main/README.md)
- [TCIA data use policy](https://wiki.cancerimagingarchive.net/display/Public/Data%2BUsage%2BPolicies%2Band%2BRestrictions)
