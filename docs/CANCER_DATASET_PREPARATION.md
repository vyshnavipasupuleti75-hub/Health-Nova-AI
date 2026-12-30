# Cancer Dataset Preparation and Integrity Verification

**Phase:** Dataset preparation/integrity only
**Date:** 2026-12-30
**Training:** Not performed
**Downloads:** Not performed
**Dataset/checkpoint writes:** None

## 1. HAM10000 integrity results

### Scope and local availability

The existing HAM10000/ISIC 2018 Task 3 data is at `D:\HealthNova-LungResearch\skin-lesion\HAM10000`, outside the project. Inspection was read-only. Every file under `images/` was opened and fully decoded with the already installed Pillow; no image was saved or changed. The existing checkpoint, split CSVs, dataset archive, metadata, and external experiment directory were not modified.

| Check | Result |
|---|---:|
| Image files on disk | 10,015 |
| Unique image IDs | 10,015 |
| Rows across existing train/validation/test manifests | 10,015 |
| Manifest images missing from disk | 0 |
| Unmanifested images | 0 |
| Full JPEG decodes successful | 10,015 / 10,015 |
| Corrupt/unreadable images | 0 |
| Exact SHA-256 duplicate groups | 2 (2 extra files) |
| Exact duplicate groups crossing existing splits | 0 |
| Lesion IDs crossing existing splits | 0 |
| Existing group IDs crossing existing splits | 0 |
| Patient-ID fields in checked metadata/manifests | None found |

The exact duplicate pairs reported in the prior local audit remain together in train. The current split therefore has no exact-hash or lesion-group overlap, but that is not a patient-level result.

### Near-duplicate screen

The available local environment has Pillow and NumPy but not ImageHash, OpenCV, SciPy, or scikit-image. No packages were installed. A reproducible **64-bit dHash** screen was implemented with the installed Pillow/NumPy: each image was converted to grayscale, resized to 9×8, and compared by Hamming distance. With a candidate threshold of 4:

- 19,228 non-exact image pairs met the threshold.
- 3,225 candidate pairs crossed the existing train/validation/test boundaries.
- All candidate pairs mapped to known existing splits.

These are **screening candidates, not confirmed near-duplicate images**. dHash is deliberately a broad filter and can flag visually similar but distinct lesion images. No human image review, embedding search, or second-stage structural-similarity test was performed. Thus, the screening did not establish that there are 3,225 duplicate pairs, nor that no near-duplicates exist. Before an evaluation claim, export the candidate list outside the dataset, review candidates without moving or rewriting source files, and keep any confirmed duplicate/related-image group in a single partition.

### Patient identifiers and safer evaluation

Checked local schema keys include image/lesion IDs, diagnosis and acquisition/clinical fields, but no patient or subject ID. The existing split groups the 7,470 lesion groups and exact duplicates; patients may have multiple different lesions. Without a patient key, images of one person can still fall in multiple splits. This limitation cannot be corrected by hashing, lesion grouping, or a random seed.

For the current seven-class HAM checkpoint:

1. Preserve the existing data and checkpoint. Keep existing validation results described as **lesion-disjoint internal validation** only.
2. Complete candidate review and document exact and near-duplicate groups before using the existing test manifest. Do not retune on the locked test.
3. Report the test as an internal lesion-disjoint benchmark with unknown patient overlap. Do not call it patient-disjoint, external, or clinically validated.
4. For patient-level evaluation, use a separately selected dataset that actually supplies stable patient IDs, then split by patient. ISIC 2020 supports a different binary melanoma task and can support patient-grouped partitions, but it does not repair or validate the existing HAM seven-class model. An external same-task/site cohort is still needed.

## 2. C-NMC 2019 source verification and inventory reconciliation

### Official sources and what is verified

