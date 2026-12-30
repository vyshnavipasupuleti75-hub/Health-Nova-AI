# PAD-UFES-20 Attachment Cross-Verification

**Phase:** official attachment metadata cross-check only
**Date:** 2026-12-30
**Decision:** **NO-GO — the filenames and sizes reported by PyHealth are not independently confirmed by official public Mendeley attachment metadata.**

## Executive finding

PyHealth documents four files and rounded sizes: `metadata.csv` (316 KB), `imgs_part_1.zip` (1.2 GB), `imgs_part_2.zip` (1.1 GB), and `imgs_part_3.zip` (1.2 GB), with a rounded total of 3.6 GB. It also publishes four purported Mendeley file UUIDs and permanent public file URLs.

The official public [Mendeley Version 1 page](https://data.mendeley.com/datasets/zr7vgbcyr2/1) was rechecked. Its accessible Files section contains no attachment rows. The public page confirms Version 1, DOI `10.17632/zr7vgbcyr2.1`, and CC BY 4.0, but cannot verify these four filenames, their sizes, or that the purported UUIDs belong to v1.

The Mendeley API documentation describes an official public-file metadata endpoint whose response includes filename, byte size, and SHA-256 fields. Metadata-only requests were attempted against the four PyHealth-provided UUIDs with `version=1`, without credentials and with redirects disabled. The API endpoint could not be retrieved in this environment; no metadata response was obtained. No file-content/download URL was requested. The prior API snapshot HTTP 401 remains separately documented; it was not repeated.

Accordingly, the PyHealth details remain **third-party-reported**, not official attachment verification. Exact total size and a dependable extraction-space calculation remain unavailable. Keep **NO-GO**.

## Evidence by source

### Official Mendeley record

The [official record](https://data.mendeley.com/datasets/zr7vgbcyr2/1) shows:

- Published 7 July 2020, **Version 1**, DOI `10.17632/zr7vgbcyr2.1`.
- Dataset description: PNG images and metadata in a CSV, with 2,298 images/samples, 1,641 lesions, and 1,373 patients.
- License: **CC BY 4.0**.
- A Download All control.
- A Files heading with no attachment rows in the accessible public page output.

The record description supports that a CSV is part of the described data, but the attachment itself is not visible here. It does not verify `metadata.csv` as its filename or establish its attachment size or whether it is individually selectable.

### Official API metadata route

The [Mendeley Data API documentation](https://data.mendeley.com/api/docs/) describes `GET /datasets/publics/{id}/files/{file_id}` as “Get file of a public dataset”; the documented file object includes `filename`, `size`, and `content_details` fields including `size` and `sha256_hash`. This endpoint is for metadata and is distinct from the `/files/{file_uuid}/file_downloaded` route that returns/redirects to file content.

Four metadata-only requests were attempted to the documented API host, using the UUIDs published by PyHealth and `version=1`. Requests contained no authorization header; redirects were disabled. The calls failed before returning usable HTTP status or JSON in this environment. Therefore these attempts verify **neither** UUID membership nor name, exact byte size, checksum, or version association. No response payload containing file bytes was obtained, and no file-content endpoint was called.

### Third-party PyHealth report

Source: [PyHealth PADUFES20Dataset documentation](https://pyhealth.readthedocs.io/en/latest/api/datasets/pyhealth.datasets.PADUFES20Dataset.html), accessed 2026-12-30.

| PyHealth-reported filename | PyHealth-displayed size | PyHealth-published file UUID | Official verification status |
|---|---:|---|---|
| `metadata.csv` | 316 KB | `fa850265-57da-48f0-ba3e-998b3e44b1f6` | Not verified against Mendeley attachment metadata |
| `imgs_part_1.zip` | 1.2 GB | `1cc2f71f-20a2-412d-b746-a9b9bc20c966` | Not verified against Mendeley attachment metadata |
| `imgs_part_2.zip` | 1.1 GB | `559a60ed-5504-475d-996c-6a8bc253b5e7` | Not verified against Mendeley attachment metadata |
| `imgs_part_3.zip` | 1.2 GB | `34dcdf8e-e5f1-4b35-aa0b-5135051ff852` | Not verified against Mendeley attachment metadata |

PyHealth states these comprise four files totaling 3.6 GB, gives a directory layout, and calls the files public/permanent links. These claims are useful leads, but the per-file figures are rounded and the docs are not the publisher record. The component display values cannot be summed into an exact byte total. The rounded component figures sum nominally to about 3.5 GB, while PyHealth reports a rounded aggregate of 3.6 GB; independent rounding and display precision prevent treating either figure as exact or resolving the difference. No exact size is inferred.

PyHealth describes `metadata.csv` at the dataset root and the three image ZIP files under an `images` directory after organization. It says the image archives unpack to `imgs_part_<n>/` folders. These are third-party instructions, not verification of the original archive members or official attachment directory structure.

## Exact size and storage calculation

| Measure | Result |
|---|---|
| Official byte size for `metadata.csv` | Unavailable |
| Official byte sizes for the three image archives | Unavailable |
| Exact compressed total | **Cannot calculate** |
| Official extracted size | Unavailable |
| Conservative exact storage requirement | **Cannot calculate** without verified compressed and extracted sizes |

For planning, required free space must cover at least the compressed files, extracted files, and temporary verification/checksum overhead. The exact formula is:

```text
required free bytes >= sum(verified compressed attachment bytes)
                    + verified or separately measured extracted bytes
                    + temporary verification/checksum working space
```

No multiplier is applied to rounded third-party sizes and no extracted-size estimate is made.

### D: read-only recheck

**Timestamp:** `2026-12-30 17:28:30 +05:30`

```powershell
$stamp=Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz'
$d=[System.IO.DriveInfo]::new('D:\')
[pscustomobject]@{
  Timestamp=$stamp
  Exists=(Test-Path -LiteralPath 'D:\')
  Ready=$d.IsReady
  TotalBytes=$d.TotalSize
  FreeBytes=$d.AvailableFreeSpace
  ParentExists=(Test-Path -LiteralPath 'D:\HealthNovaDatasets')
  TargetExists=(Test-Path -LiteralPath 'D:\HealthNovaDatasets\PAD-UFES-20')
} | ConvertTo-Json -Compress
```

Output:

```text
{"Timestamp":"2026-12-30 17:28:30 +05:30","Exists":true,"Ready":true,"TotalBytes":302393585664,"FreeBytes":288053657600,"ParentExists":false,"TargetExists":false}
```

D: has 288,053,657,600 free bytes (about 268.26 GiB). The parent and target remain absent. Capacity is ample relative to the rounded third-party report, but formal storage sufficiency cannot be approved without exact official attachment sizes and extraction requirements.

## Version and license cross-check

- **Version:** Mendeley publicly identifies the version-specific record as Version 1 and DOI `10.17632/zr7vgbcyr2.1`. The four PyHealth file UUIDs were not verified as members of that version.
- **License:** Mendeley publicly identifies **CC BY 4.0**. This is officially verified at the record level. Preserve author/article attribution and the license notice for any future approved acquisition.
- **Access:** the Mendeley FAQ says any visitor can preview files in a published dataset without downloading. This phase did not attempt login or download. Download authentication and any download-time terms prompt remain untested.

## Remaining manual step

The user should open the official Version 1 URL in a normal browser while signed out, inspect the public Files rows without clicking Download/Download All, and record each exact displayed name and size (including the units), plus any published checksum. If rows remain absent, use the [Mendeley Data support form](https://service.elsevier.com/app/contact/supporthub/mendeley/) and select **Product Data**; the prior blocker-resolution report contains a draft inquiry. Do not provide credentials, cookies, tokens, or browser session data.

Only after official file metadata is visible or support-confirmed can a new review calculate the exact total and compare a defensible extraction-space requirement against a fresh D: free-space reading. This report does not authorize download.

## Final decision

**NO-GO for download.** None of the four attachment names, exact sizes, or v1 file associations have been independently verified from official public attachment metadata in this phase. The metadata CSV's existence is described by the publisher, but its exact attachment record is unavailable. Exact total and conservative extraction requirement therefore remain unresolved.

## Safety confirmation

- No dataset, metadata, image, archive, or supplementary file was downloaded.
- No packages were installed; no training, inference, manifest creation, or production changes occurred.
- No authentication was attempted and no credentials, cookies, or tokens were used.
- No dataset, application, manifest, checkpoint, database, or service was modified or accessed.
- The previous 1,419-image HAM10000 test artifacts were not accessed.

## Sources and prior reports

Official sources accessed 2026-12-30:

1. [Mendeley Data PAD-UFES-20 Version 1 record](https://data.mendeley.com/datasets/zr7vgbcyr2/1).
2. [Mendeley Data API documentation](https://data.mendeley.com/api/docs/) — public file metadata schema and endpoint; metadata requests did not return in this environment.
3. [Mendeley Data FAQ](https://data.mendeley.com/faq) — public file preview and support contact behavior.
4. [Pacheco et al., Data in Brief 32 (2020), 106221](https://doi.org/10.1016/j.dib.2020.106221).
5. [PyHealth PADUFES20Dataset documentation](https://pyhealth.readthedocs.io/en/latest/api/datasets/pyhealth.datasets.PADUFES20Dataset.html) — third-party reported file names, rounded sizes, IDs, and layout.

Prior project reports read:

- `docs/PAD_UFES20_DOWNLOAD_READINESS.md`
- `docs/PAD_UFES20_STORAGE_AND_METADATA_VERIFICATION.md`
- `docs/PAD_UFES20_OFFICIAL_FILE_INVENTORY.md`
- `docs/PAD_UFES20_DOWNLOAD_BLOCKER_RESOLUTION.md`
- `docs/PAD_UFES20_FINAL_DOWNLOAD_APPROVAL_REPORT.md`
