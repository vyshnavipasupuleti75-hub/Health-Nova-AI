# Health-Nova-AI Disease Coverage Summary

Audit date: 2026-12-30. This summary distinguishes website report behavior, research API tasks, and datasets merely mentioned in plans. The detailed evidence and one-row-per-item inventory are in [the full disease inventory](HEALTH_NOVA_COMPLETE_DISEASE_INVENTORY.md) and [CSV](HEALTH_NOVA_COMPLETE_DISEASE_INVENTORY.csv).

## Counts

| Measure | Count |
|---|---:|
| Distinct fixed disease/condition names or concepts displayed anywhere on current website | **43** (41 report/model concepts plus profile-only asthma and allergy examples) |
| Report/model condition concepts with implemented behavior | **41** |
| Distinct implemented backend condition/task concepts | **44** (website 41 plus Heart, WDBC and skin research APIs) |
| Task families with actual training evidence | **5** |
| Checkpoint-only task families | **0** |
| Inference/API-only task families lacking training evidence | **0** |
| Rule-based report finding concepts | **40** |
| Research-only candidates with no trained/implemented model | **8** |
| Mentioned but not implemented conditions/tasks | **8** (six research candidates plus asthma/allergies profile examples) |
| Named dataset releases discovered | **25** (24 task/source families when LUNGx is grouped under lung nodule research) |
| Dataset families used for training | **5** |
| Documented completed training/experiment groups | **At least 6; exact command/run total is not verifiable** |
| Trained tasks with documented accuracy | **5** |
| Clinically validated models | **0** |

These counts use unique fixed concepts/task families, not every free-form chatbot topic, lab analyte, endpoint, artifact version, or documentation mention. Diabetes-range report rules and the NHANES historical self-report experiment are distinct tasks. Research endpoints for Heart, WDBC and skin have training evidence but no current frontend page.

## Trained tasks and available metrics

| Task | Dataset / model | Sample/split | Verified accuracy and key metrics |
|---|---|---|---|
| ILPD coarse liver-patient status | UCI ILPD / Random Forest | 570 cleaned records; 342/114/114 | Internal test accuracy **65.79%**, precision **78.38%**, recall **71.60%**, F1 **74.84%**, ROC-AUC **0.7333**; TN 17, FP 16, FN 23, TP 58. |
| Cleveland heart disease research | UCI Cleveland / RF primary | 303; 181/61/61 | Internal test RF accuracy **83.6%**, precision **80.0%**, recall **85.7%**, F1 **82.8%**, ROC-AUC **0.935**; LR scored 91.8% accuracy on the same 61-record test split. |
| WDBC benign/malignant research | UCI WDBC / RF primary | 569; 341/114/114 | Internal test RF accuracy **98.2%**, precision **97.6%**, recall **97.6%**, F1 **97.6%**, ROC-AUC **0.997**. |
| NHANES historical diabetes self-report | NHANES 2017–18 / weighted RF and LR, aggregate only | 2,331 eligible; heldout 583 | Weighted RF accuracy **95.9%**, sensitivity **84.7%**, specificity **97.5%**, precision **81.9%**, F1 **83.3%**, ROC-AUC **0.981**, PR-AUC **0.855**. This is prediction of prior self-reported diagnosis, not current disease. |
| HAM10000 seven-class skin lesions | HAM10000 / MobileNetV2 | Original dev train 7,010 / validation 1,502; separate safe derived split 7,100/1,412 | Original validation accuracy **76.23%**, macro F1 **54.94%**. Derived-split baseline accuracy **77.83%**, macro F1 **55.90%**. Continuation epoch 1 accuracy **79.89%**, macro F1 **55.48%** and was stopped for degradation. No sealed-subset figures are included. |

Metrics come from task-specific internal validation/test records and are not comparable across datasets, targets or weighting. There is no independent external clinical validation. HAM patient independence is not established because patient IDs are unavailable. No clinical diagnosis claim is supported.

## Website interpretation versus models

The current report feature uses programmed thresholds and patterns for 40 findings, including glucose ranges, blood pressure, lipid markers, kidney and liver findings, thyroid patterns, blood counts, infection screens, vital signs, urinalysis and BMI categories. They are cautious findings, not confirmed conditions. The report’s optional ML card describes only a coarse ILPD pattern. Chatbot content is general education, not prediction. Heart, WDBC and skin research routes are authenticated backend endpoints without a current UI. NHANES has no user prediction endpoint.

**Readiness: NO-GO for clinical diagnosis or clinical use.** No model has clinical validation evidence. See the full report for source paths, line references, datasets, resources, limitations and exact categories.
