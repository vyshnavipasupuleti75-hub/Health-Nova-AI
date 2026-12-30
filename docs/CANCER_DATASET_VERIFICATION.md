# Cancer Dataset Verification and Training Readiness

**Prepared:** 2026-12-30
**Status:** Verification/readiness only. No download, image opening, training, fine-tuning, package installation, service/database access, or production-code change was performed.

## Executive decision

- **Current HAM10000 checkpoint:** retain it unchanged. Its recorded split is lesion-disjoint, not patient-disjoint. The validation scores are internal same-dataset validation scores only; the test manifest was not used. HAM10000 does not provide patient IDs, so a patient-level estimate cannot be recovered from its current metadata.
- **First blood task:** recommend **B-ALL peripheral-blood cell image classification (ALL-labelled cell vs normal cell)** using **C-NMC 2019**. It has an explicit B-ALL task, subject-level challenge phases, and a documented held-out phase. This is a cell-image research task; it is not patient diagnosis and does not establish a CBC-based cancer detector.
- **Readiness:** neither selected workstream is ready for training yet. For skin, the patient-level split requirement is blocked for HAM10000. For blood, the exact C-NMC archive/version count discrepancy must be reconciled and a reproducible patient manifest and trainer must be created. No compatible patient-linked image-plus-CBC dataset was identified.

## 1. Skin Cancer: local HAM10000 and leakage verification

### Local availability and verified inventory

The existing dataset is outside the project checkout at:

`D:\HealthNova-LungResearch\skin-lesion\HAM10000`

Read-only filesystem inspection found 10,015 `.jpg` files under `images/`. The local metadata/split records identify 10,015 unique image IDs and 7,470 lesion IDs. The class distribution in the local audit/manifests is:

| HAM/ISIC class | Images |
|---|---:|
| AKIEC | 327 |
| BCC | 514 |
| BKL | 1,099 |
| DF | 115 |
| MEL | 1,113 |
| NV | 6,705 |
| VASC | 142 |
| **Total** | **10,015** |

