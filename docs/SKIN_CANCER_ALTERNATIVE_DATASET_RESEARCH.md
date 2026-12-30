# Skin Cancer Alternative Dataset Research

**Access date:** 2026-12-30
**Scope:** Public-source metadata, patient grouping, licensing, and task-fit review only.
**Dataset downloads, installations, training, inference, and production changes:** not performed.
**HAM10000 evaluated-subset restriction:** The previously evaluated 1,419-image subset and all derived artifacts are permanently excluded from future training, validation, tuning, and model selection. They were not accessed for this research.

## Executive summary

No reviewed source is a verified drop-in replacement for the current seven-class HAM10000 dermoscopy task with both a compatible class schema and a usable patient identifier.

**Recommended first alternative for a new, separate research task: PAD-UFES-20**, using its six diagnosis classes and patient-grouped splits. Its official Mendeley record reports 2,298 PNG smartphone clinical photographs from 1,641 lesions and 1,373 patients, says every image/sample references patient and lesion metadata, and identifies a CC BY 4.0 license. BCC, SCC (including the stated Bowen disease grouping), and melanoma are biopsy-proven; the other diagnoses may be dermatologist consensus, and the record reports approximately 58% of samples biopsy-proven. This supports a patient-grouped *clinical-photo* research task, not validation of the existing dermoscopy model or its seven-class labels.

**GO for a future, explicitly approved PAD-UFES-20 download and metadata-integrity phase only.** This is not approval to download now, train, create split manifests, or make clinical claims. During that phase, first verify the exact release files, stable patient/lesion key coverage, diagnosis encoding, license file, and duplicate integrity. Do not begin training until those checks and a separate protocol are reviewed.

SIIM-ISIC 2020 is the strongest patient-keyed *dermoscopy* candidate, but it is a binary melanoma-versus-benign task under CC BY-NC 4.0 and draws on centers and the broader ISIC source ecosystem that overlap with prior ISIC collections. Its patient IDs enable within-dataset patient grouping, but this source review does not establish independence from HAM or from the prohibited 1,419-image subset. It is not recommended as an independent replacement/evaluation cohort for the existing model.

## Comparison and ranking

Ranking prioritizes verified patient grouping and suitability for a clearly defined new task. It does not imply clinical readiness. Source counts are publisher-reported, not locally recounted.

