# PAD-UFES-20 Final Download Approval Report

**Verification date:** 2026-12-30
**Scope:** public official attachment inventory and read-only storage check
**Decision:** **NO-GO — manual user verification of the public Files listing is required before any download approval.**

## Executive result

The public [Mendeley Version 1 record](https://data.mendeley.com/datasets/zr7vgbcyr2/1) was rechecked without signing in. It identifies the dataset, Version 1, DOI `10.17632/zr7vgbcyr2.1`, the dataset description, CC BY 4.0, and a Download All button. Its accessible public page text shows a Files heading but **no attachment rows**. Therefore no exact dataset filename, displayed size, or attachment type can be recorded from this inspection. Stop here for acquisition planning: the user must inspect the official page in a normal browser as described in `docs/PAD_UFES20_DOWNLOAD_BLOCKER_RESOLUTION.md`, or obtain confirmation from official Mendeley Data support.

No dataset total can be calculated. The Mendeley record description and the article report that a CSV metadata file exists, but because the attachment list is not visible here, its exact attachment name, size, and separate-download status are not verified.

## Verified attachment inventory

| Official dataset attachment | Exact filename | Displayed size | File type | Dataset archive or supplement? | Status |
|---|---|---:|---|---|---|
| No attachment rows were exposed in the public page content | Not visible | Not visible | Not visible | Cannot classify | **Manual user-side verification required** |

No dataset attachment was guessed from the article or from a third-party copy. The publisher article has three separate supplementary items (XML 1 KB, PDF 69 KB, CSV 10 KB as displayed in that article). They are article supplements and are **excluded** from the dataset total. Their files were not downloaded.

### Dataset size and metadata availability

- **Exact compressed dataset attachment size:** not available.
- **Total compressed dataset size:** not calculable until every dataset attachment and its exact official size are identified.
- **Extracted size:** not documented in the public information reviewed and not estimated.
- **Metadata CSV:** Mendeley’s dataset description and the paper say the metadata are provided in CSV form. The public Files rows were not visible, so the CSV’s exact attachment name, listed size, and whether it is separately selectable remain unverified.
- **Image files:** the publisher describes PNG images, but exact attachment/archive names and sizes are not visible here.

## Public access and authentication

No authentication was attempted. The official [Mendeley Data FAQ](https://data.mendeley.com/faq) says any visitor may preview files in a published dataset without downloading them. The current accessible public page view nevertheless exposes no Files rows. This report does not conclude that a login is required; that would conflict with the FAQ. It records a limitation of this inspection and calls for the user to check the same public page in a regular browser while signed out. Download authentication and any download-time terms prompt remain untested and unknown.

Do not click Download or Download All during the user's inventory check. If the rows remain absent or the page prompts for authentication just to preview, stop and contact Mendeley Data through its [official support form](https://service.elsevier.com/app/contact/supporthub/mendeley/) with **Product Data** selected. A draft inquiry is in `docs/PAD_UFES20_DOWNLOAD_BLOCKER_RESOLUTION.md`; it has not been sent.

## D: storage recheck

### Capacity

**Timestamp:** `2026-12-30 17:24:23 +05:30`

**Read-only PowerShell command:**

```powershell
$stamp=Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz'
$d=[System.IO.DriveInfo]::new('D:\')
[pscustomobject]@{
  Timestamp=$stamp
  Exists=(Test-Path -LiteralPath 'D:\')
  Ready=$d.IsReady
  TotalBytes=$d.TotalSize
  FreeBytes=$d.AvailableFreeSpace
} | ConvertTo-Json -Compress
```

**Output:**

```text
{"Timestamp":"2026-12-30 17:24:23 +05:30","Exists":true,"Ready":true,"TotalBytes":302393585664,"FreeBytes":288053657600}
```

D: exists and is ready. Free capacity is **288,053,657,600 bytes** (about 268.26 GiB). A separate read-only path check at **2026-12-30 17:24:33 +05:30** found both `D:\HealthNovaDatasets` and `D:\HealthNovaDatasets\PAD-UFES-20` absent. Neither path was created.

### Storage sufficiency calculation

Storage sufficiency **cannot be calculated yet**. The compressed attachment total and extracted size are unknown. The relevant requirement is at least:

```text
required free space >= compressed download bytes
                     + extracted dataset bytes
                     + temporary/checksum working overhead
```

No numeric overhead is fabricated. The available D: free-space value is verified at the timestamp above, but this does not establish sufficiency without official file sizes and an extracted-size requirement or a justified post-inventory storage plan.

## Version and license

- The page explicitly identifies **Version 1**, published 7 July 2020, DOI `10.17632/zr7vgbcyr2.1`.
- The page identifies **CC BY 4.0**. Attribution to the dataset authors and the data article is required under that license; preserve the license notice and record any changes in a future copy.
- The paper cites the Mendeley Version 1 record. The public record page and [publisher article](https://doi.org/10.1016/j.dib.2020.106221) support the version/license facts, but do not provide the missing dataset attachment sizes.
- Download authentication and any additional download-time terms acceptance were not tested.

## Remaining blockers

1. The public page response inspected here does not expose attachment rows; exact filenames, sizes, and file types cannot be verified.
2. The dataset total cannot be calculated until all required dataset attachment sizes are known.
3. The existence, exact name, and separately downloadable status of the CSV attachment are not verifiable from the visible list in this inspection.
4. Extracted size or a defensible extraction-space requirement is unavailable, so storage sufficiency cannot be established.
5. The target destination is absent. Prior read-only ACL evidence suggested creation under D: root permissions, but no directory creation or write test has occurred.
6. Download authentication and any terms prompt remain untested.

## Final GO / NO-GO

**NO-GO for downloading.** Required criteria are not satisfied: not every dataset attachment is identified, exact compressed sizes are unavailable, the metadata attachment is not identified, and total storage requirements cannot be calculated. D: has substantial free capacity, but it cannot clear the missing-size gate.

The next safe action is a user-side, signed-out inspection of the public Files listing without clicking any download control. If file rows and all sizes are visible, record them and review before requesting a new approval decision. If they remain hidden, contact Mendeley Data support. No download is authorized by this report.

## Safety confirmation

- No downloads occurred (dataset files, metadata, or supplementary files).
- No directory or test file was created.
- No authentication attempt, credential use, package installation, training, or inference occurred.
- No production changes or dataset/manifest/checkpoint modifications occurred.
- The previously evaluated 1,419-image HAM10000 test artifacts were not accessed.

## Sources and project reports

Accessed 2026-12-30:

1. [Official Mendeley Data PAD-UFES-20 Version 1 page](https://data.mendeley.com/datasets/zr7vgbcyr2/1) — page-visible version, license, description, and currently empty accessible Files section.
2. [Official Mendeley Data FAQ](https://data.mendeley.com/faq) — public preview behavior and Product Data support route.
3. [Official Mendeley Data support contact form](https://service.elsevier.com/app/contact/supporthub/mendeley/).
4. [Pacheco et al., Data in Brief 32 (2020), 106221](https://doi.org/10.1016/j.dib.2020.106221) — dataset modality and metadata description.
5. Project reports read: `docs/PAD_UFES20_DOWNLOAD_READINESS.md`, `docs/PAD_UFES20_STORAGE_AND_METADATA_VERIFICATION.md`, `docs/PAD_UFES20_OFFICIAL_FILE_INVENTORY.md`, and `docs/PAD_UFES20_DOWNLOAD_BLOCKER_RESOLUTION.md`.
