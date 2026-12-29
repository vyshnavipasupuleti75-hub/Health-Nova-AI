# Cancer Dataset Candidates and Pipeline Readiness

Audit date: 2026-12-28. This is a source review and implementation plan, not a dataset inspection or model evaluation. None of these files are present in this repository, so no cancer model was trained. Candidate licensing and availability must be rechecked when acquiring a specific snapshot.

## Local data and model status

The repository contains no locally available lung, brain, skin, cervical, colorectal, prostate, or oral cancer dataset. The existing upload service accepts PDF, JPEG, and PNG for text extraction/OCR; this is not image classification. It has no DICOM, NIfTI, mammography, dermoscopy, or histopathology image model. Keyword-based document routing now sends suspected pathology, radiology, screening, symptom-history, and unknown content to the unsupported response and does not invoke the liver model.

## Category candidates

| Category | Documented candidate and labels | License / provenance | Suitable task and limits |
|---|---|---|---|
| Lung | TCIA LIDC-IDRI: 1,010 subjects, chest CT DICOM and radiologist nodule annotations. Annotation is not a malignancy target. LUNGx provides only a small challenge set (10 CT cases), inadequate as a standalone training cohort. | LIDC-IDRI is distributed under CC BY 3.0 with TCIA citation requirements. | At most a nodule annotation/detection research pipeline after acquiring and inspecting data. Not a validated cancer-vs-no-cancer classifier. Need pathology-linked labels and independent cohorts for such a target. |
| Brain tumors | BraTS 2021: multi-parametric MRI and expert tumor-region labels for glioma cases. | Challenge registration and usage/citation terms apply; the cited challenge page does not establish a general open license for arbitrary redistribution. | Segmentation of labeled glioma subregions may be evaluated as a distinct research task. It does not establish general tumor detection or cancer-negative screening. |
| Skin cancer | HAM10000: 10,015 dermoscopic images, seven diagnostic categories, with lesion/patient identifiers in dataset metadata. | CC BY-NC 4.0; noncommercial and attribution conditions apply. | Dermoscopic lesion classification only. Class imbalance and repeated observations require grouped splitting; ordinary phone photos are outside its validated input domain. |
| Cervical cancer | UCI Cervical Cancer (Risk Factors): 858 records, 36 features, missing values, and separate Hinselmann, Schiller, Cytology, and Biopsy target columns. | UCI dataset 383; CC BY 4.0. | Potential tabular biopsy-label experiment after schema inspection. The targets are related clinical tests; using them as features would leak outcome information. It is not a cervical image model or population screening validation. |
| Colorectal cancer | NCT-CRC-HE-100K: 100,000 H&E image patches across nine tissue classes, sourced from 86 slides; separate CRC-VAL-HE-7K cohort is documented. | Zenodo record specifies CC BY 4.0. | Histology tile classification, with slide/patient grouped splits and independent validation. Tissue classes do not directly equal patient-level cancer status. |
| Prostate cancer | PROSTATEx: multiparametric prostate MRI challenge data; training cohort of 204 subjects and test cohort of 140. Labels concern lesions and clinical significance. | TCIA CC BY 3.0 and TCIA usage/citation requirements. | MRI lesion/clinically-significant lesion task only. It is not a general prostate cancer negative assurance; use challenge split as specified and check current successor datasets/terms. |
| Oral cancer | Bangladesh Multi-Institution Oral Cancer Dataset (BMIOCD): described as 800 oral-cavity photos from four institutions, 330 cancer / 470 non-cancer. | Mendeley Data record says CC BY 4.0. | Promising image-classification candidate, but the actual files, label table, image quality, institution grouping, and patient overlap must be inspected before training. It is not currently local and not clinically validated. |

## Pipeline design after data acquisition

Keep each category as an independent task and artifact. Record source URL/DOI, snapshot date, license text, archive/file hashes, label definition, inclusion/exclusion rules, patient/site identifiers, and original schema. Inspect every file before training. Split by patient (and by institution/site for external generalization when possible); stratify only where group constraints allow. Fit imputation, encoding, scaling, feature selection, and tuning only inside training folds. Compare a simple majority/stratified baseline with an appropriate task-specific model. Freeze a held-out test set. Report class counts, missingness, duplicates, invalid values, confusion matrix, sensitivity/recall, specificity, precision, F1, ROC-AUC where defined, uncertainty, and train/validation/test counts. Persist the preprocessing/model together with schema and provenance metadata under a new immutable version. Image segmentation and multiclass pathology tasks need task-appropriate metrics (e.g., Dice/IoU or macro metrics) in addition to binary screening metrics.

Do not route generic JPEG/PNG photos or PDFs into these candidate image models. A modality-specific inference endpoint must validate modality, image dimensions/encoding, and task schema, and return an explicit unsupported result when its exact model is unavailable. A positive result must be described as a screening/research signal requiring clinician review; a negative model score must never be presented as ruling out cancer.

## Primary source records

- [TCIA LIDC-IDRI](https://www.cancerimagingarchive.net/collection/lidc-idri/)
- [UPenn BraTS 2021](https://www.med.upenn.edu/cbica/brats2021/)
- [Harvard Dataverse HAM10000](https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/DBW86T)
- [UCI Cervical Cancer Risk Factors](https://archive.ics.uci.edu/dataset/383/cervical+cancer)
- [Zenodo NCT-CRC-HE-100K](https://zenodo.org/records/1214456)
- [TCIA PROSTATEx](https://www.cancerimagingarchive.net/collection/prostatex/)
- [Mendeley BMIOCD](https://data.mendeley.com/datasets/x4rkbb9zbk/1)