The metadata has diagnosis confirmation method, approximate age, sex, anatomic site, and lesion ID. It has **no patient identifier**. The official ISIC 2018 task describes the input as dermoscopic JPEG images and lists the seven lesion categories; the HAM source paper reports more than half of diagnoses confirmed by histopathology, with the remainder established by follow-up, expert consensus, or confocal microscopy ([ISIC 2018 Task 3](https://challenge.isic-archive.com/landing/2018/47/), [HAM10000 paper](https://doi.org/10.1038/sdata.2018.161)). The aggregate ISIC 2018 training data has attribution and non-commercial terms on the [official ISIC data page](https://challenge.isic-archive.com/data/).

Local split/artifact records inspected (metadata only): `manifests/{train,validation,test}.csv`, `audit/split_audit.md`, `audit/isic2018_task3_training_audit_20261229.md`, and `experiments/run_20261229_continued/REPORT.md` plus its config and metric JSON. No image pixels were opened in this verification.

### Existing split and leakage results

The local split audit reports a deterministic, seed-20261229, class-stratified **lesion-grouped 70/15/15** assignment. It groups official lesion IDs and exact SHA-256 matches, then balances class counts. The manifest counts were independently recounted:

| Split | Images | AKIEC | BCC | BKL | DF | MEL | NV | VASC |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Train | 7,010 | 229 | 360 | 769 | 80 | 779 | 4,694 | 99 |
| Validation | 1,502 | 49 | 77 | 165 | 17 | 167 | 1,006 | 21 |
| Test manifest | 1,503 | 49 | 77 | 165 | 18 | 167 | 1,005 | 22 |

Checks against all three manifests found 10,015 unique image IDs, **zero lesion-group IDs crossing splits**, and **zero exact SHA-256 groups crossing splits**. The audit records two exact duplicate pairs, both assigned entirely to train. It reports 7,470 lesion groups from 7,470 official lesion IDs, all class-pure.

The local audit does **not** contain a perceptual-hash or embedding-neighbor result. Therefore near-duplicate leakage is **not verified**. Near-duplicate detection and review remain required; the exact-hash result does not prove their absence. A newer independent analysis of HAM also discusses cross-lesion visual duplicates and the lack of patient IDs ([dataset-quality study](https://www.nature.com/articles/s41597-025-04382-5)); this is a reason to run a documented near-duplicate screen, not evidence that a particular local pair has leaked.

No patient identifiers exist in the checked local metadata. Therefore the existing split cannot establish patient separation: separate lesions belonging to one person could be in different subsets. The number of cross-split patients is unknowable from this dataset as released.

### Training and metric trustworthiness

The existing run used a frozen ImageNet MobileNetV2 feature backbone plus a seven-class head, 224×224 RGB input, weighted cross-entropy with weights from train only, Adam, seed 20261229, and 10 CPU epochs. Only the 7,010-row train and 1,502-row validation manifests were used for fitting/selection. The best checkpoint was selected at epoch 8 by validation macro-F1. The report explicitly says the 1,503-row test manifest was not accessed.

Recorded validation: accuracy 0.7623, macro precision 0.5356, macro recall 0.5731, macro-F1 0.5494. MEL recall is 0.4491 (167 validation images); DF recall is 0.2941 (17 images). These metrics are **plausible, internally documented lesion-disjoint validation measurements**, but they are not independently reproduced in this phase and do not estimate patient-level, external, or clinical performance. Model selection on validation means validation is not an unbiased final test. Strong NV dominance and low minority-class support further limit summary accuracy. No test-set performance is available.

### Recommended Skin split plan

**For the existing HAM 7-class model:** do not relabel its current numbers as patient-level. The current 70/15/15 lesion split may be preserved as a benchmark, with the test manifest kept locked until a separately approved evaluation. If used, call it an **internal lesion-disjoint test**, disclose unknown patient overlap, and first finish near-duplicate screening. It cannot satisfy patient-level train/validation/test requirements.

**For a genuinely patient-grouped skin experiment:** the official SIIM-ISIC 2020 data is a distinct **binary melanoma-vs-benign dermoscopy task**. ISIC lists 33,126 images and metadata entries including patient and lesion IDs; the official archive reports 2,056 specified patients and lists 425 duplicate images ([official ISIC data/terms](https://challenge.isic-archive.com/data/), [ISIC 2020 collection](https://api.isic-archive.com/collections/70/)). It is CC BY-NC 4.0 as an aggregate. If that different task is approved, use:

1. Inventory the exact licensed snapshot; resolve duplicate records and define one stable patient key before any split.
2. Assign whole patients, stratified on a predeclared patient-level grouping label, to approximately **70% training / 15% validation / 15% locked internal test**. Keep all lesions/images from a patient in exactly one partition. Record actual image and patient counts only after manifest construction.
3. Fit preprocessing, weights, thresholds, and calibration on training/validation only. Evaluate the locked internal test once.
4. Obtain a separately sourced, compatible dermoscopy cohort for an **external independent test**. No compatible external cohort with verified matching labels and patient mapping was established here. Until one is approved and available, report no external-test result.

This ISIC 2020 plan creates a separate binary model and cannot be used to claim patient-level validation of the current HAM seven-class checkpoint. PAD-UFES-20 is patient-indexed but consists of smartphone clinical photographs, not dermoscopy; it can support a separate clinical-photo task or a carefully defined domain-shift study, not a silent substitution of modalities ([official Mendeley Data v1](https://data.mendeley.com/datasets/zr7vgbcyr2/1)).

## 2. Blood cancer subtype and dataset comparison

The candidates below support cell morphology or narrow image-classification tasks. None alone supports a general patient-level leukemia diagnosis from arbitrary CBC or report data.

| Candidate | Task and modality | Samples / patients | IDs and labels | License / restrictions | Test and limitations |
|---|---|---|---|---|---|
| **C-NMC 2019 (recommended: B-ALL)** — [TCIA collection](https://www.cancerimagingarchive.net/collection/c-nmc-2019/) | Peripheral-blood microscopy cell images; B-ALL-labelled/malignant vs normal cell classification. | TCIA inventory currently lists 15,135 images and 118 subjects. Challenge phase records list 10,661 train cells / 73 subjects, 1,867 preliminary-test cells / 28 subjects, and 2,586 final-test cells / 17 subjects; those phase image counts sum to 15,114, so the release count discrepancy must be resolved from the exact downloaded manifest. Subject diagnoses are 69 ALL and 49 normal overall. | Patient/subject IDs are encoded in the challenge organization/naming and all three phases are subject-separated. The image target is a cell label, not a clinical patient prediction. | CC BY 3.0; cite the TCIA DOI and comply with [TCIA data-use rules](https://wiki.cancerimagingarchive.net/display/Public/Data%2BUsage%2BPolicies%2Band%2BRestrictions). | Final-test ground truth is not publicly supplied by TCIA; challenge scoring is via the official leaderboard. Use the preliminary phase as a locked test only if the exact release provides permissible labels. Same challenge cohort is not an external institution test. Count/phase mismatch blocks a frozen manifest today. |
| **AML-Cytomorphology_LMU** — [TCIA collection](https://wiki.cancerimagingarchive.net/pages/viewpage.action?pageId=61080958) | Peripheral blood smear single-cell morphology; AML and non-malignant controls, with expert morphology categories. | 18,365 cells, 200 subjects: 100 AML and 100 controls. | Subject count/grouping is reported by TCIA; expert cell labels with some independent re-annotation. Confirm cell-to-subject mapping and labels from the exact files before splitting. | CC BY 3.0 with TCIA attribution/data-use requirements. | Excellent candidate for cell morphology or blast-recognition research, but cell morphology labels are not equivalent to patient-level AML diagnosis. Single lab/scanner/stain; no independent institution test listed. Patient-group holdout can be constructed after mapping verification. |
| **Bone-Marrow-Cytomorphology_MLL_Helmholtz_Fraunhofer** — [TCIA collection](https://wiki.cancerimagingarchive.net/pages/viewpage.action?pageId=101941770) | Bone-marrow smear cell morphology, 21 categories. | 171,375 expert-annotated cells, 945 subjects; May-Grünwald-Giemsa/Pappenheim, brightfield 40×. | TCIA lists 945 subjects; the labels are cell morphology classes, not a uniform leukemia subtype target. Verify cell-to-subject mapping. | CC BY 4.0 with TCIA attribution/data-use requirements. | Strong for a separate marrow cell classifier. Mixed hematologic disease cohort and one specialized laboratory; not an ALL/AML patient diagnosis set and no independent site test listed. |
| **ALL-IDB1 / ALL-IDB2** — [University of Milan owner page](https://scotti.di.unimi.it/all/) | Peripheral smear microscope images/crops for ALL lymphoblast recognition. | IDB1: 108 full images; IDB2: 260 crops derived from IDB1 (not 368 independent cases). The owner describes roughly 39,000 blood elements in IDB1. | Expert image/cell labels; the official page does not provide a reliable patient-group split manifest. | Signed application/direct request; no general redistribution license clearly stated on the owner page. The owner discourages diagnostic use. | Small, weak patient-level split support. IDB2 is derived from IDB1, so they must not be treated as independent train/test cohorts. Not recommended as primary. |

### Recommendation: B-ALL / C-NMC 2019

Start with the narrow target **single-cell B-ALL vs normal cell classification**, not “detect blood cancer in a person.” C-NMC is the clearest match to an ALL subtype and has challenge-defined subject phases. First resolve the current 15,135 vs 15,114 source-count discrepancy and verify released labels and patient mapping. Do not call the final phase a locally evaluable test because the official source says its labels are withheld.

If the intended first objective instead becomes **AML cell morphology**, AML-Cytomorphology_LMU is a strong alternative: more subjects than C-NMC and expert morphology labels, but its classes are cell morphology categories. The MLL marrow dataset is a further morphology task, not an AML subtype classifier. Selection of one does not authorize downloading the others.

### Blood patient-level separation plan

- Make a metadata-only manifest with source image ID, subject ID, cell label, patient diagnosis cohort, source phase, file checksum, and license/version provenance. Never place crops/cells from one subject across subsets.
- Keep the official C-NMC training subjects as the development pool. Split those **subjects** into training and validation (suggested 80/20 subject split, fixed and recorded seed, stratified by subject diagnosis where possible). Do not split individual cells randomly.
- Keep the official preliminary-test subjects locked as an internal patient-disjoint test only if label availability and dataset terms are confirmed for the exact release. Do not tune on it. The final phase can only be described as leaderboard-scored if its labels remain unavailable.
- A separate institution’s B-ALL cohort is still needed for external testing. AML or MLL data are not independent test cohorts for a B-ALL task.
- Report cell-level and patient-clustered metrics separately. Any patient-level aggregation requires a prespecified aggregation rule and patient-level reference labels; cell labels alone do not define the diagnosis of every patient.

## 3. Upload Report values and future clinical-data feasibility

### What the current parser recognizes

Inspection of `backend/services/labCatalog.js`, `labParser.js`, and `documentRouter.js` shows that Upload Report supports PDF/JPEG/PNG report ingestion, digital PDF text extraction or OCR, then laboratory text/value parsing. The CBC/blood catalog currently recognizes these 15 analytes:

**Hemoglobin, WBC, platelet count, RBC, hematocrit/PCV, MCV, MCH, MCHC, RDW, neutrophils, lymphocytes, monocytes, eosinophils, basophils, and absolute neutrophil count (ANC).**

Other recognized laboratory categories include ESR/CRP/procalcitonin; glucose, HbA1c and estimated average glucose; renal values (creatinine, urea/BUN, eGFR, uric acid); electrolytes; liver enzymes and proteins; thyroid markers; iron/ferritin/B12/folate; coagulation; lipid/cardiac markers; tumor markers; urinalysis; infection tests; and vitals. These are parser-supported fields, not guaranteed fields in every report. The current routed pipeline treats pathology and radiology documents as unsupported for laboratory analysis; OCR text extraction must not be conflated with cancer image interpretation.

### Missing values, units, and ranges

Rows absent from a report remain absent; the model must not impute them as observed values. The parser normalizes recognized units to canonical units and retains report information. For some analytes, a missing unit may produce a **flagged assumed unit** candidate; a known incompatible unit is marked as a mismatch, and classification is withheld in uncertain cases. A missing or unreadable reference interval is not a measured value. OCR warnings/confidence and raw text can reflect extraction uncertainty. A future dataset manifest must preserve original value, original unit, canonical value/unit, source range, unit-assumed/mismatch state, OCR quality, and missingness separately. Exclude or review unverified/assumed-unit rows rather than silently treating them as confirmed.

### Is there image-to-clinical linkage in candidate data?

No compatible linkage was verified. C-NMC provides cell images/labels and subjects, not CBC values tied to those subjects. AML-Cytomorphology and MLL provide morphology images/annotations and subject grouping, but no compatible report-to-cell clinical table was identified in the official collection descriptions. HAM10000 provides lesion metadata, not CBC or linked patient clinical reports. MIMIC-IV has labs and `subject_id`, but it is a separate credentialed EHR dataset; it is not linked to these image cohorts and its diagnoses are not a pathology-adjudicated cancer reference for this task ([MIMIC-IV v3.1](https://physionet.org/content/mimiciv/3.1/)). Never join unrelated datasets by labels or demographics and imply they belong to the same patients.

**Feasibility:** preserve the existing Upload Report extraction as a future optional input schema only. Use synthetic reports for software tests. A research model needs a separately approved, licensed, patient-linked cohort with dated, clinically adjudicated labels. CBC alone can show nonspecific hematologic patterns; it cannot confirm or rule out leukemia. No existing report values should be fed into the proposed cell image model as though they came from the same people.

## 4. Imaging modality recommendations

| Modality | B-ALL/AML research relevance | Skin research relevance | Readiness decision |
|---|---|---|---|
| Peripheral blood smear microscopy | Directly relevant to the selected C-NMC cell task and AML cell morphology. | Not relevant. | Start with cell morphology only; patient-level diagnosis needs separate patient labels. |
| Bone marrow aspirate/smear microscopy | Clinically relevant morphology domain; MLL supports cell categories. It is a distinct stain/collection and should be a separate model/domain. | Not relevant. | Separate encoder/preprocessing/labels; do not pool with peripheral smear without a justified domain study. |
| CBC and laboratory report PDF/text | Potential future structured research branch, but only with linked, dated, reference-standard patient labels. Current Upload Report parser is not a leukemia diagnosis dataset. | Not a substitute for lesion imaging; any clinical risk factor branch needs a linked cohort. | Keep separate and preserve unit/missingness/OCR flags. No diagnosis claim. |
| X-ray | Not a direct cellular leukemia classification input; may relate to specific complications or a separately defined clinical question. | Usually not a primary lesion diagnostic modality. | No generic X-ray cancer model proposed. |
| CT/MRI | May support a separately specified lymphoma/staging/complication question, but not the selected B-ALL peripheral-cell task. | Not a general skin-lesion input. | Requires indication-specific patient cohort, targets, and model; exclude from this phase’s first tasks. |
| Skin dermoscopy | Not relevant to blood cancer. | Directly matches HAM and the existing 7-class checkpoint domain. | Keep the current dermoscopy model separate from clinical photos and histopathology. |
| Skin biopsy/histopathology | Not a substitute for peripheral/bone-marrow cytology; marrow is a different specimen and stain. | Scientifically relevant but a separate whole-slide pathology task (case-grouped, tissue-specific, tile-to-slide MIL). | Do not feed whole-slide tiles into MobileNetV2/HAM or mix its labels into dermoscopy classes. TCGA-SKCM has melanoma cases/slides, not benign controls ([GDC TCGA-SKCM](https://portal.gdc.cancer.gov/projects/TCGA-SKCM)). |

## 5. Hardware and storage

The previous project audit measured an Intel i5-1235U CPU with 12 logical processors, about 15.7 GiB installed RAM, and a CPU-only PyTorch environment. The existing HAM run used 8 CPU threads and took approximately 45 minutes of summed epoch time for 10 epochs, with roughly 4.55–6.03 GiB available RAM during that historical run. Treat those figures as a local baseline, not a guarantee. No CUDA-capable configured environment was verified.

The local HAM image directory is about 2.77 GB according to its acquisition audit, plus a 2.77 GB source ZIP, metadata/manifests, pretrained weights, and checkpoints. The checkpoint is about 9.2 MB and remains outside the repository. C-NMC’s official page lists a 10.44 GB package; AML-Cytomorphology lists about 11 GB; MLL lists 6.8 GB. Dataset extraction, duplicate-screen caches, preprocessing, checkpoints, and backup copies add space. Before any approved acquisition, reserve at least 2–3× the compressed download size for a single dataset and keep data outside Git. The prior audit found about 268 GiB free on D:, but recheck before an approved download; no storage was consumed in this phase.

The existing external Python environment has CPU PyTorch and torchvision but no pytest. This phase did not install dependencies or execute ML tests. A reproducible research environment and trainer for C-NMC do not currently exist in the project.

## 6. Blockers and exact next-phase steps

### Blockers

1. **HAM patient identity:** no patient ID is published in the local/classic HAM metadata; a patient-disjoint split cannot be claimed or constructed from lesion IDs alone.
2. **HAM near-duplicates:** exact duplicates were grouped, but perceptual near-duplicate screening has not been done.
3. **No untouched patient-level skin external test:** current 7-class checkpoint has no patient-disjoint test result or external test dataset. SIIM-ISIC 2020 enables patient-level splitting only for a different binary target; it does not repair HAM.
4. **C-NMC release reconciliation:** official inventory and challenge phase totals differ (15,135 vs 15,114). Resolve exact files, labels, and patient IDs before freezing a manifest.
5. **Blood trainer and evaluator:** no C-NMC training entry point or locked research pipeline was found in this project. The checked-out ML service’s normal model is not a blood cancer model.
6. **External test:** no separately sourced compatible B-ALL patient cohort with accessible reference labels was verified. Final C-NMC labels are withheld by the challenge.
7. **Clinical linkage:** no selected blood image cohort has compatible CBC/report values linked to the same subjects. Do not build a multimodal dataset from unrelated sources.
8. **License/use decision:** selected exact versions and commercial/noncommercial research scope need approval and recorded attribution. ISIC 2018/2020 aggregate terms are noncommercial; TCIA terms require attribution and policy compliance.

### Steps after explicit approval (no commands run here)

1. Approve **B-ALL/C-NMC cell classification** as the first blood task and confirm research-only/noncommercial use as applicable. Confirm whether the dataset is to be acquired via TCIA and its access tooling.
2. Approve the exact ISIC 2018/HAM path forward: retain existing lesion-level benchmark only, or select the separate ISIC 2020 binary task for patient-grouped research. Do not conflate them.
3. Before downloading, record the archive version, license, attribution, destination, estimated free-space requirement, and checksum plan. Do not reuse production reports or patient data.
4. After an approved C-NMC acquisition, build and review a metadata-only manifest: all files, subject IDs, labels, official phase, duplicate hashes, missing/extra rows, and count reconciliation. Assert zero subject overlap between train, validation, and held-out test.
5. Implement a new isolated research trainer/evaluator only after approval; use a fresh experiment directory and immutable manifests. The project currently has no truthful runnable C-NMC training command. Inventing one now would imply code exists when it does not.
6. Run train/validation first, choose the checkpoint only on predeclared validation metrics, and evaluate the locked patient-held-out phase once. Report cell-level metrics and patient-clustered uncertainty separately. Obtain a distinct external test cohort before claiming external validation.
7. For a future report branch, first define a consented/authorized patient-linked clinical cohort and reference standard. Keep extracted units, ranges, missingness, OCR flags, authentication, report ownership, and existing calculations unchanged. Do not restore Research Predictions or claim diagnosis.

## 7. Sources

- [TCIA C-NMC 2019 collection and challenge-phase details](https://www.cancerimagingarchive.net/collection/c-nmc-2019/)
- [TCIA AML-Cytomorphology_LMU](https://wiki.cancerimagingarchive.net/pages/viewpage.action?pageId=61080958)
- [TCIA Bone-Marrow-Cytomorphology MLL](https://wiki.cancerimagingarchive.net/pages/viewpage.action?pageId=101941770)
- [ALL-IDB official owner/access page](https://scotti.di.unimi.it/all/)
- [TCIA data usage policy](https://wiki.cancerimagingarchive.net/display/Public/Data%2BUsage%2BPolicies%2Band%2BRestrictions)
- [ISIC official data and license descriptions](https://challenge.isic-archive.com/data/)
- [ISIC 2018 Task 3](https://challenge.isic-archive.com/landing/2018/47/) and [HAM10000 source paper](https://doi.org/10.1038/sdata.2018.161)
- [ISIC 2020 official collection metadata](https://api.isic-archive.com/collections/70/)
- [PAD-UFES-20 official Mendeley Data record](https://data.mendeley.com/datasets/zr7vgbcyr2/1)
- [MIMIC-IV v3.1](https://physionet.org/content/mimiciv/3.1/)
- [NCI GDC TCGA-SKCM](https://portal.gdc.cancer.gov/projects/TCGA-SKCM)
- [HAM dataset quality and leakage study](https://www.nature.com/articles/s41597-025-04382-5)
