# PAD-UFES-20 Storage and Metadata Verification

**Verification date:** 2026-12-30 (Asia/Calcutta)
**Scope:** Read-only storage and publisher metadata preflight
**Decision:** **NO-GO for download** because exact official file names/sizes and the proposed parent directory are not fully verified

## Executive result

- **D: capacity verified:** ready and accessible, total **302,393,585,664 bytes**, currently free **288,053,657,600 bytes**. PowerShell .NET `DriveInfo` and CIM reported identical values at 2026-12-30 17:07:09 +05:30.
- **Destination parent not present:** `D:\HealthNovaDatasets` does not exist, and `D:\HealthNovaDatasets\PAD-UFES-20` does not exist. No directory or test file was created. D: root ACL includes an allow Modify rule for Authenticated Users, but because the proposed parent is absent, its own effective writability could not be directly verified without creating it.
- **Official Mendeley file inventory unavailable:** the public record displayed Download All but its file list did not render in the readable page response. The official current dataset API request returned HTTP 401 without OAuth credentials. No authentication was requested or supplied.
- Consequently, exact downloadable file names, individual sizes, total compressed size, extracted size, and separate-file download behavior remain **unverified**. No sizes are estimated here.
- The publisher's linked data article documents one CSV schema containing `patient_id`, `lesion_id`, `img_id`, and `diagnostic`, and PNG images. It does not expose the exact Mendeley attachment filename or file-size inventory.

**Download approval remains NO-GO** under the requested gate: official file sizes are not verified, and the proposed parent directory does not exist. Capacity is adequate for the provisional reserve recorded in Phase 1, but that cannot substitute for exact official file sizes.

## 1. Read-only Windows storage evidence

### Timestamped capacity query

**Timestamp:** 2026-12-30 17:07:09 +05:30

**Command executed (PowerShell; read-only):**

```powershell
$stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz'
$d = [System.IO.DriveInfo]::new('D:\')
$c = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='D:'" -ErrorAction SilentlyContinue
[pscustomobject]@{
  Timestamp = $stamp
  DriveRootExists = Test-Path -LiteralPath 'D:\'
  DriveReady = $d.IsReady
  TotalBytes = $d.TotalSize
  FreeBytes = $d.AvailableFreeSpace
  CimSize = $c.Size
  CimFreeSpace = $c.FreeSpace
} | ConvertTo-Json -Compress
```

**Sanitized command output:**

```text
{"Timestamp":"2026-12-30 17:07:09 +05:30","DriveRootExists":true,"DriveReady":true,"TotalBytes":302393585664,"FreeBytes":288053657600,"CimSize":302393585664,"CimFreeSpace":288053657600}
```

The values are 302.39 GB total / 288.05 GB free in decimal units (approximately 281.63 GiB total / 268.26 GiB free). The .NET and CIM byte counts agree exactly.

### Destination and parent check

**Timestamp:** 2026-12-30 17:07:27 +05:30

**Commands executed (read-only):**

```powershell
Test-Path -LiteralPath 'D:\HealthNovaDatasets'
Test-Path -LiteralPath 'D:\HealthNovaDatasets\PAD-UFES-20'
Get-Acl -LiteralPath 'D:\'
```

**Output:** both `Test-Path` results were `False`. The D: root ACL included `Authenticated Users Allow Modify, Synchronize` (with container/object inheritance). The directory `D:\HealthNovaDatasets` is absent; therefore there is no existing parent whose direct ACL or effective writability can be queried. No write probe or directory creation was performed. The root ACL is evidence about the current root, not a direct write test of the absent path.

The proposed destination remains `D:\HealthNovaDatasets\PAD-UFES-20`, outside the project checkout. It was not created.

### Other read-only attempts

- `Get-PSDrive -Name D | Format-List Name,Root,Provider,Used,Free` returned D: but blank `Used` and `Free` fields.
- `Get-Volume -DriveLetter D` returned no volume record in the sandbox.
- An earlier `fsutil volume diskfree D:` attempt returned `Error 5: Access is denied`, including on the read-only elevated retry. The timestamped .NET and CIM reads above succeeded and are the current capacity evidence.

## 2. Official Mendeley inventory verification

### Official record and version

