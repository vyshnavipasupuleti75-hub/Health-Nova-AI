# C-NMC 2019 B-ALL Dataset Acquisition Readiness

**Scope:** acquisition and data-integrity readiness only
**Downloads, installation, and training:** not performed
**Dataset files present in this project:** none verified
**Production code, model artifacts, MongoDB, and services:** not accessed or changed

## 1. Readiness decision

C-NMC 2019 is a relevant public research dataset for the narrow task of classifying individual peripheral blood cell microscopy images as ALL blasts (`all`) versus normal/hem cells (`hem`). It is not a general blood-cancer detector and does not establish a patient diagnosis.

**Acquisition is not yet ready to produce a trustworthy training manifest.** The official phase totals describe 15,114 challenge images, while the current TCIA collection catalog lists 15,135 image records. An archived TCIA collection page also lists 15,114, but neither official page explains what the current catalog's additional 21 records represent. The exact image lists and preliminary label mapping are not staged locally. The existing inventory script cannot currently resolve the released challenge layout correctly. Do not train from an unverified directory listing or treat the whole TCIA catalog as the challenge subset.

The safe working rule is:

1. Keep all catalog records outside the training allow-list until individually reconciled.
2. Include only the challenge training files verified against their released fold paths and filename labels.
3. Include preliminary-test files only after matching every numbered image to its `phase2.csv` row and verifying subject groups.
4. Exclude all final-test images from supervised training and evaluation with local labels; their labels are withheld by the challenge.
5. Exclude the 21 unexplained catalog records from challenge manifests unless official metadata later identifies them as challenge files and their phase/group/label status is verified.

## 2. Official inventory and the 21-record difference