| Rank | Candidate | Size and task labels | Patient / lesion grouping | License and access | Fit and decision |
|---:|---|---|---|---|---|
| 1 | **PAD-UFES-20** | 2,298 smartphone clinical PNGs; six classes: ACK, BCC, MEL, NEV, SCC (includes the dataset's BOD grouping), SEK | Official record says 1,373 patients, 1,641 lesions, and each image/sample references both patient and lesion in metadata. Multiple images/lesions per patient are present. Patient-group split is feasible if exact keys are complete and validated after acquisition. | Mendeley Data v1, CC BY 4.0; public Download All control is listed. The page also has sign-in/register UI; whether an account is needed for a specific download session is not stated. Attribution required. | **Recommended for a separate patient-grouped clinical-photo task.** Not a seven-class HAM replacement: no DF/VASC and diagnosis groupings do not directly match HAM AKIEC/BKL. Small cohort and mixed label evidence; no direct use of current HAM checkpoint. |
| 2 | **SIIM-ISIC 2020 Challenge Training** | 33,126 training dermoscopic JPEG images plus 10,982 challenge test images (official page lists no test ground-truth file); binary melanoma vs benign. Official challenge metadata has 33,126 training labels; the dataset paper reports 584 histopathologically confirmed melanomas and benign mimickers. | Official sources report 2,056 patients and 32,701 specified lesions; per-image anonymized patient identifier is described. The official duplicate list contains 425 duplicate images. Use patient IDs and deduplicate before any split. | ISIC/SIIM aggregate CC BY-NC 4.0 with required dataset citation and contributor attribution. ISIC provides direct archive files; exact current access workflow should be checked at acquisition. | **Best patient-keyed dermoscopy candidate for a new binary task**, not seven-class. Multi-center source lineage overlaps the broader ISIC ecosystem; no independence from HAM is established. Exclude from independent evaluation of the existing model unless a permitted non-embargo overlap audit proves compatibility. |
| 3 | **SLICE-3D 2024** | 401,059 JPEG lesion crops from 3D total-body photography; binary gold-standard lesion malignancy values. Official page describes 15 mm x 15 mm fields of view; exact pixel dimensions are not specified on that page. | Supplemental metadata includes a common patient identifier. Many lesions/crops per patient; patient-group splits are feasible after verifying actual key coverage. | Main collection CC BY-NC 4.0; separate 217,477-image permissive collection CC BY 4.0. ISIC provides links for images, metadata, and labels. Follow selected release's citation/license exactly. | Large, patient-keyed, but a distinct 3D-TBP crop modality and binary endpoint. Not dermoscopy or the existing seven-class task. Large sample count does not remove site, patient, or label-selection risks. |
| 4 | **ISIC 2019 Challenge Training** | 25,331 dermoscopic JPEG images; eight training classes: MEL, NV, BCC, AK, BKL, DF, VASC, SCC. Challenge page also defines a ninth OOD/unknown category for test-time recognition, not a ninth training class. | Current ISIC Archive collection reports 12,264 specified lesions and 369 specified patients. However, the challenge data table describes the training metadata as age, sex, anatomic site, and common lesion identifier, without documenting a patient-ID column. Exact challenge-snapshot image-to-patient key availability is therefore **unverified** until the permitted metadata file is inspected. | Aggregate ISIC 2019 training data CC BY-NC 4.0, with contributor attribution and citation. Official ISIC page provides image, label, and metadata files. | Strong class overlap with HAM but adds SCC; severe long-tail imbalance (published counts range from DF 239 to NV 12,875). HAM/BCN/MSK source mix and unresolved exact patient-key mapping make it unsuitable to recommend as a patient-split dataset yet. Not an independent source from HAM. |
| 5 | **Derm7pt / Seven-Point Checklist Dermatology Dataset** | 1,011 lesion cases with paired clinical and dermoscopic images, structured metadata, seven-point checklist annotations, and five aggregated diagnosis classes commonly reported as BCC, NEV, MEL, MISC, SK. This is roughly 2,022 images if both image views exist for every case; verify exact file completeness from the release. | The publisher describes patient metadata/cases, and each case links its image modalities. Public documentation reviewed does not establish a stable patient ID that groups different lesions from one person. Treat patient-level grouping as **unverified**; case-level grouping alone is not patient-level. | Hosted by Simon Fraser University research group at derm.cs.sfu.ca; access is described through a data request/release. No clear dataset license or commercial-use permission was located. | Useful multimodal lesion research, but patient grouping and license are not verified. **Do not recommend download until both are clarified by the publisher.** Five classes and paired clinical/dermoscopic inputs do not match HAM's seven classes. |
| 6 | **BCN20000** | 18,946 dermoscopic JPEG images, reported as 1024 x 1024 by the dataset descriptor. Eight labeled training categories: NV, MEL, SCC, BKL, BCC, AK, DF, VASC; test has an additional OOD group. | Official Archive collection lists 5,440 specified lesions but **0 specified patients**. Descriptor contains lesion IDs and patient age/sex/site/date fields, but no usable unique patient identifier was verified. Multiple images can belong to one lesion. Patient grouping is not established. | Dataset descriptor reports CC BY 4.0; available through ISIC Archive / the cited public repository. Confirm per-record terms at acquisition. | Broad dermoscopy and useful hard cases, but **not eligible for a patient-level split** based on current official archive metadata. Source lineage intersects ISIC 2019 and therefore is not an independent source from HAM. |
| 7 | **PH2** | 200 dermoscopic RGB images, 768 x 560; 80 common nevi, 80 atypical nevi, 40 melanomas. Three diagnostic labels if common and atypical nevi remain separate; a different binary task is possible only if defined in advance. | Official source describes image/lesion diagnoses, but no patient ID or multi-lesion patient linkage. One image per lesion is described; repeated patients cannot be ruled out. Patient-level split is not supported. | Owner page permits research/education, prohibits redistribution and commercial use; download follows a short registration form. | Small, restricted and not patient-keyed. Useful as a narrow lesion benchmark only, not a patient-level alternative. |

## Dataset evidence and verification notes

### 1. PAD-UFES-20 (recommended, separate task)

**Publisher and source:** PAD / Federal University of Espirito Santo (UFES), Brazil; authors' record on [Mendeley Data v1](https://data.mendeley.com/datasets/zr7vgbcyr2/1), DOI 10.17632/zr7vgbcyr2.1.

**Officially reported inventory and labels:** 2,298 samples, 1,641 lesions, 1,373 patients. The release description lists seven raw terms but explicitly clusters Bowen disease (BOD) with SCC in situ, yielding six categories: BCC, SCC, ACK, SEK, MEL, NEV. Each image/sample references patient and lesion in the metadata. Images are PNG with variable dimensions across smartphone devices; no single standard resolution is stated.

**Label evidence:** All BCC, SCC, and MEL records are biopsy-proven according to the dataset description. ACK, NEV, and SEK may have a clinical diagnosis based on dermatologist consensus. The source says approximately 58% overall are biopsy-proven. This is a clinically meaningful but nonuniform label reference; label source must be carried into analysis and subgroup reporting.

**Grouping and repeated observations:** The image/metadata count ratios establish multiple lesions per patient and multiple images per lesion on average. Build splits by the actual patient key, never by image or lesion. Keep all lesions and images for a patient in one partition. Verify no missing patient IDs, conflicting diagnoses, or exact/near duplicates after acquisition.

**License/access:** The Mendeley record lists CC BY 4.0 and a public Download All control. Cite Pacheco et al. and the dataset DOI; preserve attribution and identify modifications. The official record shows sign-in/register controls but does not state whether authentication is required for every download. No separate DUA or institutional-access restriction is stated on the record. Reconfirm the license text attached to the actual archive before use.

**Task fit:** Suitable to begin a new six-class, patient-grouped smartphone clinical-photo study. It lacks HAM's DF and VASC labels, and ACK/BKL are not a direct one-to-one mapping. Do not merge it into HAM's seven-way label space or call it external validation of the existing model.

### 2. SIIM-ISIC 2020

**Publisher and source:** SIIM and ISIC; official [ISIC 2020 challenge data](https://challenge.isic-archive.com/data/), [Archive training collection](https://api.isic-archive.com/collections/70/), and [dataset descriptor](https://doi.org/10.1038/s41597-021-00815-z).

**Inventory and labels:** 33,126 training dermoscopic images and 33,126 gold-standard labels, plus 10,982 challenge test images whose labels are not available in the official data table; binary melanoma versus benign. Archive statistics show 32,701 specified lesions and 2,056 specified patients. The descriptor reports 584 histopathologically confirmed melanomas. This is highly imbalanced (584 positive images versus 32,542 other/benign labels, using the reported counts). These are image-level counts, not independent-patient counts.

**Grouping and duplicates:** The dataset was deliberately made patient-centric; its anonymized patient key links multiple lesions. Official data page provides a list of 425 duplicate images. Resolve the release's duplicate semantics and deduplicate or group the images before constructing any split. Exact patient IDs are anonymized identifiers, not identities; no re-identification should be attempted.

**Format and access:** Official page lists JPEG training images (about 23 GB), metadata, ground truth, and DICOM alternatives. The official dataset page does not state a single pixel dimension for all JPEGs. Direct ISIC archive downloads are listed. The aggregate dataset is CC BY-NC 4.0 with attribution/citation requirements. Commercial use is not permitted by that aggregate license.

**Overlap limitation:** The official curation tools explain that records were collected from multiple centers and assigned standardized patient/lesion/image keys. ISIC 2020 uses centers also represented in the broader ISIC archive. It can support patient-disjoint splits *within its own release*, but no claim that it is independent of HAM is justified. The prior 1,419-image HAM evaluated subset must not be opened or compared. Any allowed overlap audit in a later phase must use only data explicitly outside the embargo and stop if it would require the prohibited artifacts.

### 3. SLICE-3D 2024

**Publisher and source:** ISIC; official [ISIC challenge data page](https://challenge.isic-archive.com/data/) and [dataset descriptor](https://doi.org/10.1038/s41597-024-03743-w).

**Inventory and task:** Main release has 401,059 JPEG crops and matched metadata/ground-truth entries. The official page describes 15 mm x 15 mm crops centered on lesions from 3D total-body photography and binary gold-standard malignancy labels. The label definition in the descriptor is malignant melanoma, BCC, or SCC diagnosed within three months of capture; it is not a multi-class histology task. Common patient identifier is included in metadata. Exact pixel dimensions and full per-class patient/image balance were not stated on the official data page and remain to be verified from the data dictionary/manifest.

**License/access:** Main collection CC BY-NC 4.0; a separate 217,477-image permissive version is listed as CC BY 4.0. Do not treat the two releases as interchangeable; verify their different contributors, inclusion rules, metadata, and labels. ISIC lists direct archive files and citation requirements.

**Risks:** Very many correlated lesions per patient and contributor institutions; split by patient. Crops from total-body photography differ from dermoscopy and phone photos. Patient grouping does not remove site or acquisition leakage. No direct seven-class compatibility.

### 4. ISIC 2019

**Publisher and source:** ISIC; [2019 challenge page](https://challenge.isic-archive.com/landing/2019/), [data/license page](https://challenge.isic-archive.com/data/), and [Archive training collection](https://api.isic-archive.com/collections/65/).

**Inventory and task:** Official source reports 25,331 training JPEGs and eight training diagnostic categories: melanoma, melanocytic nevus, basal cell carcinoma, actinic keratosis, benign keratosis (solar lentigo / seborrheic keratosis / lichen planus-like keratosis), dermatofibroma, vascular lesion, and squamous cell carcinoma. ISIC collection statistics list 12,264 specified lesions and 369 specified patients. Commonly reported image counts show marked imbalance: NV 12,875, MEL 4,522, BCC 3,323, BKL 2,624, AK 867, SCC 628, VASC 253, DF 239. These distribution values are reported in the [published ISIC-2019 dataset table](https://ailb-web.unimore.it/icpr/media/posters/11922.pdf); the official challenge page supplies the total/classes but not that table.

**Patient-ID uncertainty:** The current Archive summary's specified-patient count suggests patient links exist in Archive metadata. However, the official challenge download table describes the 2019 metadata as age, sex, general anatomic site, and common lesion identifier, not a patient ID. The exact challenge snapshot and a stable image-to-patient mapping are therefore **not verified**. Lesion grouping is available in challenge metadata; it is not a substitute for patient grouping.

**Format, license, and overlap:** JPEG training images, metadata and gold-standard lesion labels are provided by ISIC. Aggregate training license is CC BY-NC 4.0, with required contributor attribution and citation. The training aggregate combines BCN20000, HAM10000 and MSK-related sources. This creates known source-lineage overlap concern with HAM; do not represent it as an independent external cohort. Do not inspect the old 1,419-image subset to resolve overlap.

### 5. Derm7pt

**Publisher and source:** Simon Fraser University group; [official dataset site](https://derm.cs.sfu.ca/), and Kawahara et al., [Seven-Point Checklist and Skin Lesion Classification Using Multitask Multimodal Neural Nets](https://doi.org/10.1109/JBHI.2018.2824327).

**Inventory and labels:** The paper and dataset documentation report 1,011 lesion cases. Each case is multimodal: clinical photograph, dermoscopic photograph and structured metadata/checklist. Commonly reported diagnosis aggregation is BCC, NEV, MEL, MISC and SK; detailed label granularities include multiple nevus/melanoma types and miscellaneous diagnoses. The official data page describes 7-point criteria and diagnosis labels. Case-level image pairing is useful; it does not prove that different cases are different patients.

**Patient and license status:** The official dataset is described with patient metadata, but the accessible publisher page and cited public documentation did not verify a stable patient ID that links separate lesions from one patient. The exact patient-group field is **unverified**. The publisher hosts the files behind a data request/release; no clear dataset reuse/commercial license was found in the reviewed official materials. **No download recommendation until the publisher confirms both patient grouping and permitted use in writing.**

### 6. BCN20000

**Publisher and source:** Hospital Clinic Barcelona / BCN20000 authors, distributed through ISIC; [official Archive collection](https://api.isic-archive.com/collections/249/) and [dataset descriptor](https://doi.org/10.1038/s41597-024-03387-w).

**Inventory and metadata:** Archive reports 18,946 images, 5,440 specified lesions, and zero specified patients. The descriptor reports JPEG images at 1024 x 1024 and metadata including approximate patient age, sex, site, capture date, diagnosis, lesion identifier, and split. Multiple images may belong to one lesion; no unique patient identifier was verified. Eight training diagnoses (NV, MEL, SCC, BKL, BCC, AK, DF, VASC) and an OOD test category are reported.

**License/access:** The dataset descriptor reports CC BY 4.0 and the collection is listed in the ISIC Archive. Verify the exact attached attribution/license record and any contributor-level terms before reuse.

**Decision:** Despite relevant dermoscopy and larger scale, current official Archive data do not support patient-grouped splitting. It also contains ISIC/HAM lineage and is not an independent patient test candidate.

### 7. PH2

**Publisher and source:** ADDI / Universidade do Porto, Instituto Superior Tecnico, and Hospital Pedro Hispano; [official PH2 page](https://www.fc.up.pt/addi/ph2%20database.html).

**Inventory and labels:** 200 dermoscopic RGB images at 768 x 560, acquired with a Tuebinger Mole Analyzer at 20x. The official owner page reports 80 common nevi, 80 atypical nevi, and 40 melanomas, with medical segmentation and clinical/histological diagnosis annotations. No patient identifier or patient-level mapping is reported.

**License/access:** Research and educational use only; redistribution and commercial use prohibited. A short registration form is required for download. No patient-level splitting can be supported from the public description.

## Cross-dataset duplicates and source overlap

- ISIC 2019 contains HAM10000-derived images, so it is not an independent external cohort for the current HAM model.
- SIIM-ISIC 2020 and SLICE-3D are multicenter ISIC datasets. Their public metadata supports patient grouping within their own release, but the reviewed source pages do not prove image/patient disjointness from every prior ISIC dataset.
- PAD-UFES-20 is a separately collected UFES clinical-photo dataset. No cross-dataset duplicate audit was performed; absence of a reported overlap is not proof of none.
- Derm7pt and PH2 have small, separately sourced cohorts, but patient linkage and/or license restrictions limit their use.
- Do not access the old 1,419-image evaluation subset or its prediction artifacts to perform any overlap check. If overlap checks are later approved, use only non-embargoed datasets/artifacts and disclose any residual inability to verify.

## Suitability for Health-Nova-AI

The existing MobileNetV2 classifier accepts dermoscopic-style JPEG/PNG inputs and has seven HAM labels: AKIEC, BCC, BKL, DF, MEL, NV, VASC. It must remain unchanged in this research phase.

- **No verified exact seven-class patient-level replacement was found.**
- **PAD-UFES-20:** good candidate for a new six-class smartphone clinical-photo model and patient-grouped data partitions. Do not remap its labels into HAM's seven classes without a separately justified, clinician-reviewed ontology.
- **SIIM-ISIC 2020:** good candidate for a new binary dermoscopy model with patient-level splits, subject to non-commercial terms and a permitted overlap audit. It cannot validate the seven-class model.
- **SLICE-3D:** separate binary total-body-photo crop model; the 3D-TBP modality and labels require a different input pipeline and task card.
- **ISIC 2019:** closest class overlap but patient field uncertainty and direct HAM lineage block a patient-independent replacement claim.
- **Derm7pt / BCN20000 / PH2:** do not qualify as patient-level alternatives under the public evidence reviewed.

All work remains research-only. No dataset or model can confirm or rule out cancer. A patient-group split supports only a split design; it does not establish clinical validity or independence from a different source population.

## Remaining risks and unanswered questions

1. For PAD-UFES-20, verify the exact v1 archive's metadata column names, missing patient/lesion keys, duplicates, label consistency, and the attached license notice before building any split. The published dataset is modest and class imbalance may limit rare-class estimates.
2. Confirm whether Mendeley requires account authentication for downloading the archive in this environment; no special access application/DUA is stated on the record.
3. For SIIM-ISIC 2020, establish whether any selected records overlap with a permissible HAM development source without reading the embargoed 1,419-image subset. If that cannot be established, treat it as a patient-grouped new binary task only, not independent model evaluation.
4. For ISIC 2019, verify patient-key availability in the exact challenge metadata snapshot; the archive count and challenge metadata description are not equivalent evidence of a complete usable key.
5. For Derm7pt, obtain publisher confirmation of a patient grouping field and license terms before any data access.
6. For SLICE-3D, verify per-class counts by patient, exact dataset release/license, pixel shape, diagnosis time window, and duplicate policy before any future use.
7. Across all sources, run exact/near-duplicate checks and source-lineage review only on approved, non-embargoed files.

## Decision

**GO, conditional, for a future PAD-UFES-20 download and integrity-verification phase after explicit approval.** It is the clearest verified patient-keyed, licensed, openly listed option for a separate clinical-photo task. The next phase must stop if the downloaded metadata does not contain complete, stable patient IDs for all records or the archive license differs from the official record. Do not create split manifests or train in that phase unless separately authorized.

**NO-GO** for claiming any candidate as a patient-independent replacement or external validation of the current seven-class HAM10000 model. That task fit does not exist in the verified candidates. Keep the 1,419-image evaluated subset permanently excluded.

## Official source references

All sources below were accessed 2026-12-30.

1. [ISIC Challenge data and license page](https://challenge.isic-archive.com/data/) - counts, formats, labels, direct files, duplicate list, and aggregate licensing for 2018/2019/2020/SLICE-3D.
2. [ISIC 2019 challenge description](https://challenge.isic-archive.com/landing/2019/) - eight training diagnoses, 25,331 training images, and OOD test category.
3. [ISIC 2019 Archive collection](https://api.isic-archive.com/collections/65/) - 25,331 images, 12,264 specified lesions, 369 specified patients.
4. [SIIM-ISIC 2020 Archive collection](https://api.isic-archive.com/collections/70/) - 33,126 images, 32,701 specified lesions, 2,056 specified patients.
5. [SIIM-ISIC 2020 patient-centric dataset descriptor](https://doi.org/10.1038/s41597-021-00815-z) and [ISIC Research curation tools](https://github.com/ISIC-Research/2020-Challenge-Curation) - patient identifiers, multicenter mapping, and data curation.
6. [PAD-UFES-20 Mendeley Data v1](https://data.mendeley.com/datasets/zr7vgbcyr2/1) - official counts, patient and lesion references, diagnoses, PNG format, label evidence, ethics statement, and CC BY 4.0.
7. [SLICE-3D official data page](https://challenge.isic-archive.com/data/) and [dataset descriptor](https://doi.org/10.1038/s41597-024-03743-w) - counts, common patient identifier, input modality, task labels, and license variants.
8. [Derm7pt publisher site](https://derm.cs.sfu.ca/) and [Kawahara et al. paper](https://doi.org/10.1109/JBHI.2018.2824327) - 1,011 cases, paired modalities, checklist/diagnosis task. Patient-key and license remain unverified from public publisher documentation.
9. [BCN20000 Archive collection](https://api.isic-archive.com/collections/249/) and [dataset descriptor](https://doi.org/10.1038/s41597-024-03387-w) - image, lesion, and patient counts; metadata; image format; diagnosis design.
10. [PH2 owner page](https://www.fc.up.pt/addi/ph2%20database.html) - official counts, acquisition, annotations, research/education terms, and registration requirement.
11. [Published ISIC 2019 class-count table](https://ailb-web.ing.unimore.it/icpr/media/posters/11922.pdf) - class distribution; use as secondary corroboration because official challenge page provides category names and total but not per-class counts.

## Work performed

- Read the five requested project reports: cancer research systems audit, dataset verification, skin independent evaluation audit, train/validation final review, and model improvement plan.
- Researched official publisher/owner/ISIC source pages and dataset descriptors; this report labels unknowns rather than filling them by assumption.
- No dataset was downloaded; no package was installed; no model was trained; no inference was run; no production code, checkpoint, source dataset, or split manifest was modified. No MongoDB or application service was contacted.