Official source checked: [PAD-UFES-20 Mendeley Data Version 1](https://data.mendeley.com/datasets/zr7vgbcyr2/1), DOI `10.17632/zr7vgbcyr2.1`. The page identifies Version 1, displays the dataset description and a Download All control. No later version is identified on that record.

The readable official page response did not expose the contents of its Files section. It did not provide the individual attachment names or sizes in the rendered output. The full dataset was not requested.

### Official API attempt

The Mendeley API documentation describes OAuth2 authorization and endpoints for public dataset snapshots/files, including file metadata fields such as filename and size. The documented current API hostname is `api.data.mendeley.com` (the docs note the older `api.mendeley.com` hostname was retired for API traffic).

**Timestamp:** 2026-12-30 17:08:27 +05:30
**Read-only request:** `GET https://api.data.mendeley.com/datasets/zr7vgbcyr2/snapshot?version=1` with no credentials and no file-content endpoint.
**Result:** `HTTP_STATUS=401`; response body was not printed. No token was requested or used.

The API documents metadata access, but this request did not return the snapshot. The official record page did not expose the alternative file list. Thus the API attempt does **not** establish any exact filenames or sizes.

### File inventory status

| Requested item | Verification result | Evidence / blocker |
|---|---|---|
| Exact downloadable filenames | **Not verified** | Official Files section did not render in the readable record response; API snapshot request returned 401. |
| Individual file sizes | **Not verified** | No file records/sizes returned. No archive was fetched. |
| Total compressed download size | **Not verified** | Cannot sum without official individual sizes or an official archive-size field. |
| Expected extracted size | **Not officially documented/verified** | Publisher article describes variable-resolution PNGs plus a CSV but gives no extracted byte total. No estimate is substituted. |
| File containing patient/lesion/image IDs and labels | **Publisher schema verified, exact attachment name not verified** | The publisher's data article describes one CSV with the 26 attributes, including `patient_id`, `lesion_id`, `img_id`, and `diagnostic`. It does not state the exact Mendeley attachment filename in the accessed text. |
| Image files | **Format verified; exact names/sizes not verified** | Publisher describes PNG clinical images with variable dimensions. |
| Metadata available separately from images | **Not verified** | The record has a Download All control; the file list is unavailable, and no authenticated per-file listing was accessed. Do not assume the CSV has an independent downloadable attachment. |
| Browser account requirement | **Unknown** | The public record displays Sign In/Register and Download All controls. No download was initiated, so whether Download All requires sign-in is unverified. |
| API account/authentication | **Required for the attempted API route** | Official API docs specify OAuth2; unauthenticated current API request returned 401. |
| Separate terms acceptance | **Not verified** | The record states CC BY 4.0; no separate acceptance prompt or DUA was visible in the accessible record. Do not infer that no additional user action exists. |

No file size has been invented or estimated in this report.

## 3. Metadata schema and integrity plan

This section is a plan based on the publisher's data article, not a claim that the CSV was inspected. The article documents 26 fields and says core `patient_id`, `lesion_id`, `img_id`, `age`, `region`, and `biopsed` fields are populated; actual release rows must still be checked.

### Required keys and labels

- Required grouping/linkage columns: `patient_id`, `lesion_id`, `img_id`.
- Required outcome/reference columns: `diagnostic`, `biopsed`.
- Preserve the publisher's exact column spellings, including `fitspatrick`; do not normalize or silently rename during initial integrity checks.
- Publisher's six allowed diagnosis values: `ACK`, `BCC`, `MEL`, `NEV`, `SCC`, `SEK`.
- Other clinical fields may be blank or `UNK` according to the article; these are not permission to fill or infer values.

### How the identifiers link

- `patient_id` identifies the patient and is the split-group key.
- `lesion_id` identifies a lesion; a patient may have multiple lesions.
- `img_id` identifies an image and, as documented, is composed of the patient ID, lesion ID, and a random suffix (publisher example: `PAT_1234_123_000`).
- One lesion can have multiple images. The exact rule linking `img_id` to the PNG filename/basename must be checked against the downloaded release; do not assume extension or path layout from the paper.

### Planned checks after an approved acquisition

1. Compare exact CSV headers and column count to the 26-field published schema. Preserve the raw CSV and record its SHA-256.
2. Count rows, unique `patient_id`, unique `lesion_id`, and unique `img_id`; compare with the published 2,298 images/samples, 1,641 lesions, and 1,373 patients.
3. Find null, empty, whitespace-only, and placeholder values in `patient_id`, `lesion_id`, `img_id`, and `diagnostic`. Report every affected row/image identifier; never fabricate a key or class.
4. Check duplicate `img_id`, duplicate full rows, and case/whitespace-normalized filename collisions. Repeated patient IDs and repeated lesion IDs are expected; duplicate image IDs are not presumed valid.
5. Match every `img_id` to exactly one PNG using the observed release's actual naming rule. Find missing files, unreferenced files, multiple matches, and extension/case discrepancies. Reconcile exact row/image counts before splitting.
6. Check `diagnostic` values exactly against the six published labels and count images per class against: ACK 730, BCC 845, MEL 52, NEV 244, SCC 192, SEK 235. Any disagreement is a blocker for author/source clarification, not a reason to edit labels.
7. Check `biopsed` allowed values from the actual schema; compare class-level biopsy proportions to the article's reported values (ACK 24.4%, BCC 100%, MEL 100%, NEV 24.6%, SCC 100%, SEK 6.4%, overall 58.4%) with a documented rounding tolerance. Flag same-lesion rows with conflicting diagnosis or biopsy provenance for review.
8. Compute **unique patients per class** as the distinct `patient_id` count among rows with each `diagnostic`. Also build a patient-by-diagnosis presence/count table because one patient can contribute more than one diagnosis. Report this separately from image counts; do not infer patient counts from image totals.
9. Compute SHA-256 over each original PNG to identify byte-identical duplicate files. Do not alter or delete originals. Near-duplicate candidates, if screened in a later approved phase, remain review flags and do not establish patient identity.

### Patient-grouped split enforcement

Only after metadata and file integrity pass and after explicit approval:

- Group on `patient_id`, never on image or `lesion_id` alone.
- Provisional 70/15/15 train/validation/locked-test patient targets are approximately 961/206/206 of 1,373; actual assignment must account for indivisible patient groups and per-class unique-patient support.
- Use a fixed seed and a deterministic group-stratification procedure based on patient-level class presence/counts. Do not use image-level random stratification.
- Assert pairwise-empty patient ID intersections across train, validation, and test. Also assert no `img_id`, lesion ID, or exact image hash crosses partitions.
- First verify that every class has enough distinct patients for the intended three partitions. The published summary does not provide that count, and melanoma has only 52 total image samples. If class support is inadequate, stop and revise the protocol rather than split a patient's records or create a misleading test set.
- No split manifest has been created or activated in this phase.

## Remaining blockers

1. Official API metadata snapshot/files endpoint needs OAuth2 and returned HTTP 401. No credentials were provided or requested.
2. Exact file names, individual sizes, compressed total, and separate metadata download availability are not verified from the public record response.
3. The proposed parent `D:\HealthNovaDatasets` does not exist. D: root ACL suggests Modify access for Authenticated Users, but no direct parent permission check is possible without creating that directory. No creation was attempted.
4. Unique patients per diagnosis and actual metadata consistency are not available from the published aggregate totals; no dataset files were downloaded.
5. Download terms/account behavior for the browser Download All action was not tested. No terms were accepted.

## GO / NO-GO

**NO-GO for dataset download.** D: capacity is verified, but exact official attachment inventory/sizes are not. The target parent directory is absent and its direct writability is unverified. This satisfies the requested stop condition.

If the official API or publisher record later makes file names and sizes available without dataset transfer, repeat the calculation and verify the directory permissions after the user explicitly authorizes directory creation. A future download phase must separately receive explicit approval. Metadata and image integrity checks must precede any split manifest or model work.

## Sources

Accessed 2026-12-30:

1. [Official Mendeley Data Version 1 record](https://data.mendeley.com/datasets/zr7vgbcyr2/1) - public record, version, dataset description, license, and Download All control.
2. [Official Mendeley Data API documentation](https://data.mendeley.com/api/docs/) - OAuth2, public dataset snapshot and file metadata endpoints, and file-size metadata fields.
3. [Pacheco et al., PAD-UFES-20 data article](https://doi.org/10.1016/j.dib.2020.106221) - 26-column CSV description, ID linkage, image format, reported counts and class distributions.
4. [CC BY 4.0 legal code](https://creativecommons.org/licenses/by/4.0/legalcode).

## Work performed and safety confirmation

- Read `docs/PAD_UFES20_DOWNLOAD_READINESS.md`.
- Ran read-only Windows capacity/path/ACL queries. No directories or test files were created.
- Made metadata-only official API requests; no dataset file-content endpoint was called and no CSV/image/archive was fetched. API response body was not printed.
- No dataset download (including metadata), package installation, training, inference, manifest creation, production change, MongoDB contact, or access to the old HAM 1,419-image test artifacts occurred.
