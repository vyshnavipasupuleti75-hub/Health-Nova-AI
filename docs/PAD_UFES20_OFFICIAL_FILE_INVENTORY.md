# PAD-UFES-20 Official File Inventory

**Phase:** public-source inventory and read-only destination preflight
**Access date:** 2026-12-30
**Decision:** **NO-GO for dataset download** — the public official Mendeley page does not expose the dataset attachment names or byte sizes; publisher-article supplements are identifiable but are not the image dataset.

## Executive findings

- The official Mendeley landing page is publicly readable and identifies **Version 1**, DOI `10.17632/zr7vgbcyr2.1`, publication date 7 July 2020, and **CC BY 4.0**. Its readable HTML has an empty Files section and a “Download All” control. It does not provide attachment names or file sizes in the accessible page content.
- The publisher's Data in Brief article documents the dataset as PNG clinical images plus a CSV metadata file, and gives sample/patient/lesion counts. It does **not** name the Mendeley dataset attachments or provide the archive's compressed or extracted byte size.
- The publisher article exposes three supplementary materials with displayed formats and sizes: XML (1 KB), PDF (69 KB), and CSV (10 KB). It describes these as a medical questionnaire and a CSV mapping medical terms to SNOMED CT concepts. These are article supplements, not verified contents or sizes of the Mendeley image dataset.
- Earlier authorized read-only API inspection, recorded in `docs/PAD_UFES20_STORAGE_AND_METADATA_VERIFICATION.md`, received HTTP 401 for the unauthenticated Mendeley snapshot request. No credentials were used. This phase did not retry an authenticated API request or attempt another route around that response.
- D: remains accessible with **288,053,657,600 free bytes**. ACL inspection shows the current Windows identity is a member of `Authenticated Users`, with a Modify ACE on D: root. The proposed parent directory does not exist. ACL evidence indicates it should be creatable under the root's listed permissions, but effective access to that absent path was not tested by creating anything.
- **Download approval remains NO-GO** because exact official dataset attachment inventory and sizes are unavailable. No size is inferred from the image count or typical PNG compression.

## 1. Official dataset record and version

