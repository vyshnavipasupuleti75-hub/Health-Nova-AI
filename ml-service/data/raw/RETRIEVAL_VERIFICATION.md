# Dataset retrieval and source verification

Checked: 2026-12-28. This report records source files retrieved into this directory and files already present. Source archives and extracted members were preserved byte-for-byte. No source data was edited, cleaned, deduplicated, converted, or used for training. Existing model artifacts and registry were not touched.

## Verification summary

| Requested dataset | Retrieved source file(s) | Source / license | Content verification | Status for training |
|---|---|---|---|---|
| UCI ILPD | Existing `Indian Liver Patient Dataset (ILPD).csv`; new `ilpd-indian-liver-uci-225.zip` archive | UCI dataset 225, CC BY 4.0 | The source CSV inside the newly downloaded archive has the same SHA-256 as the existing project CSV. 583 rows; 10 features plus selector; selector 1: 416, 2: 167; 13 exact repeated rows; 4 blank A/G ratio cells. | Source identity and license verified. Existing model uses this already. Do not overwrite the model artifact. |
| UCI Heart Disease | `heart-disease-uci-45.zip`; extracted `processed.cleveland.data`, `heart-disease.names` | UCI dataset 45, CC BY 4.0 | The 303-row processed Cleveland file has 13 features plus native target `num`. Counts: 0:164, 1:55, 2:36, 3:35, 4:13. `ca` has 4 `?` cells; `thal` has 2. No exact duplicate rows. | Source identity and license verified. Binary mapping (0 vs 1–4) needs to be fixed explicitly before training. |
| Pima Indians Diabetes | `pima-indians-diabetes-openml-37.arff` | Downloaded from OpenML dataset 37. Kaggle's corresponding Pima listing is reported as CC0, but Kaggle metadata and archive endpoints returned HTTP 403 in this session; the license could not be confirmed directly for the exact downloaded OpenML file. | 768 rows; 8 numeric features plus native `class` values `tested_positive` 268 / `tested_negative` 500; no missing markers or exact duplicate rows. | License not sufficiently verified for the exact retrieved file. Do not train until terms are confirmed. |
| Breast Cancer Wisconsin Diagnostic | `breast-cancer-wisconsin-uci-17.zip`; extracted `wdbc.data`, `wdbc.names` | UCI dataset 17, CC BY 4.0 | 569 rows; 30 numeric FNA-derived features plus ID and native `diagnosis`. B:357, M:212. No missing values or exact duplicate rows. The source has categorical diagnosis `B`/`M`; it does not contain a numeric target column. | Source identity and license verified. ID must not be used as a predictor. |
| Disease Symptom Prediction | `disease-symptom-kaggle-itachi9604.zip`; extracted `symptom-dataset.csv`, `symptom-severity.csv`, `symptom-description.csv`, `symptom-precaution.csv` | Kaggle listing `itachi9604/disease-symptom-description-dataset`. A third-party snapshot of Kaggle metadata reports CC BY-SA 4.0, but the Kaggle metadata page was not readable in this session; direct license confirmation is pending. | The archived `dataset.csv` is 4,920 rows × 18 columns: `Disease` plus `Symptom_1` through `Symptom_17`. It has 41 classes at 120 rows each and a 131-name symptom vocabulary across those slots. It is not a 492-row file with target `prognosis` and 131 binary feature columns. It has 4,616 exact duplicate rows; only 304 distinct feature/label rows remain (5–10 per class). Symptom slots are blank from 0 to 4,848 rows depending on position. The separate severity table has 133 rows, 132 distinct symptom strings, and a repeated `fluid_overload` entry. | Does not match the previously specified schema/record count, and its license was not directly confirmed. Do not train this as the requested prognosis dataset. Original archive remains unchanged. |

## Exact downloaded files and fingerprints

SHA-256 values are over the on-disk bytes. CSV/ARFF members extracted from ZIPs were written without transformations.

