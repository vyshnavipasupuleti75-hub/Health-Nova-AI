# Dataset reconciliation and readiness audit

Audit date: 2026-12-28. Read-only audit of data and model artifacts. No training, data edits, deduplication, artifact changes, registry changes, or API changes were performed. The only file created for this audit is this report.

## Readiness summary

| Dataset | Status | Reason |
|---|---|---|
| ILPD | **NEEDS REVIEW** | The existing Excel workbook could not be found, so the requested three-way comparison is incomplete. The existing project CSV and the freshly downloaded official UCI CSV are byte-identical and agree on observed counts. |
| Heart Disease | **READY** | Official UCI Cleveland file and CC BY 4.0 provenance verified; native target `num` has a documented, tested binary mapping. Six missing feature values require train-fold preprocessing. |
| Pima Diabetes | **BLOCKED** | OpenML data file was downloaded and inspected, but exact license terms for that exact artifact were not directly verified. The Kaggle download and metadata endpoints returned 403. |
| Breast Cancer Wisconsin Diagnostic | **READY** | Official UCI source and CC BY 4.0 verified; native diagnosis labels B/M have a tested mapping. Exclude row ID from features. |
| Disease Symptoms | **BLOCKED** | The retrieved Kaggle source does not match the previously described 492-row `prognosis` workbook schema; its direct license metadata was inaccessible. Exact-row deduplication leaves only 304 distinct combinations, just 5–10 per class. |

“READY” means source/schema/label handling are ready for research training, not clinically suitable or validated. No model was trained in this audit.

## 1. ILPD three-way reconciliation

### Files found

- No `.xlsx` workbook was found under the project tree or available Codex attachments directory. Therefore the requested existing Excel workbook cannot be compared; its presence, sheet names, target column, and contents are unknown.
- Existing project CSV: `ml-service/data/raw/Indian Liver Patient Dataset (ILPD).csv`.
- Newly downloaded UCI source member: `ml-service/data/raw/ilpd-official-source.csv`, extracted without content modification from `ilpd-indian-liver-uci-225.zip`.

The two available CSVs are **byte-identical**: 23,755 bytes and SHA-256 `84feac16488de5cf89bd22bd802c77f25841fe93e9ddd32355683e94d46c3425`. Both parse to 583 rows and 11 columns in the documented headerless source order. Both have target `Selector` counts `1: 416`, `2: 167`; 13 exact duplicate rows; and 4 empty `A/G Ratio` values. No row-count, target-distribution, duplicate, or missingness difference exists between the two CSVs.

