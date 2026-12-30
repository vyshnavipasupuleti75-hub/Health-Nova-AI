# Skin Cancer Model Improvement Plan

**Scope:** research planning for the existing seven-class HAM10000 model
**Training, inference, dataset downloads, and installations:** not performed
**Original manifests, images, and checkpoints:** unchanged
**Recommendation:** **NO-GO to start another training run until development-split candidate review and a new evaluation protocol are approved**

## Executive recommendation

The existing experiments already tried inverse-frequency weighted cross-entropy, partial fine-tuning, and minority-class flips. Neither partial fine-tuning nor class-aware flips improved validation macro-F1 over the frozen MobileNetV2 baseline. The one-time screened internal test subset has since been evaluated and examined in error analysis; it is no longer an untouched set for training selection, tuning, or confirmatory evaluation.

Before new training, review unresolved train/validation near-duplicate candidates and freeze a versioned development split or evaluation protocol. Then run a small, one-factor-at-a-time set of experiments on training and validation data only. Compare using prespecified macro and class-specific metrics across fixed seeds. Do not access the old 1,419-image subset again for model decisions. A future patient-independent assessment needs a new patient-keyed cohort; no reviewed source was verified to match all seven HAM classes, dermoscopic modality, and independent patient-level provenance.

## Existing data and manifest audit

### Dataset and split

The local source is the ISIC 2018 Task 3 training aggregate / HAM10000. The existing manifests are lesion-grouped and exact-content-grouped, use seed `20261229`, and have unchanged hashes:

| Split | Rows | Manifest SHA-256 | AKIEC | BCC | BKL | DF | MEL | NV | VASC |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| Train | 7,010 | `a28d303d0419423b02e7fe56014f29b2b87295778c400ddd248cf1d869a7befd` | 229 | 360 | 769 | 80 | 779 | 4,694 | 99 |
| Validation | 1,502 | `f9a6a7d987119c9872e058635f4bae01503d547dd94ebbdc6403c2aa938ade08` | 49 | 77 | 165 | 17 | 167 | 1,006 | 21 |

The training and validation integrity audit records zero cross-split image-ID, lesion-ID, group-ID, and exact-file-SHA overlaps, and zero manifest-to-image SHA mismatches. The split groups used lesion ID and exact SHA; no patient ID exists in the inspected HAM metadata. Thus lesion-group separation is supported by the manifest audit, but patient-level separation is not.

### Class imbalance

NV is 4,694/7,010 (**67.0%**) of training and is 58.7 times as common as DF in training (4,694 vs. 80). On the complete 10,015-image source, NV:DF is 6,705:115, or about 58.3:1. Validation has just 17 DF images and 21 VASC images. Per-class validation changes can therefore move substantially when only a few examples change prediction.

## Train/validation candidate and leakage review

The saved unresolved dHash candidate edge file contains **1,548 unreviewed train/validation edges**, connecting **569 unique train IDs and 76 unique validation IDs**. These are screening candidates, not confirmed duplicates. Among those edges:

- 0 have matching image SHA-256 values.
- 0 have matching lesion IDs.
- 580 pair edges have the same class; 968 have different classes.
- 153 have dHash distance ≤2.
- 56 have recorded pHash distance ≤12; the pHash distances range from 10 to 44.
- The direct candidate endpoints include 11 DF train images and 1 DF validation image; endpoint counts overlap across edges and are not duplicate counts.

The separate existing pHash review screened 80 candidates and recorded one visually strong train/validation pair: `ISIC_0027027` / `ISIC_0029036` (both BKL). It is not byte-identical and has different lesion IDs; common lesion/patient provenance remains unresolved. This 80-pair set is distinct from the 1,548 unresolved dHash train/validation edges; the counts must not be added or treated as confirmations.

The candidate edges create a meaningful validation-integrity risk because validation macro-F1 was used for epoch selection and experiment comparison. The evidence does **not** prove leakage or shared patients. Hash distance and visual resemblance cannot establish patient identity, while distinct lesion IDs do not establish different patients.

**Required before new training:** review development-split pairs at original resolution, prioritizing the separate pHash-nearest pair and the 56 dHash candidates whose pHash distance is ≤12, then complete pair review or use a predeclared conservative grouping/exclusion rule. Preserve original manifests. Produce a versioned derived development manifest only after review, with counts, labels, hashes, and assertions that adjudicated duplicate groups do not cross splits. Do not blindly merge the entire 744-image connected component from transitive hash links; connected components are not confirmed duplicate groups.

## Existing training pipeline audit

### Baseline

- MobileNetV2 initialized from torchvision ImageNet1K V2 weights; the final seven-class linear layer was trained while the feature backbone remained frozen.
- Input: RGB, direct resize to 224 × 224, tensor conversion, ImageNet mean/std normalization.
- Optimizer: Adam at learning rate 0.001; batch size 8; CPU with 8 threads and 0 workers.
- Loss: cross-entropy with inverse-frequency weights computed from `train.csv` only. Saved class weights in order AKIEC, BCC, BKL, DF, MEL, NV, VASC: **4.3731, 2.7817, 1.3022, 12.5179, 1.2855, 0.2133, 10.1154**.
- Sampling: ordinary shuffled training batches; there is no balanced or weighted sampler.
- Augmentation: none in Experiment 1. Seed `20261229`, deterministic algorithms with `warn_only=True`, maximum 10 epochs, early-stopping patience 3. Epoch 8 was selected by validation macro-F1.

