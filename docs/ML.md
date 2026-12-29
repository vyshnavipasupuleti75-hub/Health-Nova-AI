# HealthNova ML pipeline (experimental)

**Intended use:** research/education. The model gives a coarse "does this liver panel resemble the liver-patient group of a
small research dataset" signal. It is **not a diagnosis**, cannot identify a cause, and is shown in the app separately from
measured values, reference-range findings and the AI explanation.

## Dataset
| | |
|---|---|
| Name | ILPD (Indian Liver Patient Dataset) |
| Source | UCI Machine Learning Repository, dataset 225: https://archive.ics.uci.edu/dataset/225/ilpd+indian+liver+patient+dataset |
| License | CC BY 4.0 (stated on the dataset page; the API `license` field was empty). Attribution: Ramana, Surendra, Babu, Venkateswarlu (2012) |
| Rows | 583 (13 exact duplicates removed -> 570); 441 male / 142 female; ages 4-90 (ages above 89 stored as 90) |
| Target | `Selector`: 1 = liver patient (positive class, 416 raw), 2 = non-liver patient (167 raw) |
| Features | age, sex, total/direct bilirubin, ALP, ALT, AST, total protein, albumin (+ reported A/G ratio, 4 missing, **not used**) |
| Local copy | `ml-service/data/raw/` with `SOURCE.md` (hash, provenance) |

Every model input exists as a standard liver-function-test value, which is why this dataset was chosen over the others
evaluated in `backend/docs/DATASETS.md` (CKD, HCV, thyroid, heart disease, Pima, BRFSS need features a routine report lacks).

## Pipeline (`ml-service/hn_ml/`)
1. `data.py`: load, schema/target/category validation, impossible-value check, exact-duplicate removal **before** splitting.
2. `features.py`: row-wise engineering: `is_male`, `direct_fraction = DB/TB`, `ast_alt_ratio`, `ag_ratio = albumin/(total protein - albumin)` (derived because reports rarely print A/G; on ILPD it tracks the reported column, median absolute difference 0.03).
3. `train.py`: stratified 60/20/20 split (target+sex, seed 42) -> imputer fitted on **train only** -> per family 5-fold CV grid search on **train only** -> fit -> train + validation metrics -> **select family by validation ROC-AUC** -> evaluate both on the untouched test set once -> bootstrap 95% CIs -> versioned artifact `models/<version>/{model.joblib,model_card.json}` and `models/current.json`.
4. `predict.py` / `service.py`: strict validation, prediction, explanation, HTTP API.

Class imbalance (~71% positive): Random Forest `class_weight=balanced`, XGBoost `scale_pos_weight`; the threshold stays 0.5. ILPD has **no patient ID**, so patient-level leakage cannot be excluded.
Prediction explanation = change in score when one input is replaced by the training median (sex: swapped). Descriptive, not causal.

## Results (model `1.0.0+b58b3c856a52`, test split n=114, seed 42)
Real numbers from `model_card.json`; regenerate by retraining.

| Test set | Accuracy | Precision | Recall | Specificity | F1 | ROC-AUC |
|---|---|---|---|---|---|---|
| Random Forest (selected) | 0.658 | 0.784 | 0.716 | 0.515 | 0.748 | 0.733 (95% CI 0.638-0.820) |
| XGBoost | 0.675 | 0.923 | 0.593 | 0.879 | 0.722 | 0.776 (95% CI 0.681-0.860) |

Validation ROC-AUC: RF 0.752, XGBoost 0.730 -> **Random Forest selected** (the rule was fixed before looking at the test set; XGBoost happened to score a higher test AUC, but the intervals overlap heavily).
Always predicting "liver patient" scores 0.711 accuracy on this test set, so **the model's accuracy is below that baseline**: it is a weak signal. Random Forest also overfits (train ROC-AUC 1.00 vs validation 0.75). Probabilities are **not calibrated** (calibration not evaluated).

## Report integration
Upload -> OCR/PDF text -> parser -> `services/mlClient.js` maps only exactly-read values (canonical units) to model inputs -> ML service -> result stored in `analysis.mlPrediction`.
- No liver values in the report -> `out-of-scope` (card hidden). Some but not all -> `unsupported` with the missing names. Nothing is guessed or imputed; `<`-style or implausible values count as missing.
- Service down/slow/unconfigured -> `unavailable`/`disabled`; analysis continues, no prediction is invented.
- Gemini is told only qualitatively which group the pattern resembles and must not quote a score; it never receives or invents metrics.
- `GET /api/reports/ml/model-performance` (authenticated) feeds the "AI Model Performance" section (aggregate test-set metrics, comparison, confusion matrix, precision/recall/F1, train vs validation, limitations). Older saved reports have no `mlPrediction` and render unchanged.