| File | Bytes | SHA-256 |
|---|---:|---|
| `ilpd-indian-liver-uci-225.zip` | 23,931 | `60e18fbfe7f84daf58c178ea280ba5fe8db7e2507aabce01b57425b3b822cf0b` |
| `Indian Liver Patient Dataset (ILPD).csv` (pre-existing and hash-identical to UCI archive member) | 23,755 | `84feac16488de5cf89bd22bd802c77f25841fe93e9ddd32355683e94d46c3425` |
| `ilpd-official-source.csv` (unmodified extracted member; same bytes as pre-existing file) | 23,755 | `84feac16488de5cf89bd22bd802c77f25841fe93e9ddd32355683e94d46c3425` |
| `heart-disease-uci-45.zip` | 128,894 | `b17cd273da9ce1caa4710fce80227ea454d4dbf9fcbc8e6a9121672751563adc` |
| `processed.cleveland.data` | 18,461 | `a74b7efa387bc9d108d7d0115d831fe9b414b29ae7124f331b622b4efa0427c8` |
| `breast-cancer-wisconsin-uci-17.zip` | 51,284 | `bc154869ef13f753f9e2b5a17e248cfe1ba4b6721db7c4da9f4880e40b05d3af` |
| `wdbc.data` | 124,103 | `d606af411f3e5be8a317a5a8b652b425aaf0ff38ca683d5327ffff94c3695f4a` |
| `pima-indians-diabetes-openml-37.arff` | 37,419 | `4eddd5b2b64679e8888348e306520a393d6a28e1ddc9643cfb76fc5d912d6d40` |
| `disease-symptom-kaggle-itachi9604.zip` | 30,775 | `327bd46217bbeeafc30c8b0e1670fff620205fd1f15df210cf607055d9493efd` |
| `symptom-dataset.csv` | 632,202 | `ebbd391c4ba4d64f57a00eb3d0a55f0ca9b920b0c5de6b9af4234e72519c9618` |
| `symptom-severity.csv` | 2,332 | `cb5a84b5ebde81bb18738b7e7733bcbc5abdc667b4376893fb1774d8c444bc8d` |
| `symptom-description.csv` | 11,025 | `e0581662e815509596707ebb5b31efb44539562b451ecef8c1246aa713b7d832` |
| `symptom-precaution.csv` | 3,488 | `49371294708232b928f68fc60e9837e5cab8b90d450b7bd90f7305795bb6d311` |

`heart-disease.names` and `wdbc.names` are also retained byte-for-byte from their source archives; they document the feature dictionaries. Their hashes are `ec7ed5aa4ed8321097808f47b836301c2a0c36f3bb09c40b8b43b622363e6b61` and `840e04e3f20f8a5b326892f3b9cbc01c4cd6f7e6c597630b701ef6c0ac79f5ef`, respectively.

## Source URLs and citations

- ILPD: <https://archive.ics.uci.edu/dataset/225/ilpd+indian+liver+patient+dataset>; archive <https://archive.ics.uci.edu/static/public/225/ilpd+indian+liver+patient+dataset.zip>; DOI 10.24432/C5D02C; CC BY 4.0.
- Heart Disease: <https://archive.ics.uci.edu/dataset/45/heart+disease>; archive <https://archive.ics.uci.edu/static/public/45/heart+disease.zip>; DOI 10.24432/C52P4X; CC BY 4.0. The `processed.cleveland.data` file was selected because it is the documented 303-record Cleveland subset.
- Pima: OpenML dataset 37 <https://www.openml.org/d/37>; downloaded static artifact <https://data.openml.org/datasets/0000/0037/dataset_37.arff>. Kaggle listing <https://www.kaggle.com/datasets/uciml/pima-indians-diabetes-database> reports CC0 in available indexed metadata, but direct verification/download returned 403; the exact downloaded artifact's license is therefore not treated as verified.
- Breast Cancer Wisconsin Diagnostic: <https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic>; archive <https://archive.ics.uci.edu/static/public/17/breast+cancer+wisconsin+diagnostic.zip>; DOI 10.24432/C5DW2B; CC BY 4.0.
- Symptoms: <https://www.kaggle.com/datasets/itachi9604/disease-symptom-description-dataset>; downloaded via <https://www.kaggle.com/api/v1/datasets/download/itachi9604/disease-symptom-description-dataset>. A third-party snapshot of the Kaggle metadata reports CC BY-SA 4.0: <https://nichedb.dev/i/752355212>. Primary license metadata was not accessible for direct confirmation.

## Training gate

No models were trained and no evaluation numbers were generated in this retrieval phase. Before training the requested five-model set, obtain or confirm a symptom dataset whose original schema matches the intended task, and confirm licenses for the exact Pima and symptom source snapshots. The symptom data currently retrieved is heavily duplicated and has only 5–10 distinct feature vectors per class after exact-row deduplication; a random row split before deduplication would leak repeated examples across splits. Any future preprocessing must leave these source files untouched and must deduplicate exact records before splitting, with a documented per-class feasibility check.