Experiment 2 unfroze `features[14:]` and the classifier, used AdamW with separate learning rates (1e-5 backbone, 1e-4 classifier) and weight decay 1e-4, and retained the weighted loss without augmentation. Best validation macro-F1 was 0.5461, below Experiment 1's 0.5494.

Experiment 3 returned to a frozen backbone and applied independent horizontal/vertical flips with probability 0.5 only to AKIEC, DF, and VASC training images. It did not oversample. Validation macro-F1 was 0.5365; the target-class mean F1 for AKIEC/DF/VASC was 0.4388, below Experiment 1's 0.4807. This is evidence against repeating that exact class-aware-flip setup as the default, not evidence that all augmentation is ineffective.

### Verified evidence and hypotheses for weak DF performance

**Verified evidence:**

- There are 80 DF training rows and 17 validation rows; DF has only 115 images in the complete HAM source.
- The model was trained with a high inverse-frequency DF weight (12.5179), but the backbone remained frozen in the best run.
- DF validation F1 was 0.3125 and the screened internal subset result was 0.1600 (2/16 correct, 14 false negatives). That screened subset is already consumed and must not be used for future tuning.
- In the screened subset, the 14 DF misses were assigned to BKL (7), NV (6), or AKIEC (1). This is an observed confusion count, not evidence that those classes or labels are clinically wrong.
- Partial fine-tuning and the tested class-aware flips did not improve the development validation macro-F1. Experiment 3's DF validation F1 was 0.2353, versus 0.3125 for the baseline.

**Plausible but unproven explanations:**

- Seventeen validation DF examples provide little coverage of lesion diversity; the model may see too few distinct DF appearances during training.
- Large class weights change gradient contribution but do not add independent examples and can increase variance or false positives.
- A frozen feature extractor may not represent DF-specific structure well; partial fine-tuning did not improve aggregate validation macro-F1 in the one completed run, so this remains a hypothesis rather than a demonstrated fix.
- Source-label certainty, imaging conditions, and visual overlap among classes may contribute. No label should be changed on the basis of model output, and the small visual error sample cannot resolve these causes.

## Proposed experiment sequence

Run only after development-split review and protocol approval. Keep the 1,419-image evaluated subset and the rest of the old test partition out of training, validation, tuning, and model selection. The completed test analysis has made the screened subset unsuitable as a future untouched test set.

| Priority | Experiment | Controlled comparison and rationale |
|---:|---|---|
| 0 | Reproducibility baseline | Reproduce the frozen MobileNetV2 setup on the approved versioned development split. Check manifest/config hashes and per-class metrics before comparing changes. |
| 1 | Loss weighting | Compare the current inverse-frequency weighted loss against one prespecified softer scheme (for example square-root inverse frequency or effective-number weights) and an unweighted baseline. Derive all values from training labels only. Do not combine this first with a new sampler. |
| 2 | Balanced sampling | Compare a lesion/group-aware balanced sampler with ordinary shuffle using unweighted cross-entropy. Do not combine it with strong class weights in the first comparison; that can overcorrect rare classes. Track how often each distinct lesion is reused. |
| 3 | Augmentation | Keep validation deterministic. Test modest, class-independent geometry first; if domain review supports it, test mild brightness/contrast changes as a separate arm. Preserve lesion boundaries and color cues; avoid aggressive crops, rotations that remove context, strong color shifts, or synthetic images. The previously tested minority-only flips did not help macro-F1. |
| 4 | Learning rate and regularization | Use a short, prespecified grid for classifier learning rate/weight decay with the frozen backbone. Test partial fine-tuning only as a separate controlled arm because the previous AdamW run did not beat the baseline macro-F1. Keep scheduler and stopping rules fixed within a comparison. |
| 5 | Architecture | After data/split and loss experiments, compare one compact alternative available in the existing torchvision environment (for example ResNet-18 or EfficientNet-B0) against MobileNetV2 under identical splits, preprocessing, seeds, and selection metrics. Do not fetch weights or install dependencies as part of this plan. |

Do not launch a large factorial grid on the CPU. The existing baseline took about 2,694.5 seconds of summed epoch time for 10 epochs, with about 4.5–6.0 GiB available RAM. Screen one factor at a time, then repeat only promising configurations across seeds. This is a resource planning estimate, not a guarantee of future runtime.

## Reproducible development protocol