| Source | Inventory count | Challenge phase totals | Other relevant detail |
|---|---:|---:|---|
| Current [TCIA C-NMC collection page](https://www.cancerimagingarchive.net/collection/c-nmc-2019/) | 15,135 image records | 10,661 train + 1,867 preliminary + 2,586 final = 15,114 | 118 subjects; current page says 17 final-phase subjects; final labels are not provided. |
| Archived [TCIA collection wiki page, Version 1](https://wiki.cancerimagingarchive.net/pages/viewpage.action?navigatingVersions=true&pageId=52758429) | 15,114 images | Same image totals, summing to 15,114 | Page says 15 final-phase subjects, while current page says 17. |

The 21-record difference is therefore **visible as a difference between official catalog-page counts**. The archived page's 15,114 count agrees with the sum of challenge phases; the current catalog's 15,135 count does not. This does **not** establish whether the 21 records are extra images, duplicates, non-challenge objects, revised records, or a catalog-counting difference. The subject-count disagreement (15 versus 17 in the final phase) is also unresolved by those pages. Do not assert that the 21 are duplicates or metadata-only records.

**Verified subset boundary:** the challenge subset is the files enumerated by the challenge's training folds, preliminary phase plus label mapping, and final phase. Its published phase totals sum to 15,114. Until an acquired official package is reconciled by filename and phase, this is a target definition, not a generated manifest. The unexplained 21 records must remain excluded from any challenge allow-list.

## 3. Challenge lists, labels, and subject groups

### Training phase

TCIA documents 10,661 cell images from 73 subjects: 7,272 ALL (`all`) and 3,389 normal/hem (`hem`). The documented layout has three folds, each with `all/` and `hem/` subdirectories. TCIA states that subject data do not overlap between folds. Image-name conventions encode the group and class:

- ALL: `UID_P_N_C_all`, where `P` is the subject identifier, `N` the image number, and `C` the cell count/index.
- Normal/hem: `UID_HS_N_C_hem`, where `S` is the healthy subject identifier.
- The suffix is the challenge class label. It is not an individual diagnosis or a patient-level outcome.

Official documentation provides the counts, layout, and naming rule, but not a complete text enumeration of every training filename in the pages reviewed. Since the package is not local, an exact per-file list and its checksums cannot yet be verified or generated.

### Preliminary test phase

TCIA documents 1,867 images from 28 subjects: 1,219 ALL and 648 HEM. The challenge-code documentation describes `phase2/` with sequential names such as `1.bmp` and a `phase2.csv` mapping with columns `Patient_ID,new_names,labels`. `Patient_ID` contains the original subject-bearing filename; `new_names` maps it to the sequential image filename; `labels` contains the preliminary class label (the documented example uses `1` for ALL and `0` for HEM).

This mapping format is described in the [challenge authors' code-release README](https://github.com/jprellberg/isbi2019cancer/blob/master/README.md), which is a useful schema reference but is not itself the official TCIA data package. The exact CSV rows and image-to-row correspondence are not present locally and have not been reproduced from an unverified mirror. They must be obtained with the approved official package, checked for exactly one mapping per preliminary image, and cross-checked against subject IDs before use.

### Final test phase

TCIA lists 2,586 final-phase images. The current page lists 17 subjects, while the archived page lists 15. TCIA explicitly says final-phase ground-truth labels are not provided and points to the challenge leaderboard. These files must be tagged `label_state=withheld_by_challenge`; do not infer labels from predictions, filenames, catalog metadata, or leaderboard expectations. They are not an independent locally scored test set without authorized ground truth.

## 4. Download source, manifest, licensing, and attribution

- **Dataset:** [ALL Challenge dataset of ISBI 2019 (C-NMC 2019), Version 1](https://doi.org/10.7937/tcia.2019.dc64i46r).
- **Official current access points:** TCIA lists an approximately 10.44 GB package through an IBM Aspera Connect/Faspex route and a Search portal. The current collection page says the direct download requires the IBM Aspera Connect plugin.
- **Manifest evidence:** the archived C-NMC TCIA page says its Download button saves a `.tcia` manifest for the NBIA Data Retriever and its Search button opens a portal for browsing or subset download. TCIA's [manifest help](https://wiki.cancerimagingarchive.net/pages/viewpage.action?pageId=41517595) explains that manifests can be generated by searching, adding selected records to a cart, and downloading through the portal; it also documents the Manifest Text API. Thus, an official manifest route is documented. **No C-NMC manifest file is present locally, and compatibility/coverage of a newly generated manifest against the current 15,135-record C-NMC catalog has not been verified.** A `.tcia` file is a transfer manifest, not the dataset and not a challenge label manifest.
- **Transfer tooling:** the TCIA collection page's Faspex/Aspera route and the archived page's NBIA manifest route are distinct. The local wrapper supports only an existing `.tcia` manifest and an already installed TCIA Data Retriever; it intentionally does not automate the Faspex handoff or handle passcodes/tokens.
- **License:** TCIA lists **CC BY 3.0**. Follow the [TCIA Data Usage Policy and Restrictions](https://wiki.cancerimagingarchive.net/display/Public/Data%2BUsage%2BPolicies%2Band%2BRestrictions), retain the dataset's terms with the staged copy, and provide attribution. TCIA's required dataset citation is Mourya et al. (2019), *ALL Challenge dataset of ISBI 2019 (C-NMC 2019), Version 1*, DOI above. Confirm the policy and license text at acquisition time; do not assume the license removes privacy, institutional, or publication obligations.
- **Credentials:** no API token, account credential, Faspex passcode, or other secret should be committed or embedded in a script. Prefer a public portal-generated manifest when it covers the intended records. If an authenticated API is required, use the official private credential mechanism and do not include its token in logs or manifests.

## 5. Existing downloader and inventory tooling review

### `tools/cancer-datasets/c_nmc_tcia_download.py`

The wrapper requires an existing `.tcia` file, an existing TCIA Data Retriever, and an output directory outside the project. Without `--execute` it performs a preflight only. With `--execute`, it invokes the retriever using `--skip-existing`, server-friendly mode, and retries. It does not contain a URL, token, password, or Faspex passcode. It was inspected but not run.

**Required safeguards before an approved transfer:**

1. Record the manifest's source page, retrieval date, byte length, and SHA-256 before transfer; inspect the manifest's collection/object scope and confirm it is the intended C-NMC release.
2. Make explicit whether the transfer retrieves the entire current TCIA catalog or only selected records. Do not assume a `.tcia` manifest encodes the challenge's phase/label boundary.
3. After transfer, preserve the original archive and write a separate inventory. Hash every file and reconcile all 15,135 catalog records (if that is the manifest scope) against the 15,114 challenge-phase target and all other package objects.
4. Add fail-closed checks in the preparation step for duplicate paths, missing expected files, extra/unclassified files, phase totals, duplicate hashes, conflicting subject IDs, and `phase2.csv` row/image mismatches. Stop on any mismatch; do not silently skip unexplained records.
5. Validate the installed retriever's manifest compatibility before execution. The script currently checks that the file ends in `.tcia`, not that it is a valid C-NMC manifest, so its preflight does not establish source identity or data scope.

### `tools/cancer-datasets/c_nmc_inventory.py`

This script hashes staged files and writes an observed inventory outside the dataset, which is useful after acquisition. It is **not a challenge manifest generator**, and current phase logic is insufficient for the documented package layout:

- It does not recognize `fold_0`, `fold_1`, or `fold_2` as training phases.
- It does not recognize a directory named `phase2` by itself as preliminary test or `phase3` by itself as final test.
- Numbered preliminary filenames do not encode labels or subject IDs; the script does not parse `phase2.csv`.
- Consequently, a real challenge tree in the documented layout can be emitted as `unclassified`, with missing labels/groups. Its current “final” recognition only works when both “final” and “test” occur in the same normalized path component.
- It writes hashes and an observed inventory, but does not validate expected phase counts, label counts, one-to-one preliminary mappings, subject disjointness, or an exclusion list for the 21 unexplained records.

Correct this tool before treating its output as a training manifest. Keep observation and training eligibility separate: an observed row can exist in the raw inventory while having `included_in_challenge_subset=false` and an explicit exclusion reason.

## 6. Reproducible staging layout and integrity-manifest design

Keep all acquired files outside the application repository and preserve the source archive unchanged. Proposed layout (not created):

```text
D:\HealthNovaResearch\datasets\c-nmc-2019\
  source\
    original-download\
    source-manifest.tcia              # only if generated by official TCIA portal
    source-manifest.sha256
    source-notes.json
  extracted-immutable\                # exact extracted source tree; do not relabel
  challenge-verified\
    train\fold_0\{all,hem}\
    train\fold_1\{all,hem}\
    train\fold_2\{all,hem}\
    preliminary\images\
    preliminary\phase2.csv
    final\images\                      # withheld labels; never supervised
  integrity\
    observed-files.csv
    challenge-allowlist.csv
    excluded-records.csv
    verification.json
  splits\
    subject-split-v1.csv
```

The challenge allow-list should have one row per image and include: relative source path; canonical filename; phase; class label or `withheld_by_challenge`; label source (filename suffix or `phase2.csv` row); subject/group ID parsed from the original identity-bearing name; byte size; SHA-256; source archive and manifest SHA-256; inclusion boolean; exclusion reason; and verification status. Do not add subject names or re-identification information. Store the exact source citation/license in `source-notes.json`.

`excluded-records.csv` should list every observed object not admitted to the verified challenge subset, including all unexplained catalog-only objects, with a reason such as `outside_verified_challenge_lists`, `non_image_support_file`, `duplicate_content_review`, or `unclassified`. Do not discard these files from the immutable source copy or label them as duplicates without evidence.

## 7. Safe split and evaluation plan after verification

1. Verify original subject IDs and assert that no subject occurs in more than one training fold or in both training and preliminary phases.
2. Use the three subject-disjoint training folds for development. For a first internal validation, hold one entire fold out and train on the other two; optionally report fold-rotated group-level cross-validation. Do not randomly split individual cells across train/validation.
3. Keep the labelled preliminary phase (28 subjects) locked as a subject-held-out challenge benchmark after all model and threshold choices are frozen. Do not use it repeatedly for model selection.
4. If later authorized, train the final research model on all verified training subjects after the evaluation protocol is fixed. Report preliminary results separately and do not call them external-cohort validation: the data comes from the same challenge source.
5. Keep the final phase out of supervised fitting and local labeled metrics. Report that its labels are withheld; use leaderboard results only if the official challenge process is available and permitted.
6. Compute uncertainty at the subject level and report class-wise metrics, confusion matrix, sensitivity, specificity, calibration, and limitations. Cell-level counts are not independent patient counts.

## 8. Storage and CPU training requirements

TCIA documents a 10.44 GB package. Its public documentation does not provide a guaranteed extracted size or preprocessing-cache size. The prior local capacity check recorded approximately **268 GiB free on D:**, which exceeds a conservative **30–40 GB** working budget for source archive, extracted files, hashes/manifests, and temporary processing. Recheck free space immediately before an approved transfer; retain headroom and do not stage a second full image copy unnecessarily.

The available environment was previously inspected as an Intel i5-1235U with 16 GB RAM and Intel Iris Xe, with PyTorch CPU-only (`torch.cuda.is_available()=False`, `torch.xpu.is_available()=False`). No NVIDIA CUDA device is available to the existing runtime. This is adequate for a small image-classification research baseline but not fast GPU training.

Suggested later smoke configuration (not run): 224×224 inputs, frozen MobileNetV2 or ResNet-18 feature extractor, batch size 8 (reduce to 4 if memory or throughput is unstable), 0–2 data-loader workers, streamed BMP decoding, deterministic seeded subject-level splits. A short approved timing run should precede any full run. Training time depends on actual CPU load and preprocessing; no duration or performance result is claimed here.

## 9. Remaining blockers and exact next steps

1. **Get approval before any download.** No files have been downloaded in this phase.
2. Confirm which official TCIA route is available: current Faspex/Aspera delivery or an official Search-generated `.tcia` manifest. Do not install tools without separate approval.
3. Save the official source manifest/package and its provenance/checksum outside the repository. Confirm the actual manifest scope before launching transfer.
4. Update the inventory tooling to parse the three training folds and `phase2.csv`, preserve original preliminary subject-bearing names, mark final labels withheld, and fail closed on unknown rows/files.
5. Enumerate the acquired source and reconcile catalog objects to the 10,661/1,867/2,586 phase targets. Explicitly quarantine/exclude every unexplained record, including the 21-record count difference, from the challenge allow-list.
6. Verify per-file hashes, decode every included BMP, validate phase/class counts, and assert subject-level isolation. Only then write a versioned immutable challenge manifest.
7. Obtain a separate approval before model training. No production app integration is part of this acquisition phase.

**Current status:** C-NMC is scientifically relevant and publicly documented, but **not ready for training** until the official package is acquired under approval, its lists are verified, the inventory tool is corrected, and the count discrepancy is contained by a strict challenge allow-list.

## Sources

- [Current official TCIA C-NMC 2019 collection page](https://www.cancerimagingarchive.net/collection/c-nmc-2019/) — current record count, challenge phases, filename and subject conventions, final-label status, package size, transfer route, license, and DOI.
- [Archived official TCIA C-NMC collection page (Version 1)](https://wiki.cancerimagingarchive.net/pages/viewpage.action?navigatingVersions=true&pageId=52758429) — historical 15,114 image count, historical phase counts/subject metadata, and documented `.tcia`/Search access route.
- [Official TCIA manifest creation help](https://wiki.cancerimagingarchive.net/pages/viewpage.action?pageId=41517595) — portal-generated manifests and Manifest Text API.
- [Official TCIA Data Usage Policy and Restrictions](https://wiki.cancerimagingarchive.net/display/Public/Data%2BUsage%2BPolicies%2Band%2BRestrictions).
- [Challenge authors' code-release README](https://github.com/jprellberg/isbi2019cancer/blob/master/README.md) — released directory layout and `phase2.csv` mapping schema/example; not treated as the official dataset inventory.
- [C-NMC dataset DOI](https://doi.org/10.7937/tcia.2019.dc64i46r).