## Operating it
- Install/run: see README. Python 3.12; pinned in `requirements.txt`. Artifacts are pickles: load only ones you trained.
- Env (service): `ML_SERVICE_API_KEY` (required; without it `/v1/*` returns 503). Env (backend): `ML_SERVICE_URL`, `ML_SERVICE_API_KEY`, `ML_SERVICE_TIMEOUT_MS`. Never commit real keys.
- Deploy: bind to `127.0.0.1` or a private network only, behind the Node backend; do not expose publicly. Medical values are never logged.
- Retrain: `python -m hn_ml.train`, commit/ship the new `models/<version>/` and `current.json`. Models are never retrained per upload.

## Why not U-Net
U-Net is an image-segmentation network. Lab values are a small structured table, for which tree ensembles are appropriate. U-Net would only make sense for a separate imaging/segmentation task, which this project does not implement.

## Limitations
Single-region 583-record dataset; coarse label; small test set (wide intervals); no calibration; no external validation; adult/child mix; only reports containing a complete liver panel with age and sex are supported.

## Configuration (exact steps)
1. Generate one long random secret (do not reuse any other secret):
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
2. **ML service**: set `ML_SERVICE_API_KEY` to that secret in the environment that starts it (cmd: `set ML_SERVICE_API_KEY=...`; PowerShell: `$env:ML_SERVICE_API_KEY="..."`; Linux: `export ...`), then from `ml-service/`:
   `uvicorn hn_ml.service:app --host 127.0.0.1 --port 8001`. The service does not read `.env` files; see `ml-service/.env.example`.
3. **Backend** `backend/.env` (git-ignored; only `.env.example` is committed):
   ```
   ML_SERVICE_URL=http://127.0.0.1:8001
   ML_SERVICE_API_KEY=<same secret>
   ML_SERVICE_TIMEOUT_MS=4000
   ```
4. Restart the backend. `GET http://127.0.0.1:8001/health` returns the model version.

Failure behaviour (each case is covered by a test or was exercised live, see "Verification"):

| Situation | Result |
|---|---|
| `ML_SERVICE_URL` or key empty in backend | model disabled (one logged warning if only one of the two is set); analysis unchanged; no model card on the report, setup status in the performance section |
| Key not set in the ML service | its `/v1/*` routes return 503 (never open) |
| Wrong key | service answers 401; backend reports `unavailable`, no prediction |
| Service stopped or slower than the timeout | `unavailable`; the upload still returns 201 with the rule-based findings |
| No trained artifact | `/health` returns 503; the performance section says no model is trained |

## Verification performed (2026-10-17)
Run against a throwaway local MongoDB (not the real database) with the Gemini provider disabled:
25 API checks (auth, report ownership returning 404 to other users, extracted values mapped to the same score as a hand-entered request,
unsupported / incomplete / out-of-scope reports return no score, history including older reports, the served model card equal to `model_card.json`)
and a headless-Chrome run of the real UI (login, upload, analysis page, refresh, history, older reports, dark theme, 390 px mobile).

The model has **not** been clinically validated. It has had no external validation; its test accuracy is below the majority-class baseline and Random Forest overfits its training data. It must not be described otherwise.

## Metric definitions
Positive class = ILPD "liver patient" (the majority class, about 71% of rows). Computed on the test split at threshold 0.5 from the confusion matrix:
accuracy = (TP+TN)/all; precision = TP/(TP+FP); recall (= sensitivity) = TP/(TP+FN); specificity = TN/(TN+FP), i.e. how often a non-liver patient is correctly labelled;
F1 = harmonic mean of precision and recall; ROC-AUC = chance that a random liver patient scores above a random non-liver patient (threshold-free).
Because the positive class is the majority, precision and recall look better than specificity; read them together with the baseline accuracy above.
The 95% intervals are percentile bootstrap intervals over the 114 test rows (1000 resamples, seed 42).

## Status of the "AI Model Performance" section (2026-10-17)
By product decision the section is **not shown** on the report page. Everything behind it is kept for future use: `frontend/src/components/ModelPerformance.jsx`,
`frontend/src/utils/modelPerformance.js` (and its tests), the authenticated `GET /api/reports/ml/model-performance` endpoint, the model card and the ML service.
To show it again, import `ModelPerformance` in `ReportAnalysisView.jsx` and render `<ModelPerformance/>` at the end of the `analysis-grid` section.
The per-report "Experimental model estimate" card is unchanged. The statements above about the section (rows 46, 77, 81) describe the component when it is mounted.