1. **Freeze data first.** Hash the new derived train/validation manifests and their source images. Keep all groups created by adjudicated duplicate decisions on one side. Assert no image IDs, exact hashes, lesion IDs, or confirmed near-duplicate groups cross the split. Record that patient independence is unavailable for HAM.
2. **Keep validation development-only.** Use the fixed approved validation partition or a prespecified lesion-grouped cross-validation plan within the development data. Do not use the prior test subset or its metrics for any selection.
3. **Prespecify primary and secondary metrics.** Primary: validation macro-F1. Secondary: macro recall, per-class precision/recall/F1 and support, confusion matrix, balanced accuracy, weighted metrics, and one-vs-rest ROC-AUC when each class has both positive and negative examples. Report DF and MEL recall explicitly; do not select by accuracy alone.
4. **Repeat seeds.** Use at least three fixed training seeds for shortlisted configurations (for example 20261229, 20261230, 20261231), with the same split and preprocessing. Compare the mean and spread across runs. Seed variability is not a substitute for independent-patient uncertainty.
5. **Use lesion-group uncertainty only.** If confidence intervals are reported, bootstrap validation lesion/group IDs, not individual images as if independent. Do not call these patient-level intervals.
6. **Fix the comparison rule in advance.** Proposed rule: advance a candidate only if mean validation macro-F1 improves by at least 0.01 absolute over the reproduced baseline, improvement has the same direction in at least two of three seeds, and no class recall falls by more than 0.05 absolute without a documented tradeoff. Report all metrics even when the rule is not met. These are proposed research-selection thresholds, not clinical thresholds.
7. **Save full provenance.** Record code revision/hash, data and manifest hashes, package versions, CPU/device, seeds, preprocessing, train-only class weights/sampler, augmentation, optimizer, learning rates, stopping epoch, checkpoint hash, and all per-class predictions/metrics for train/validation only. Save each run under a new directory; never overwrite prior checkpoints.

After this test analysis, no HAM test result should be described as untouched confirmation. Any additional development work must be clearly marked as development using train/validation only, with the old test report retained as historical context. A future confirmatory result needs a new external test cohort.

## External patient-level evaluation options

No inspected candidate is verified to satisfy **all** requirements at once: external to HAM/its source lineage, dermoscopic modality, exact seven-class mapping, and reliable patient IDs.

- **PAD-UFES-20 is a possible external patient-grouped cohort for a different, explicitly remapped clinical-photo task.** Its official Mendeley page reports 2,298 smartphone clinical images from 1,373 patients, six classes (ACK, BCC, MEL, NEV, SCC, SEK), and patient/lesion references; it is CC BY 4.0. The primary paper describes the patient ID and diagnosis definitions and notes that the cohort comes from Espírito Santo, Brazil. It is not dermoscopy and does not cover the exact HAM seven classes (no DF or VASC; AKIEC/BKL mapping is not exact). It must not be used to claim seven-class dermoscopic external validation. [Official Mendeley record](https://data.mendeley.com/datasets/zr7vgbcyr2/1), [dataset paper](https://doi.org/10.1016/j.dib.2020.106221).
- **ISIC 2020 is a patient-keyed dermoscopy candidate only for a narrower melanoma-vs-benign task.** The official challenge lists 33,126 training images, patient/lesion metadata, a duplicate list, and a CC BY-NC license. Its label task is binary rather than the current seven classes, and its source institutions overlap the broader ISIC ecosystem. Audit image, lesion, patient/source lineage, and duplicate overlap against HAM before calling any cohort independent; patient IDs within ISIC 2020 alone do not establish independence from HAM. [Official ISIC challenge data page](https://challenge.isic-archive.com/data/), [patient-centric dataset paper](https://doi.org/10.1038/s41597-021-00815-z).
- **Preferred exact-task route:** identify or curate a separately sourced dermoscopy cohort with patient IDs, adequate per-class support for all seven mapped classes, documented label provenance, and no image/lesion/patient overlap with HAM development data. Freeze inclusion, class mapping, split rules, and metrics before predictions. If no such cohort is available, narrow the external task and state the mapping limitations instead of presenting a mismatched dataset as seven-class validation.

No dataset was accessed or downloaded for this plan. Licensing, source overlap, exact label compatibility, and usable patient IDs must be rechecked before any future acquisition or evaluation.

## Risks and limits

- Unresolved train/validation near-duplicate candidates may bias checkpoint selection; the 1,548 edges are not confirmed duplicates.
- HAM patient IDs are unavailable. Even a carefully grouped lesion split cannot support patient-independent claims.
- The old screened test subset is consumed for selection purposes after its results and error examples were examined; it must not be reused as a clean test.
- Class-weighted loss, sampling, and augmentation may trade recall for precision or overfit the small DF/VASC/AKIEC supports. Validation-only improvements can be noisy.
- HAM label certainty varies by source/diagnosis route; model predictions do not establish mislabeled cases.
- CPU-only runs are slow; too many experiments increase validation overfitting and consume substantial time.
- Public external datasets can differ in image modality, population, label criteria, and source lineage. A dataset with a patient key is not automatically an independent or compatible test cohort.

## GO/NO-GO

**NO-GO for training now.** First resolve or conservatively handle the train/validation candidate edges and approve a new development protocol with fixed manifests and metrics. A new experiment may proceed only after those prerequisites and an explicit training approval. Do not use the already evaluated 1,419-image subset for tuning or selection. Keep all work research-only; no clinical validity or patient-independent performance is established.
