# C-NMC 2019 B-ALL Subset Selection Report

**Investigation type:** official-source metadata review only
**Image/data transfers:** none
**Local manifest generated or modified:** no
**Decision:** **NO-GO for subset download**

## Decision

The official TCIA collection page and its linked C-NMC README establish the challenge phases, aggregate image counts, training class counts, subject counts, filename convention, and that final-test labels are withheld. They do **not** expose a complete per-image training list or an exact preliminary image-to-label mapping in the publicly readable metadata reviewed. The official Search link resolves to an interactive PathDB/EagleScope collection view, but the inspected public view did not provide a file-level challenge allow-list or a manifest whose contents could be checked against the challenge phases.

Therefore, the exact approved subset cannot currently be verified from official metadata alone. A manifest selecting only training and preliminary images, excluding final-test images and the 21 unexplained catalog records, has not been established. **Do not download.**

## Officially documented phase counts

| Phase | Subjects | ALL / cancer cells | Normal / HEM cells | Total images | Per-image label/list status from reviewed official metadata |
|---|---:|---:|---:|---:|---|
| Training | 73 (47 ALL, 26 normal) | 7,272 | 3,389 | 10,661 | Labels are encoded by `all` and `hem` filename suffixes. The README describes three subject-disjoint folds and filename structure, but does not enumerate every filename. |
| Preliminary test | 28 (13 ALL, 15 normal) | 1,219 | 648 | 1,867 | Aggregate labels are documented. No exact per-image identifier-to-label file was available in the reviewed official pages or linked README. |
| Final test | Current page: 17 subjects; archived page: 15 | Not published for current page | Not published for current page | 2,586 | Labels are explicitly withheld. Exclude from local labeled training, validation, and evaluation. |
| Training + preliminary target | 101 subjects | 8,491 | 4,037 | **12,528** | Aggregate target only; not a per-image verified selection. |

Arithmetic checks:

- Training: 7,272 + 3,389 = 10,661.
- Preliminary: 1,219 + 648 = 1,867.
- Proposed training + preliminary target: 10,661 + 1,867 = **12,528** images.
- All challenge phases: 10,661 + 1,867 + 2,586 = **15,114** images.
- TCIA current catalog: **15,135** image records.
- Current catalog minus challenge phase total: 15,135 − 15,114 = **21 records unexplained**.
- Current catalog minus the requested training + preliminary aggregate: 15,135 − 12,528 = **2,607 records**. The documented final phase accounts for 2,586 of these; the remaining **21** are not assigned by the reviewed official metadata.

The archived TCIA collection page lists 15,114 images, matching the phase sum. The current TCIA page lists 15,135. This documents two official count values but does not identify the 21 records or prove they are duplicates, extra files, metadata-only entries, or part of any phase. The current and archived pages also disagree on the final-phase subject count. No cause is inferred.

## Image identifiers and labels

