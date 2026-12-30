# PAD-UFES-20 Download Readiness

**Phase:** acquisition preflight only; no dataset files retrieved
**Official record checked:** 2026-12-30, Mendeley Data version 1
**Dataset downloads, package installations, training, inference, split-manifest creation, and production changes:** not performed
**Old HAM10000 1,419-image subset:** permanently excluded and not accessed

## Decision summary

PAD-UFES-20 is a credible candidate for a separate six-class, patient-grouped smartphone clinical-photo research task. The Mendeley record and its associated data article identify the publisher, version, license, totals, image modality, six diagnoses, patient and lesion keys, and a 26-column metadata schema. They explicitly report patients with multiple lesions and lesions with multiple images.

The published article provides image counts by diagnosis, but neither the article nor the Mendeley landing page provides patient counts per diagnosis. Those counts, actual release-level missing-key checks, filename uniqueness, metadata consistency, and image hashes cannot be verified without examining the exact CSV and image files. No data file was downloaded in this phase.

**NO-GO for downloading now.** A current free-space value for D: could not be obtained: PowerShell returned no size/free-space values, and Windows `fsutil volume diskfree D:` returned access denied, including on a read-only elevated retry. The earlier project audit recorded approximately 268.2 GiB free on D:, but that is not a current verified measurement. The official Mendeley record also does not expose per-file sizes in the readable page response. Recheck available space and exact official file sizes before any download approval.

**Conditional readiness:** the official source and CC BY 4.0 terms are verified, and the official paper provides a sufficient schema description to plan checks. A future acquisition can be considered after current storage and official file sizes are confirmed, then must stop before split creation if actual patient/class coverage is inadequate or IDs/labels fail validation.

## Official source, availability, version, and terms