### Update: minimal "ML Model Performance" section and primary suspected condition
- The section now shows ONE graph: the selected model's test-set ROC-AUC (the project's selection metric, headline), accuracy, sensitivity and specificity, plus "Models used: Random Forest, XGBoost".
  Accuracy is not the headline because it is below the majority-class baseline (the section says so, from the model card). Per-model cards, confusion matrices and extra charts were removed from this section only;
  the API, model card and `MlCharts.jsx` / `ModelPerformance.jsx` are unchanged and simply not mounted.
- The Medical Summary now starts with the "Primary Suspected Condition" (`backend/services/primaryCondition.js`). It is chosen from the rule-based findings for THIS report
  (urgency, then evidence strength, then severity of the supporting values) and never from the ML models. When no rule names a condition it says
  "No primary condition could be determined from the available report data" and explains what is missing. Reports saved earlier get it computed when opened (nothing is rewritten).

### Update (same day): compact "ML Model Performance" section
A redesigned, compact section (`frontend/src/components/MlMetrics.jsx`) is now shown at the bottom of the report page: one card per model (Random Forest, XGBoost) with the six test-set metrics
(accuracy, precision, recall, specificity, F1, ROC-AUC) read from the model card via `GET /api/reports/ml/model-performance`, thin bars drawn from the real values, and the research-evaluation note.
It has no charts, no confusion matrix and no patient score. If the ML service is unavailable it shows "Model performance information is currently unavailable." and the rest of the report is unaffected.
The older, larger `ModelPerformance.jsx` is still kept but not mounted. Frontend tests compare the displayed values with the model card on disk, so retraining the model requires updating the quoted-figures test.

## Starting the ML service day to day
The report page shows the "ML Model Performance" metrics only while the ML service is running and `backend/.env` has `ML_SERVICE_URL` and `ML_SERVICE_API_KEY`
(otherwise it says the metrics are unavailable and gives the reason: not configured / could not be reached / no trained model).
Start the service in its own terminal with the same key as the backend, read from `backend/.env`:

```powershell
cd ml-service
.\scripts\start-service.ps1
```
### Start automatically at Windows logon
```powershell
cd ml-service
.\scripts\install-startup-task.ps1        # registers task "HealthNova-ML-Service" for your user (no admin needed)
Start-ScheduledTask HealthNova-ML-Service # start it now without rebooting
.\scripts\install-startup-task.ps1 -Remove  # uninstall
```
The task runs hidden, ignores a second start while one copy is running, and `start-service.ps1` also refuses to start if port 8001 is taken.
Logs (no keys are ever written): `D:\hn-ml\logs\ml-service.log` (start/stop/errors) and `ml-service.service.log` (uvicorn output).
If you move the repo, run the install script again. The key is read from `backend/.env` at each start, so key changes need no reinstall (stop the service so the task restarts it with the new key).

Then reload the report page. The backend does not watch `.env`, so restart it (or save any backend `.js` file under nodemon) after changing ML settings.

## Configuration (exact steps)
1. Generate one long random secret (do not reuse any other secret):
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
2. **ML service** (Windows cmd; PowerShell: `$env:ML_SERVICE_API_KEY="..."`; Linux: `export`): set `ML_SERVICE_API_KEY` to the secret in the environment that starts it, then
   `uvicorn hn_ml.service:app --host 127.0.0.1 --port 8001` (from `ml-service/`). See `ml-service/.env.example`.
3. **Backend** `backend/.env` (git-ignored; only `.env.example` is committed):
   ```
   ML_SERVICE_URL=http://127.0.0.1:8001
   ML_SERVICE_API_KEY=<same secret>
   ML_SERVICE_TIMEOUT_MS=4000
   ```
4. Restart the backend. `GET http://127.0.0.1:8001/health` should return the model version.

Failure behaviour (all verified, see "Verification"):
| Situation | Result |
|---|---|
| `ML_SERVICE_URL` or key empty in backend | model disabled (one warning if only one is set); analysis unchanged; the report page shows no model estimate and the performance section shows a setup status |
| Key missing in the ML service | its `/v1/*` routes return 503 (never open) |
| Wrong key | 401 from service -> backend reports `unavailable`, no prediction |
| Service stopped / slow (> timeout) | `unavailable`; upload still returns 201 with rule-based findings |
| No trained artifact | `/health` 503, performance section says "not trained" |

## Verification performed (2026-10-17)
Against a throwaway local MongoDB (not the production database) with the Gemini provider disabled: 25 API checks (auth, ownership 404s,
feature mapping equals a hand-entered request, unsupported/incomplete/out-of-scope reports return no score, history incl. legacy reports,
served model card equals `model_card.json`) and a headless-Chrome run of the real UI (login, upload, analysis, refresh, history, old reports, dark theme,
390 px mobile). The model has **not** been clinically validated and must not be described as such.