**Authoritative source:** UCI dataset 225 and its official archive. The UCI record states 583 instances, 416 liver-patient and 167 non-liver-patient records, and labels the target `Selector`; its published metadata says “no” missing values, which conflicts with the four blank A/G cells observed in the downloaded file. The bytes themselves are verified against the official archive. The UCI source is licensed CC BY 4.0. See [UCI ILPD record](https://archive.ics.uci.edu/dataset/225/ilpd+indian+liver+patient+dataset).

No Excel file is available to establish whether it contains the same rows/labels, a renamed target such as `Dataset_Target`, transformed feature values, or a different duplicate/missing-value profile. Do not replace either CSV or the Excel workbook if one later appears; compare hashes, parsed rows, and target mappings first.

## 2. Pima license and data verification

Retrieved file: `ml-service/data/raw/pima-indians-diabetes-openml-37.arff`, SHA-256 `4eddd5b2b64679e8888348e306520a393d6a28e1ddc9643cfb76fc5d912d6d40`. Its source is [OpenML dataset 37](https://www.openml.org/d/37), downloaded from the OpenML static artifact URL recorded in the retrieval manifest.

Observed data: 768 rows, 8 numeric predictors and native target `class`; `tested_positive: 268`, `tested_negative: 500`; no missing markers and no exact duplicate rows. The feature columns are `preg`, `plas`, `pres`, `skin`, `insu`, `mass`, `pedi`, and `age`.

**License finding:** Kaggle’s corresponding [Pima dataset listing](https://www.kaggle.com/datasets/uciml/pima-indians-diabetes-database) is reported as CC0 in available indexed references. However, the downloaded bytes came from OpenML, OpenML’s accessible record did not provide a license declaration, and direct Kaggle metadata/download requests returned HTTP 403. This is insufficient to verify exact terms for the retrieved artifact. **Status: BLOCKED; do not train until the exact artifact’s license/provenance is confirmed from an authoritative record or its distributor.**

## 3. Heart target mapping

The official UCI Heart Disease record identifies `num` as the native target, with 0 representing absence and 1–4 representing presence; it reports the usual Cleveland binary task as distinguishing 0 from 1–4. Source: [UCI Heart Disease](https://archive.ics.uci.edu/dataset/45/heart+disease), CC BY 4.0.

Recommended derived mapping (native `num` remains unchanged in the source):

| Native `num` | Derived binary target | Meaning |
|---:|---:|---|
| 0 | 0 | No angiographic disease label in this dataset |
| 1, 2, 3, 4 | 1 | Disease present at the dataset’s nonzero severity categories |

Observed native counts: 0:164, 1:55, 2:36, 3:35, 4:13. Derived binary counts are 0:164 and 1:139 (303 total). A read-only assertion test passed: every observed `num` value maps, counts match, and the source file’s native values were not changed. The mapping is a dataset convention, not a medical diagnostic definition. `ca` has 4 `?` values and `thal` has 2; missing-value handling must be fit within training folds.

## 4. Breast Cancer target mapping

The official [UCI WDBC record](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic) (CC BY 4.0) has 569 rows, 30 numeric FNA-derived measurements, an identifier, and native categorical `diagnosis`. It has no native numeric target column.

Recommended derived mapping, with the source labels preserved:

| Native diagnosis | Derived target | Meaning |
|---|---:|---|
| `B` | 0 | Benign |
| `M` | 1 | Malignant |

Counts are B:357 and M:212. A read-only assertion test passed: only B/M occur, mapping produces 357/212, and inverse mapping round-trips all values. Exclude `id` from model features. No missing values or exact duplicate source rows were observed.

## 5. Symptom duplicate investigation

Retrieved `symptom-dataset.csv` from the `itachi9604/disease-symptom-description-dataset` archive. The raw file has 4,920 rows and 18 columns: `Disease` plus 17 positional symptom fields. It contains 41 labels, each repeated exactly 120 times, and 131 distinct nonblank symptom names. This differs from the earlier described 492-row, 131 binary-feature, `prognosis` schema; this Kaggle item uses a categorical `Disease` target and symptom slots.

There are 304 distinct ordered feature/label combinations among 4,920 rows, so 4,616 rows are exact repeats. Repetition counts per combination range from 6 to 90 (observed frequencies: 6×216 combinations, 12×45, 18×2, 66×6, 72×19, 78×12, 84×2, 90×2). Each class has only 5–10 distinct ordered combinations. Treating each row as an independent patient is unsupported: no subject IDs or independent-patient provenance are available. The repeats may be intentional replication/template construction, but the source does not document why; their origin cannot be established from the file alone.

Canonicalizing each row to a set of nonblank symptoms still yields 304 unique symptom sets, with no cross-label collisions in this file. This does not establish independent observations. Random row splitting would put identical patterns in both training and test sets and produce leakage. Deduplicating exact rows before splitting would leave very few combinations per class (minimum 5), making stable cross-validation and generalization estimates weak. A grouped split by pattern could be technically formed for some classes but would not create independent patient evidence.

**License finding:** the primary [Kaggle dataset page](https://www.kaggle.com/datasets/itachi9604/disease-symptom-description-dataset) and public metadata endpoint were not readable in this session. A [third-party snapshot of Kaggle metadata](https://nichedb.dev/i/752355212) reports CC BY-SA 4.0 for dataset version 2, but that is secondary evidence and does not resolve the source’s provenance or the schema discrepancy. **Status: BLOCKED; do not train until the license is confirmed from the primary listing and the intended dataset version/task is settled.**

## Recommended next steps

1. Locate the expected ILPD Excel workbook (if it is still part of the intended inputs) and compare its `Dataset` sheet against the two byte-identical UCI CSVs. Until then, use the official UCI CSV as the canonical source and retain the reconciliation caveat.
2. Obtain authoritative license evidence for the exact OpenML Pima artifact and the exact Kaggle symptom version. Keep downloaded sources unchanged.
3. Decide whether the symptom model is intended to use the retrieved 4,920-row `Disease`/slot dataset or a different `prognosis` workbook. Do not silently rename or substitute.
4. If proceeding with the 4,920-row symptom file later, deduplicate exact records only in a derived training copy before any split; report that the resulting 304 patterns (5–10 per label) are not demonstrated independent samples and may be insufficient for meaningful held-out evaluation.
5. For Heart, preserve native `num` and derive 0-versus-1–4 only in the training pipeline. For WDBC, preserve B/M and derive B→0, M→1; do not include ID as a predictor.
6. No clinical validation or diagnostic suitability is established by this data audit.