The official TCIA page and linked [C-NMC README PDF](https://www.cancerimagingarchive.net/wp-content/uploads/CNMC_readme.pdf) describe:

- Training directory organization into three folds, each separated into `all` and `hem` classes.
- Training filename patterns `UID_P_N_C_all` for ALL and `UID_HS_N_C_hem` for normal cells. The subject component is part of the original filename and is the required grouping key.
- Subject-level separation between the documented training folds.
- Aggregate preliminary labels (1,219 ALL and 648 HEM) and the preliminary phase's 28 subjects.
- Final-phase count and the explicit fact that its ground-truth labels are not provided.

The reviewed official README provides examples of directory structure and naming rules, not a full filename enumeration. It does not include the complete preliminary image mapping. The current TCIA Data Access row says formats include PDF, BMP, and CSV, but it does not identify a particular CSV as the challenge's preliminary label map, publish its rows, or state that it is available as independently selectable metadata. Since no dataset package was retrieved, no label file was inspected. No filenames or labels were inferred.

The [ISBI 2019 challenge page](https://biomedicalimaging.org/2019/challenges/) states that the task's labeled cells are provided at the subject level, but it does not publish the image-level lists. The linked CodaLab competition page is not readable through the reviewed public page; no starting-kit files or challenge CSV were obtained. This report does not use third-party mirrors or code-release repositories as evidence for the official lists.

## TCIA catalog and manifest capability

The [current TCIA C-NMC page](https://www.cancerimagingarchive.net/collection/c-nmc-2019/) lists 118 subjects, 15,135 image records, the 10.44 GB collection size, BMP/CSV/PDF formats, a Faspex/Aspera download link, and an interactive Search link. The Search link opens a PathDB/EagleScope collection-filter view. The publicly readable view reviewed here did not expose image-level rows, challenge-phase labels, or an export that could be checked against the 12,528-image target.

The [archived TCIA page](https://wiki.cancerimagingarchive.net/pages/viewpage.action?navigatingVersions=true&pageId=52758429) says its Download button creates a `.tcia` manifest for the NBIA Data Retriever and that Search can browse or download a subset. The general [TCIA manifest help](https://wiki.cancerimagingarchive.net/pages/viewpage.action?pageId=41517595) describes creating manifests by searching, adding selected items to a cart, and downloading through the portal. This confirms that TCIA has manifest mechanisms in general. It does **not** establish that a C-NMC manifest can select challenge training and preliminary files by their phase and label while excluding final-phase and unexplained records.

No C-NMC manifest was present locally or generated during this investigation. The archived page's `.tcia` route is not evidence that such a manifest has the required challenge-level scope. The current page's Faspex route appears to distribute the collection package; its linked package was not opened or transferred. The catalog row does not expose image identifiers that would allow independent selection reconciliation.

## License and attribution

TCIA lists **CC BY 3.0** for C-NMC 2019 and requires attribution. The dataset citation is Mourya et al. (2019), *ALL Challenge dataset of ISBI 2019 (C-NMC 2019), Version 1*, DOI [10.7937/tcia.2019.dc64i46r](https://doi.org/10.7937/tcia.2019.dc64i46r). Follow the [TCIA Data Usage Policy and Restrictions](https://wiki.cancerimagingarchive.net/display/Public/Data%2BUsage%2BPolicies%2Band%2BRestrictions). Licensing does not resolve the image-list or manifest-scope blocker.

## Unresolved blockers

1. No official, publicly readable per-image training filename list was found in the reviewed page/README metadata; only fold layout, filename patterns, and totals are published there.
2. No official preliminary image-to-label mapping file or complete rows were available in the reviewed sources. The aggregate class counts do not identify which numbered preliminary image has which label or subject.
3. No official C-NMC manifest was available locally for inspection, and no official manifest with a verifiable 12,528-image training-plus-preliminary scope was identified.
4. The 21-record difference between the current 15,135 catalog and 15,114 challenge phase sum remains unexplained at record level.
5. The official current and archived pages disagree on final-phase subject count (17 versus 15), although both show 2,586 final images. Final labels remain withheld and are excluded regardless.

## Safe next step

Do not download on the basis of aggregate counts or a whole-collection manifest. A later metadata-only step must obtain from an official TCIA/challenge source a complete training and preliminary filename list, the full preliminary label mapping, subject IDs, and a manifest/export that can be reconciled row-for-row to exactly 10,661 training plus 1,867 preliminary images. It must also account for every catalog record beyond the allowed set, including the unexplained 21, while leaving the 2,586 final images and their withheld labels excluded. If TCIA does not publish this selection metadata, ask TCIA/challenge organizers for an authoritative export or written clarification before acquisition.

## Sources

- [Current TCIA C-NMC 2019 collection page](https://www.cancerimagingarchive.net/collection/c-nmc-2019/) — counts, class/subject totals, data formats, catalog count, size, access points, license, and DOI.
- [Official C-NMC README PDF linked by TCIA](https://www.cancerimagingarchive.net/wp-content/uploads/CNMC_readme.pdf) — phase totals, training layout, subject grouping, filename labels, and final-label withholding.
- [Archived TCIA C-NMC collection page](https://wiki.cancerimagingarchive.net/pages/viewpage.action?navigatingVersions=true&pageId=52758429) — historical 15,114 inventory and historical `.tcia` / Search description.
- [ISBI 2019 official challenge listing](https://biomedicalimaging.org/2019/challenges/) — challenge task and subject-level label description.
- [TCIA official manifest help](https://wiki.cancerimagingarchive.net/pages/viewpage.action?pageId=41517595) — general manifest creation workflow.
- [TCIA Data Usage Policy and Restrictions](https://wiki.cancerimagingarchive.net/display/Public/Data%2BUsage%2BPolicies%2Band%2BRestrictions).
- [C-NMC 2019 dataset DOI](https://doi.org/10.7937/tcia.2019.dc64i46r).