- **Record:** [PAD-UFES-20 on Mendeley Data](https://data.mendeley.com/datasets/zr7vgbcyr2/1), DOI `10.17632/zr7vgbcyr2.1`.
- **Publisher/contributors:** the dataset was collected with the Dermatological and Surgical Assistance Program (PAD) at the Federal University of Espirito Santo (UFES), Brazil. The Mendeley record lists the author group and UFES as the institution.
- **Current record status at access:** the record is publicly viewable, identifies **Version 1**, published 7 July 2020, and displays a **Download All** control. No later version is identified on the record. The page has sign-in/register controls; whether a user login is required to download is not stated. The associated paper says all data records are publicly available. No dataset-specific DUA or access application is described.
- **License:** the Mendeley record says **CC BY 4.0**. The data article also states CC BY 4.0. Attribution and citation are required; the license permits reuse and adaptation subject to its terms. The page does not list a non-commercial-only restriction. Preserve the license/citation with any future copy and document modifications. Dataset access does not waive applicable privacy, ethics, or local governance requirements.
- **Primary reference:** Pacheco et al., ?PAD-UFES-20: A skin lesion dataset composed of patient data and clinical images collected from smartphones,? *Data in Brief* 32 (2020), 106221, [DOI 10.1016/j.dib.2020.106221](https://doi.org/10.1016/j.dib.2020.106221). It describes the acquisition, patient/lesion/image relationships, schema, counts, labels, and quality review.

The official sources are sufficient to verify the *published* dataset description and licensing. They do not substitute for checking the bytes and rows in the exact downloaded Version 1 archive.

## Published inventory and class distribution

The publisher reports 2,298 image samples, 1,641 lesions, and 1,373 patients. The diagnosis counts below are from the data article's Table 2; they are **image/sample counts**, not unique-patient counts.

| Diagnosis | Code | Images/samples | Percent of 2,298 | Biopsy-proven within class |
|---|---|---:|---:|---:|
| Actinic keratosis | ACK | 730 | 31.8% | 24.4% |
| Basal cell carcinoma | BCC | 845 | 36.8% | 100% |
| Malignant melanoma | MEL | 52 | 2.3% | 100% |
| Melanocytic nevus | NEV | 244 | 10.6% | 24.6% |
| Squamous cell carcinoma | SCC | 192 | 8.4% | 100% |
| Seborrheic keratosis | SEK | 235 | 10.2% | 6.4% |
| **Total** |  | **2,298** | **100%** | **58.4% overall** |

The paper says Bowen disease was grouped with SCC as SCC in situ, producing six final categories from seven initially selected diagnosis terms. Do not split BOD back out unless a separate, verified label definition is approved.

**Unique patients per class:** not reported in the public summary. Patients may have more than one lesion and a lesion may have more than one image. Thus per-class patient counts cannot be derived from image totals. The MEL class has only 52 image samples; even if each came from a different patient, it could contribute no more than 52 MEL-positive patients. Whether a 3-way patient split has enough independent MEL patients is **not established** and is a release-level gate.

## Official file and metadata schema

The Mendeley landing page lists the record and Download All control, but its file list was not rendered in the read-only page response. Therefore exact current archive filenames, per-file sizes, and archive layout are **not verified from the record view**. The UFES authors' public [PAD-UFES-20 repository](https://github.com/labcin-ufes/PAD-UFES-20) references `metadata.csv` and provides a sanity-check program that checks `img_id` against corresponding images and reports data anomalies. This repository is supporting author material, not a substitute for the immutable Mendeley Version 1 archive.

The data article documents one CSV metadata file with 26 attributes. The exact published column spellings are:

- **Identifiers/label provenance:** `patient_id`, `lesion_id`, `img_id`, `diagnostic`, `biopsed`.
- **Patient/context:** `age`, `gender`, `fitspatrick`, `region`, `smoke`, `drink`, `pesticide`, `background_father`, `background_mother`, `skin_cancer_history`, `cancer_history`, `has_piped_water`, `has_sewage_system`.
- **Lesion/symptoms:** `diameter_1`, `diameter_2`, `itch`, `grew`, `hurt`, `changed`, `bleed`, `elevation`.

`fitspatrick` is the spelling printed by the paper; preserve the actual release spelling instead of silently correcting it. The article says `patient_id`, `lesion_id`, `img_id`, `age`, `region`, and `biopsed` are always present; other clinical responses may be blank or `UNK`. This is a **publisher statement**, not a fresh check of the file.

The article describes `patient_id` as a patient key (example `PAT_1234`), `lesion_id` as a lesion key (example `123`), and `img_id` as an image key formed from patient ID, lesion ID, and a random suffix (example `PAT_1234_123_000`). It says every sample links to a patient and lesion. The official author repository's sanity-check description says it checks image IDs against corresponding image files. The exact relationship between `img_id` and the PNG basename/extension must still be asserted against the archive.

The images are raw smartphone clinical photographs in PNG format. Their pixel dimensions, image byte sizes, and capture devices vary; no single resolution is specified. These are **not dermoscopic photographs**.

## Patient/lesion integrity and data-quality findings

### What official sources verify

- The dataset contains 1,373 patients, 1,641 lesions, and 2,298 images/samples.
- A patient can have multiple lesions, and a lesion can have multiple images.
- Patient, lesion, and image identifiers are separate fields; image ID includes the patient and lesion identifiers plus a suffix.
- The publisher says core ID/provenance fields are always populated in its metadata, while some questionnaire fields can be blank or `UNK`.
- Publisher quality review removed poor-quality images and some images that could identify a patient (for example, tattoo visibility), occlusion, and obvious metadata errors. That does not establish that all residual images are duplicate-free or that the release has no missing IDs.

### Checks not performed because the data files were not downloaded

| Check | Current finding | Required check after approved acquisition |
|---|---|---|
| Missing `patient_id`, `lesion_id`, `img_id` | Publisher says these are always present; actual CSV not checked | Count null, empty, whitespace, and placeholder IDs; fail if any required ID is missing or cannot be resolved |
| Duplicate metadata rows / image IDs / filenames | Unknown | Require unique `img_id` per image row; compare IDs and normalized PNG basenames; list duplicate rows and filename collisions |
| Metadata-to-image linkage | Owner repository describes a sanity checker, but it was not run | Require one existing PNG per metadata image ID, no unexplained image files, and exact row/image reconciliation |
| Duplicate image hashes | Unknown; impossible to establish from metadata alone | SHA-256 every original PNG; report exact duplicate groups without deleting or rewriting images |
| Near-duplicate images | Unknown | Optional perceptual screening after exact checks; treat candidates as review flags, never as identity/provenance evidence |
| Missing or invalid diagnosis | Paper gives six labels and class counts, but the CSV was not checked | Require nonempty `diagnostic` and values exactly in `{ACK,BCC,MEL,NEV,SCC,SEK}`; report rejects, do not invent labels |
| Label/provenance consistency | Unknown at record level | Check `biopsed` domain and per-class proportions against the paper; detect one lesion ID linked to conflicting diagnosis/biopsy states for author review |
| Patient-level class support | Unknown; aggregate patient total only is published | Count unique patients per diagnosis and patient-level multi-label combinations; no split manifest until every proposed partition has adequate patient support |
| Demographic/clinical missingness | Article says some fields may be blank or `UNK` | Report missingness per feature and class; retain raw values, document allowed unknowns, and do not infer values |

There are no published SHA-256 checksums or official duplicate list identified in the reviewed source pages. Image-hash verification requires the image files. The published totals and owner sanity-check code are useful expected values but do not prove the exact release archive passes integrity checks.

## Proposed patient-grouped train/validation/test strategy

This is a proposal only. No split, manifest, or file list has been created.

1. Freeze the official Mendeley Version 1 archive and license record; hash the downloaded archive and each original file. Keep the dataset outside the Git checkout.
2. Validate the metadata schema, exact image mapping, labels, ID completeness, duplicates, and metadata consistency first. Stop on unexplained mismatch against the published totals (2,298 images, 1,641 lesions, 1,373 patients, and the class counts above).
3. Use `patient_id` as the indivisible group key. All images and lesions for one patient must go into exactly one partition. `lesion_id` alone is insufficient because a patient can have multiple lesions.
4. Provisional patient targets: 70% train, 15% validation, 15% locked test, approximately 961 / 206 / 206 of 1,373 patients before integer/group constraints. Use a fixed recorded seed (proposed `20261230`) and patient-grouped multilabel stratification or a deterministic group assignment minimizing per-class patient/image distribution error. Stratification must use group-level diagnosis presence/counts and be fitted without test outcomes.
5. First calculate unique patients per diagnosis and patient co-occurrence. The source summary does not give these. Do not force each class into all three splits by splitting a patient. If rare-class patient support cannot support the prespecified validation and locked-test analysis, stop and revise the study design (for example, patient-grouped cross-validation for development plus a smaller explicitly limited test) before writing any manifest.
6. Assert pairwise disjoint patient-ID sets across all splits; also assert no `img_id`, lesion ID, or exact file hash crosses partitions. Report patient counts and image counts per class separately because patients can have multiple classes and images.
7. Freeze and hash manifests only after explicit approval. Use train only for fitting, validation for model selection, and the patient-held-out test once under a separately approved protocol. Never use the old HAM 1,419-image subset or its artifacts.

A random patient split can still be confounded by site, time, device, and selection. PAD-UFES-20 comes from one Brazilian program and smartphone acquisition context; patient grouping does not create external-site generalization.

## Storage and destination

- **Proposed destination, not created:** `D:\HealthNovaDatasets\PAD-UFES-20`. The repository is on `C:`; this D: path is outside the Git worktree.
- **Current drive accessibility:** `D:\` exists, but `Get-PSDrive` returned no used/free values, `Get-Volume -DriveLetter D` returned no volume record, and `fsutil volume diskfree D:` failed with access denied, including on an elevated read-only retry. **Current free space is unverified.**
- The prior project audit recorded around **268.2 GiB free** on D: at its earlier inspection. Treat that figure as historical, not current.
- The official Mendeley page did not expose per-file byte sizes in the accessible page response. The dataset paper reports 2,298 variable-resolution PNGs and one metadata CSV but no archive/extracted byte total. Exact storage requirement is therefore **not verified**.
- A prior project audit contains a non-official estimate around 3.35 GB for common PAD-UFES packaged releases. Do not treat that as the official Version 1 size. For planning only, reserve at least 10 GB free for an archive, extraction, and checksums, then replace this provisional reserve with the exact official file sizes before approval. Keep downloaded archives until extracted files and checksums are verified; avoid duplicate working copies if space is tight.
- No data destination or directory was created in this phase.

## Risks and limitations

- Smartphone clinical photographs have variable resolution, focus, lighting, crop, and camera characteristics. They are not interchangeable with HAM dermoscopy.
- The six classes are not a one-to-one mapping to HAM's seven classes. Do not combine the label spaces or use this dataset to claim external validation of the existing HAM checkpoint.
- Overall class image counts are imbalanced, especially MEL (52 images). Patient-level class counts are unknown and may be lower; a stable three-way patient split is not yet demonstrated.
- Cancer classes BCC/SCC/MEL are reported as 100% biopsy-proven; ACK/NEV/SEK have mixed clinical/biopsy provenance (24.4%, 24.6%, 6.4% biopsied respectively). This label-evidence difference can create ascertainment bias.
- One program and one state in Brazil limit population and site diversity. The patient grouping field enables within-source disjointness, not external-site independence.
- Mendeley page file listing and current D: free space could not be verified through the accessible local/browser views. Do not begin transfer until both are confirmed.
- Public source metadata are not local integrity results. No missing IDs, duplicate image hashes, or full release reconciliation is claimed here.
- No clinical diagnosis, cancer confirmation, or rule-out capability is established.

## GO / NO-GO

**NO-GO for immediate download.** First obtain a current D: free-space reading on the user's PC and confirm exact file sizes from the official Mendeley Version 1 record. Do not download if the proposed destination lacks the approved reserve or if the official files/license cannot be reconciled.

**Conditional GO for a future acquisition phase after those preflight blockers are resolved and the user explicitly approves.** The official source, version, license, published class counts, metadata schema, and patient/lesion relationship are verified from the Mendeley record and publisher data article. Post-download checks in this report are mandatory. Patient-level per-class sufficiency is not verified and may still produce a NO-GO for the proposed three-way split.

## Sources

Accessed 2026-12-30:

1. [Mendeley Data PAD-UFES-20 Version 1](https://data.mendeley.com/datasets/zr7vgbcyr2/1) - publisher record, availability, reported counts, class names, formats, access control presentation, and CC BY 4.0.
2. [Pacheco et al., Data in Brief 32 (2020), 106221](https://doi.org/10.1016/j.dib.2020.106221) - primary data article with exact schema, image/lesion/patient relationships, class image counts, biopsy proportions, modality, missingness descriptions, and collection/quality process.
3. [PAD-UFES-20 author repository](https://github.com/labcin-ufes/PAD-UFES-20) - author-provided sanity-check and metadata-to-image matching description; no repository code was run.
4. [CC BY 4.0 legal code](https://creativecommons.org/licenses/by/4.0/legalcode) - license terms.
5. `docs/CANCER_DATASET_VERIFICATION.md` - earlier project hardware/storage audit (historical D: free-space figure only; not a current measurement).

## Checks performed in this phase

- Read the three requested project reports.
- Revisited the official Mendeley Version 1 record and publisher data article.
- Verified the publisher-reported six classes, image counts, overall patient/lesion/image totals, schema, licensing, access presentation, and explicit repeated-patient/lesion structure.
- Checked D: through PowerShell and Windows volume query; current available capacity could not be read in this environment. The attempted elevated disk query remained denied.
- No dataset archive, image, or metadata file was downloaded; no software was installed; no model was trained; no inference was run; no split manifest was created; no production code, HAM10000 files, checkpoints, application services, or database were changed or accessed.