The [TCIA collection page](https://www.cancerimagingarchive.net/collection/c-nmc-2019/) lists **15,135 image records**, **118 participants**, a 10.44 GB download, and **CC BY 3.0**. It requires citation and compliance with the [TCIA Data Usage Policy and Restrictions](https://wiki.cancerimagingarchive.net/display/Public/Data%2BUsage%2BPolicies%2Band%2BRestrictions). The collection citation is Mourya et al., *ALL Challenge dataset of ISBI 2019 (C-NMC 2019), Version 1*, DOI [10.7937/tcia.2019.dc64i46r](https://doi.org/10.7937/tcia.2019.dc64i46r). Public use must respect the license, attribution, research-participant privacy, and TCIA no-reidentification/use restrictions.

The [official C-NMC README](https://wiki.cancerimagingarchive.net/download/attachments/52758223/CNMC_readme.pdf?api=v2) describes expert-oncologist-labelled B-ALL malignant cells (`all`) and normal cells (`hem`), a subject ID encoded in filenames, and three subject-disjoint challenge phases:

| Challenge phase | Subjects | ALL subjects | Normal subjects | Cell images | Per-image label status |
|---|---:|---:|---:|---:|---|
| Train | 73 | 47 | 26 | 10,661 (7,272 ALL; 3,389 HEM) | README describes labelled `all`/`hem` names. |
| Preliminary test | 28 | 13 | 15 | 1,867 (1,219 ALL; 648 HEM) | Phase totals are published. Confirm exact per-file labels in the transferred release; do not infer them from totals. |
| Final test | 17 | 9 | 8 | 2,586 | Per-image ground truth is explicitly withheld; challenge leaderboard scoring is the documented evaluation route. |
| **Challenge-phase sum** | **118** | **69** | **49** | **15,114** | — |

The README says subject data do not overlap between folds/phases and documents how subject IDs are encoded in `all` and `hem` filenames. It does not make final-test per-image labels available.

### The 21-record discrepancy is not resolved

TCIA’s 15,135 collection inventory is **21 more** than the README’s challenge cell-image phase sum of 15,114. The official sources inspected do not explain those 21 records. The README confirms the phase counts; the TCIA page confirms its own inventory. Neither source establishes whether the difference is additional non-challenge objects, a release/metadata counting difference, or another cause. Those possibilities must not be presented as fact.

No C-NMC archive is present in the inspected project/external dataset locations, and downloads were prohibited. Therefore the archive contents, per-file counts, class labels, and checksums could not be reconciled locally. **No final C-NMC dataset manifest was created.** The prepared inventory tool can record an observed file list after an approved acquisition, but deliberately labels it “observed inventory only” and does not assert that 15,114 or 15,135 is the correct trainable image count. Reconcile by matching the official package file list and each challenge phase to the TCIA objects and documenting the 21 records before finalizing a training manifest.

### Download requirements and independent evaluation

The TCIA page’s direct **Download** link is an IBM Aspera/Faspex external-delivery flow and names the IBM Aspera Connect plugin; its listed size is 10.44 GB. The page also offers a Search route. The TCIA Data Retriever is a separate supported Windows/macOS/Linux GUI/CLI that accepts `.tcia` manifests and documents retry plus `--skip-existing` resume behavior ([official TDR page](https://www.cancerimagingarchive.net/tcia-data-retriever/), [TDR CLI documentation](https://github.com/TCIA/data-retriever/blob/main/README.md)). The current C-NMC collection page does **not** provide a confirmed `.tcia` manifest, and the direct Faspex handoff is not the same as such a manifest. TDR’s documentation also warns that Aspera handoff rows are not actionable through a Croissant manifest. Consequently the wrapper below only supports a future, verified public `.tcia` manifest; it does not claim to automate the current Faspex package. No `ascp`/Aspera command or TCIA Data Retriever executable was found locally.

The challenge’s preliminary phase is a possible subject-disjoint test within the C-NMC challenge only after per-file label availability is verified. The final 17-subject phase has withheld labels and is leaderboard-scored, not locally evaluable by ordinary per-class metrics. AML-Cytomorphology and MLL are other disease/morphology tasks, not independent B-ALL test datasets. No compatible independent external B-ALL cohort with accessible reference labels was verified.

## 3. Prepared tooling

All tools are isolated under `tools/cancer-datasets/`; none changes production application code, model artifacts, existing datasets, or checkpoints.

### `verify_ham10000.py`

Read-only verifier for the existing local HAM data. It fully decodes images, hashes files, checks exact duplicates, reconciles image IDs with existing train/validation/test manifests, checks lesion/group/hash split overlap, checks metadata schema keys for patient identifiers, and counts dHash candidate pairs across splits. It requires Pillow and NumPy already present; it never installs dependencies. Candidate pair IDs are not emitted unless an output CSV is explicitly requested outside the dataset.

Command used for this phase:

```powershell
& 'D:\HealthNova-LungResearch\skin-lesion\HAM10000\.venv-cpu\Scripts\python.exe' `
  tools/cancer-datasets/verify_ham10000.py `
  --root 'D:\HealthNova-LungResearch\skin-lesion\HAM10000'
```

Optional candidate export (creates a review file only at the specified path; never under the dataset root):

```powershell
& 'D:\HealthNova-LungResearch\skin-lesion\HAM10000\.venv-cpu\Scripts\python.exe' `
  tools/cancer-datasets/verify_ham10000.py `
  --root 'D:\HealthNova-LungResearch\skin-lesion\HAM10000' `
  --candidates-csv 'D:\HealthNova-LungResearch\audit\ham_dhash_candidates.csv'
```

The candidate file is not a ground-truth duplicate list. Review it before any exclusion or split change. The existing dataset and manifests were not changed by the summary-only run.

### `c_nmc_tcia_download.py`

Explicitly gated wrapper for an existing official TCIA `.tcia` manifest and an already installed TCIA Data Retriever. It contains no source URL, Faspex passcode, token, or credentials. It defaults to preflight-only; `--execute` is mandatory to launch a downloader. It selects `--skip-existing`, conservative retry settings, and an output directory outside the repository. It **does not support or claim to automate the current direct Faspex delivery**. Do not use until TCIA provides a supported manifest and its exact contents/scope are verified.

Future preflight form (not run; the current machine has no TDR executable or confirmed C-NMC `.tcia` manifest):

```powershell
python tools/cancer-datasets/c_nmc_tcia_download.py `
  --manifest 'C:\path\from\official\TCIA\c-nmc.tcia' `
  --tdr 'C:\path\to\TCIA_Data_Retriever.exe' `
  --output 'D:\HealthNova-LungResearch\c-nmc-2019\staging'
```

Only after reviewing that manifest and receiving approval for the actual download, add `--execute`. The wrapper does not install TDR. Its resumability is based on the official TDR `--skip-existing` behavior; it is not a promise that the direct Aspera package has equivalent script-level resume behavior.

### `c_nmc_inventory.py`

After an approved dataset acquisition, hashes all staged files and writes an **observed inventory CSV** outside the dataset root. It records relative paths, byte size, SHA-256, extension, coarse phase when explicit directory names identify it, label state only when the documented filename convention clearly encodes it, and parsed subject-group IDs. Final-phase labels remain marked withheld. It never writes a finalized train/validation/test manifest and does not infer the 21-record discrepancy.

Future usage (not run; no C-NMC dataset is staged locally):

```powershell
python tools/cancer-datasets/c_nmc_inventory.py `
  --root 'D:\HealthNova-LungResearch\c-nmc-2019\staging' `
  --output-csv 'D:\HealthNova-LungResearch\audit\c-nmc-observed-inventory.csv'
```

## 4. Remaining blockers and next steps before training

1. **Reconcile C-NMC counts.** Obtain approval before acquisition. Compare the official package’s complete object list, image-file count, phase/fold membership, and metadata against the 15,135 TCIA inventory and 15,114 challenge sum. Account for every one of the 21 extra TCIA records. Do not create the final labeled manifest until this is documented.
2. **Verify labels per file.** Preserve train labels only where the official naming/metadata confirms them. Verify preliminary-test per-image labels from the package. Keep final-test labels missing/withheld; never synthesize them from cohort counts or predictions.
3. **Confirm acquisition workflow.** The official page currently exposes Faspex/Aspera and Search. Verify a supported `.tcia` manifest route or document official Aspera Connect usage/resume behavior. The local machine has neither the transfer client nor TDR available; do not install either without separate approval.
4. **Review HAM near-duplicate candidates.** There are 3,225 dHash candidates crossing splits. Review them outside the data directory, document confirmed relationships, then decide whether a new split is needed. Do not edit the original manifests or checkpoint.
5. **Set patient-level boundaries.** HAM has no patient IDs. C-NMC subject IDs must be extracted/reconciled and asserted disjoint across sets. A C-NMC patient-held-out test does not validate HAM or the Upload Report CBC pipeline.
6. **Create a separate training pipeline only after approval.** Record exact archive and license, hashes, manifest hash, split rules, seeds, preprocessing, imbalance handling, model card, and per-class/cell- and patient-level metrics. Training is explicitly out of scope for this phase.

## 5. Safe verification run results

- `verify_ham10000.py` full run: **passed**; 10,015/10,015 images decoded, no missing/extra files, 2 exact duplicate groups, zero exact-duplicate/lesion/group split overlaps, zero patient-ID keys, 19,228 dHash candidate pairs and 3,225 crossing splits.
- The three new Python tool `--help` commands completed successfully using the existing external Python interpreter; this checked argument parsing only. No package was installed.
- C-NMC inventory and download commands were **not executed** because no dataset, supported manifest, or local TDR executable exists and downloads are prohibited.
- No model training, dataset download, production-code change, MongoDB/service request, or browser test was performed.
- `git diff --check`: **passed** for the working tree (Git emitted only existing LF-to-CRLF normalization warnings for prior modified files).
