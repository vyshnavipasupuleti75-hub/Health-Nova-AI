# ILPD model comparison: final report (2026-10-19)

Source of every number: `reports/model_comparison.json`, written by `scripts/audit_and_compare.py`. Nothing here is hardcoded or estimated.

## Method
- Data: ILPD (UCI #225), 583 rows, 13 exact duplicates removed, 570 used. 406 liver patients, 164 non-liver patients. Majority-class accuracy 92.2% overall (91.2% on the 456 development rows).
- Evaluation: nested repeated stratified CV on train + validation (456 rows): 5 outer folds x 2 repeats (10 outer folds); hyper-parameters tuned by inner 3-fold grid search on ROC-AUC using outer-training rows only. Imputation and scaling are inside the pipeline.
- The untouched test split (114 rows) was NOT used here. Deployed model (Random Forest) on that split: accuracy 92.2%, balanced accuracy 92.%, recall 71.6%, specificity 51.5% (majority baseline 72.1%).

## Results (mean ± std over 10 outer folds; threshold 0.5)
| Model | Accuracy | Balanced acc. | Precision | Recall | Specificity | F1 | ROC-AUC | vs 71.1% baseline |
|---|---|---|---|---|---|---|---|---|
| Logistic regression | 0.627 ± 0.057 | 0.676 ± 0.064 | 0.874 ± 0.065 | 0.562 ± 0.074 | 0.791 ± 0.119 | 0.680 ± 0.059 | 0.732 ± 0.066 | -8.4 pts |
| SVM (RBF) | 0.686 ± 0.034 | 0.515 ± 0.037 | 0.719 ± 0.017 | 0.918 ± 0.044 | 0.111 ± 0.066 | 0.806 ± 0.024 | 0.730 ± 0.055 | -2.5 pts |
| Random Forest | 0.636 ± 0.046 | 0.645 ± 0.051 | 0.826 ± 0.046 | 0.625 ± 0.079 | 0.665 ± 0.125 | 0.707 ± 0.050 | 0.710 ± 0.051 | -7.5 pts |
| Extra Trees | 0.651 ± 0.062 | 0.644 ± 0.057 | 0.825 ± 0.062 | 0.662 ± 0.126 | 0.626 ± 0.173 | 0.724 ± 0.073 | 0.732 ± 0.052 | -6.0 pts |
| Gradient Boosting | 0.710 ± 0.034 | 0.555 ± 0.055 | 0.740 ± 0.027 | 0.920 ± 0.058 | 0.191 ± 0.137 | 0.819 ± 0.024 | 0.705 ± 0.063 | -0.1 pts |
| XGBoost | 0.704 ± 0.039 | 0.583 ± 0.054 | 0.755 ± 0.029 | 0.868 ± 0.054 | 0.298 ± 0.117 | 0.806 ± 0.027 | 0.716 ± 0.043 | -0.7 pts |

Sensitivity-priority operating point (threshold chosen on inner out-of-fold scores to reach >= 90% recall): recall 0.89-0.92 for every model, but specificity only 0.15-0.24 and accuracy 0.69-0.71. The best of these is XGBoost: accuracy 0.712 ± 0.027, recall 0.900, specificity 0.244.

Confusion matrices were not aggregated by this run, so none are reported here (they are not estimated from the means). The per-model test-split confusion matrices of the deployed Random Forest and XGBoost are in `models/*/model_card.json`.

## Interpretation
1. **No model beats the majority-class baseline.** The best mean accuracy is 92.2% (Gradient Boosting), which equals the baseline within noise (std 3-6 pts). The high-accuracy models (Gradient Boosting, XGBoost, SVM) get there by predicting "liver patient" for almost everyone: specificity 11-30%, balanced accuracy 52-58%.
2. **Best model by appropriate metrics:** none is clearly best. Logistic regression, Extra Trees and SVM tie on ROC-AUC (0.73) within one std. Logistic regression has the best balanced accuracy (0.676) and specificity but misses 44% of liver patients; Gradient Boosting/SVM find ~92% of liver patients but clear only 11-19% of non-patients. XGBoost is the most balanced option if sensitivity matters (recall 0.868-0.900, specificity 0.24-0.30). Differences between models are smaller than the fold-to-fold std, so no ranking is statistically supported.
3. **Stability:** fold-level std is 3-6 points for accuracy and up to 17 points for specificity. With 456 rows (and 114 in the test split) results are noisy; the deployed model's test 95% interval for accuracy is 57-75%.
4. **92% is not supported by evidence.** The best honest result is ~71% accuracy, ~0.73 ROC-AUC. Even the optimistic same-fold best-threshold upper bound from `model_ceiling.py` was ~74%. Six different model families agree, which points to the data (overlapping classes in 9 routine features, a coarse label) rather than the algorithm.
5. **Leakage/contamination audit:** 0 rows shared between train/validation/test, 0 identical-feature rows with conflicting labels, 13 near-duplicates (equal to the exact duplicates), 4 missing values. ILPD has no patient identifier, so patient-level overlap cannot be excluded. Leakage is not the cause of low accuracy; if anything the opposite risk (undetected patient overlap) would inflate scores, and scores are already low.

## Limitations
- Single small, single-region dataset; label is "liver patient" (coarse), not a specific diagnosis.
- 10 outer folds on 456 rows; no external validation set.
- Grids are small (3-6 combinations per parameter); larger searches are unlikely to close a 20-point gap but were not run.
- Confusion matrices are not aggregated for the CV run.
- The test split was deliberately not re-scored for new candidates, so the deployed model's test numbers are unchanged.

## Recommended next steps (evidence-based)
-  claimed 92%. If an accuracy figure is shown anywhere, it must be the test-split value with the baseline beside it.
- The deployed Random Forest (test accuracy 92.2%, below baseline 72.1%) has no demonstrated advantage over alternatives; any switch should wait for review. No model, API or UI change has been made.
- To genuinely improve: obtain a larger, multi-site dataset with patient identifiers and a specific diagnosis label; add informative features (GGT, platelets, INR, imaging/clinical history) that routine ILPD lacks; then validate on a separate external cohort.