Official record: [PAD-UFES-20, Mendeley Data Version 1](https://data.mendeley.com/datasets/zr7vgbcyr2/1)

DOI: [10.17632/zr7vgbcyr2.1](https://doi.org/10.17632/zr7vgbcyr2.1)

The public record identifies the dataset title, contributors, “Published: 7 July 2020,” “Version 1,” and a Download All control. No later version is identified on this version-specific URL. The cited paper itself references Mendeley Data v1, so v1 is the version consistent with the paper's citation. The accessible landing-page Files section contains no rendered attachment rows.

The dataset record says there are 2,298 samples, six grouped diagnostic categories, 1,373 patients, and 1,641 skin lesions; images are PNG and associated features are in a CSV. It does not disclose the exact archive filename, per-file sizes, total compressed size, or extracted size in the readable public content.

### Dataset attachment inventory

| Inventory field | Result | Evidence / status |
|---|---|---|
| Exact downloadable archive/file names | **Unavailable** | The official page's Files section is blank in the readable HTML. No dataset file was opened or downloaded. |
| Individual dataset attachment sizes | **Unavailable** | No attachment rows or file metadata are exposed in readable public content. |
| Total compressed dataset size | **Unavailable** | No official archive-size field was exposed; cannot calculate without attachment metadata. |
| Expected extracted size | **Unavailable** | Article gives data types/counts, not extracted byte totals. No estimate is used. |
| Dataset image archive/directory structure | **Not specified in accessible official source** | Article says PNG clinical images but does not state archive member names or directories. |
| Metadata CSV exact attachment filename | **Unavailable** | Article verifies that a CSV contains metadata, but not its attachment filename. |
| Metadata CSV separate download availability | **Unavailable** | Public page shows Download All but no attachment listing; per-file availability cannot be established. |
| Download authentication / separate terms prompt | **Unresolved** | Landing page shows Sign In / Register and Download All. No download was initiated, so the actual download flow and any prompt were not tested. |

The prior unauthenticated official API request is documented in the storage report: `GET https://api.data.mendeley.com/datasets/zr7vgbcyr2/snapshot?version=1` returned HTTP 401. The public API documentation page currently renders a sign-in shell and “Loading ...” in its accessible text; this phase did not use credentials, private endpoints, or another means to bypass authentication. The previous 401 is a limitation, not evidence that files do not exist.

## 2. Publisher article and supplementary materials

Publisher article: [Pacheco et al., “PAD-UFES-20: A skin lesion dataset composed of patient data and clinical images collected from smartphones,” Data in Brief 32 (2020), 106221](https://doi.org/10.1016/j.dib.2020.106221). The accessible publisher article is also available at [ScienceDirect](https://www.sciencedirect.com/science/article/pii/S235234092031115X) and the article text at [PubMed Central](https://pmc.ncbi.nlm.nih.gov/articles/PMC7479321/).

The article's data specification reports PNG image files and a CSV metadata file; its data section says each image/sample corresponds to a lesion and that one patient can have multiple lesions and one lesion can have multiple images. It reports 1,373 patients, 1,641 lesions, and 2,298 images. The table of diagnosis image counts appears in the article. These are publication-level facts, not an inspection of the current Mendeley file bytes.

The article's Appendix A lists three supplementary items. Exact original attachment filenames are not shown in the accessible article text; the labels below are the publisher's displayed descriptions, not guessed filenames:

| Publisher-displayed item | Displayed format and size | What the article says it is | Is it the PAD image/metadata archive? |
|---|---|---|---|
| Supplementary Data S1, “Supplementary Raw Research Data” | XML, 1 KB | Part of article supplementary materials | **No evidence that it is**; article separately describes a medical questionnaire and terminology mapping. |
| Supplementary Data S2, “Supplementary Raw Research Data” | Acrobat PDF, 69 KB | Part of article supplementary materials | **No evidence that it is**; article says the medical questionnaire is provided in supplementary material. |
| Supplementary Data S3, “Supplementary Raw Research Data” | CSV, 10 KB | Part of article supplementary materials | **No evidence that it is**; article says a CSV maps medical terms in the paper to SNOMED CT concepts. |

The article says supplementary material includes the medical questionnaire and a CSV linking medical terms used in the paper with SNOMED CT concepts. Therefore, these small article supplements must not be mistaken for the full image archive or the release's 26-column metadata CSV. The official article provides displayed sizes for these supplement entries only; no direct supplementary file was fetched in this phase. Displayed KB values are publisher UI values and not asserted as exact bytes.

## 3. Version and license evidence

- **Version:** the Mendeley record URL is version-specific (`/1`) and its page labels it Version 1. The article's dataset reference explicitly cites Mendeley Data v1.
- **License:** the Mendeley record displays **CC BY 4.0**. The article identifies itself as open access under CC BY and states its supplementary data are open data under CC BY. Preserve attribution to the dataset authors and paper, retain the license notice, and document changes in any future redistribution. The license does not remove local privacy, ethics, or institutional governance obligations.
- **Attribution:** cite the dataset DOI and the 2020 Data in Brief article. Follow the [CC BY 4.0 legal code](https://creativecommons.org/licenses/by/4.0/legalcode).
- **Access requirements:** public record visibility is confirmed. The landing page displays Sign In / Register and Download All. Actual download authentication requirements and any click-through terms were not tested. The prior API metadata request without OAuth returned 401, as documented in the preceding report. No credential was requested or used here.

## 4. Storage and destination preflight

### Capacity

**Timestamp:** `2026-12-30 17:14:57 +05:30`

**Read-only PowerShell command:**

```powershell
$stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz'
$drive = [System.IO.DriveInfo]::new('D:\')
$cim = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='D:'" -ErrorAction SilentlyContinue
$rootAcl = Get-Acl -LiteralPath 'D:\'
[pscustomobject]@{
  Timestamp=$stamp
  CurrentUser=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  DriveExists=(Test-Path -LiteralPath 'D:\')
  DriveReady=$drive.IsReady
  TotalBytes=$drive.TotalSize
  FreeBytes=$drive.AvailableFreeSpace
  CimSize=$cim.Size
  CimFreeBytes=$cim.FreeSpace
  ProposedParentExists=(Test-Path -LiteralPath 'D:\HealthNovaDatasets')
  TargetExists=(Test-Path -LiteralPath 'D:\HealthNovaDatasets\PAD-UFES-20')
  RootAcl=[string]$rootAcl.AccessToString
} | ConvertTo-Json -Compress
```

**Output:**

```text
{"Timestamp":"2026-12-30 17:14:57 +05:30","CurrentUser":"VYHNAVIPASUPULE\\CodexSandboxOffline","DriveExists":true,"DriveReady":true,"TotalBytes":302393585664,"FreeBytes":288053657600,"CimSize":null,"CimFreeBytes":null,"ProposedParentExists":false,"TargetExists":false,"RootAcl":"NT AUTHORITY\\Authenticated Users Allow  -536805376\nNT AUTHORITY\\Authenticated Users Allow  Modify, Synchronize\nNT AUTHORITY\\SYSTEM Allow  FullControl\nNT AUTHORITY\\SYSTEM Allow  268435456\nBUILTIN\\Administrators Allow  268435456\nBUILTIN\\Administrators Allow  FullControl\nBUILTIN\\Users Allow  ReadAndExecute, Synchronize\nBUILTIN\\Users Allow  -1610612736"}
```

The current drive is ready and .NET reports exact total and available bytes. CIM returned no D: values in this invocation; the earlier storage report recorded matching .NET and CIM values. The proposed parent and target still do not exist.

### Read-only ACL evidence for parent creation

Commands executed:

```powershell
icacls D:\
$acl = Get-Acl -LiteralPath 'D:\'
$acl.Access | Select-Object IdentityReference,FileSystemRights,AccessControlType,IsInherited,InheritanceFlags,PropagationFlags
whoami /groups
```

Relevant output:

```text
D:\ NT AUTHORITY\Authenticated Users:(M)
D:\ NT AUTHORITY\Authenticated Users:(OI)(CI)(IO)(M)
NT AUTHORITY\Authenticated Users ... Mandatory group, Enabled by default, Enabled group
```

The current process identity appears in `Authenticated Users`, and the D: root has an explicit Modify ACE for that group. The ACE means the ACL evidence supports creating a direct child under D:; the object/container inheritance entries apply to descendants after creation. This is a read-only ACL-based assessment only: `D:\HealthNovaDatasets` is absent, no effective-access operation was available for the nonexistent path, and no directory or test file was created. Thus the ACL evidence suggests creation is permitted under the inspected discretionary ACL, but cannot guarantee success against unobserved policy, filesystem, or runtime restrictions. The final directory's own ACL and write access remain unverified.

Destination remains `D:\HealthNovaDatasets\PAD-UFES-20`, outside the Git repository. It was not created.

## 5. Metadata integrity plan (not executed)

No metadata file was downloaded or inspected. If a later approved acquisition obtains the official release:

1. Preserve the raw archive and CSV, record SHA-256 hashes, and retain the license/citation.
2. Verify exact CSV headers and the published 26 attributes. Required linkage/label fields are `patient_id`, `lesion_id`, `img_id`, `diagnostic`, and `biopsed`; do not silently rename fields.
3. Check blank/null/whitespace identifiers and labels; count duplicate rows and duplicate `img_id` values; normalize image basenames only for comparison, preserving raw names.
4. Reconcile metadata rows, unique `img_id`, actual PNG filenames, class totals, and the publisher-reported totals. Report any missing/unreferenced files or conflicting labels rather than repairing them silently.
5. Compute unique patients per diagnosis as the distinct `patient_id` count within each label. Also report patient-level multi-diagnosis combinations because a patient may have multiple lesions.
6. Make patient ID the indivisible group key for any future split. Assert pairwise-disjoint patient sets across partitions, and separately assert no lesion, image ID, or exact SHA-256 duplicate crosses partitions. Do not split a patient's lesions/images across train, validation, and test.
7. Do not create or activate any split manifests until actual release integrity and per-class patient support are verified and separately approved.

These are proposed checks, not claims that integrity checks passed.

## 6. Remaining blockers and decision

1. Exact official Mendeley dataset attachment filenames and individual file sizes are not exposed in the accessible public record.
2. Total compressed download size and extracted size are unavailable from the verified official sources reviewed; no estimate is substituted.
3. The article's three small supplements are not the dataset archive and do not establish the image/metadata attachment inventory.
4. Actual Mendeley API metadata was not accessible without authentication in the prior attempt (HTTP 401). No credentials or bypass methods were used.
5. D: capacity is verified, but the target parent does not exist. ACL inspection suggests a direct-child creation is permitted, though it was not tested and the created directory's effective ACL is unknown.
6. Download authentication and any download-time terms prompt remain unverified.

**NO-GO for dataset download.** The user's gate requires exact official file sizes, which remain unavailable. D: has ample current free space relative to the earlier provisional planning reserve, but that does not resolve the missing official inventory. Revisit only if the public official record exposes the attachment metadata or the user provides an authorized, private route to official metadata without transferring dataset files. Any later download requires separate explicit approval.

## Sources

Accessed 2026-12-30:

1. [Mendeley Data PAD-UFES-20 Version 1](https://data.mendeley.com/datasets/zr7vgbcyr2/1) — record version, visible dataset description, license and public page controls.
2. [Pacheco et al., Data in Brief 32 (2020), 106221, DOI 10.1016/j.dib.2020.106221](https://doi.org/10.1016/j.dib.2020.106221) — publisher article, dataset schema/counts and supplementary-item types/displayed sizes.
3. [ScienceDirect article page](https://www.sciencedirect.com/science/article/pii/S235234092031115X) and [PMC full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC7479321/) — accessible article text and Appendix A supplementary descriptions.
4. [Mendeley Data API documentation](https://data.mendeley.com/api/docs/) — official API documentation entry point; accessible page currently presents a sign-in/loading shell. Prior unauthenticated request outcome is recorded in `docs/PAD_UFES20_STORAGE_AND_METADATA_VERIFICATION.md`.
5. [CC BY 4.0 legal code](https://creativecommons.org/licenses/by/4.0/legalcode).

## Safety confirmation

- No dataset files, metadata CSV, images, archive, or article supplementary files were downloaded.
- No directories or test files were created.
- No software was installed; no model training or inference was run.
- No application/production code, HAM10000 data/manifests/checkpoints, databases, or services were modified or accessed.
- The previously evaluated 1,419-image HAM10000 subset and its artifacts were not accessed.
