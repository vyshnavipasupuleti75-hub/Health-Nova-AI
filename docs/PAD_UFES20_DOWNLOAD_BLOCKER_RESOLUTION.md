# PAD-UFES-20 Download Blocker Resolution Plan

**Phase:** resolve the official inventory blocker without acquiring data
**Prepared:** 2026-12-30
**Decision:** **NO-GO for downloading** until the Version 1 attachment inventory and exact sizes have been recorded from the official public record or confirmed by Mendeley Data support.

## Executive summary

The safest next step is to inspect the published Version 1 record in an ordinary browser without signing in or clicking any download control. Mendeley Data's official FAQ says any visitor can preview files in a published dataset without downloading them. That establishes that authentication should not be required merely to view public file entries. The FAQ does not establish whether a sign-in is needed for a download, and this plan does not test downloading.

The public page's accessible HTML currently shows the record and a Download All control, but the Files area is empty in the page text captured for this audit. That is a limitation of the accessible page rendering, not proof that the dataset has no files. A user-side browser inspection can determine whether attachment rows, folders, sizes, and file descriptions are visible. Do not click Download or Download All.

If the attachment rows are still unavailable or do not show the necessary size fields, use the official Mendeley Data support form and select **Product Data**. The draft inquiry below requests the missing facts. No message was sent.

## What is verified

### Dataset and public record

- Official record: [PAD-UFES-20, Version 1](https://data.mendeley.com/datasets/zr7vgbcyr2/1), DOI `10.17632/zr7vgbcyr2.1`.
- The public landing record identifies Version 1, published 7 July 2020, CC BY 4.0, and a Download All control.
- The accessible public page text has an empty Files section; attachment rows and sizes were not exposed there.
- Mendeley Data's [official FAQ](https://data.mendeley.com/faq) says: “Any visitor to a Mendeley Data dataset page can preview files in a published dataset without having to download the files.” This supports public, unauthenticated preview access for published public files. It does **not** establish whether downloading requires authentication.
- Mendeley's [archive-process page](https://data.mendeley.com/archive-process) says published valid datasets can be viewed/downloaded through the website and accessed by external systems through the public API. The previous unauthenticated API call for this dataset returned HTTP 401, recorded in the Storage and Metadata Verification report. Per the current instruction, that API request was not repeated.
- The publisher's [Data in Brief article](https://doi.org/10.1016/j.dib.2020.106221) reports PNG clinical images and a CSV metadata file. The article does not specify the exact Mendeley attachment filename, compressed archive size, or extracted byte size.
- The article lists three supplementary items (XML 1 KB, PDF 69 KB, CSV 10 KB in publisher-displayed units). They are article supplements described as questionnaire/medical-terminology materials; they are not verified as the PAD image archive or the release's metadata CSV.

### Storage findings to preserve

The read-only Windows storage query recorded on **2026-12-30 at 17:14:57 +05:30** found:

- D: exists and is ready.
- Total capacity: **302,393,585,664 bytes**.
- Available free space: **288,053,657,600 bytes**.
- `D:\HealthNovaDatasets` and `D:\HealthNovaDatasets\PAD-UFES-20` were absent.
- Read-only ACL inspection found the current process identity in `Authenticated Users` and a Modify ACE on D: root. That supports parent creation under the inspected ACL, but no directory was created and no write probe was performed.

These are the last recorded measurements from the preceding phase, not a new measurement in this phase. They establish capacity at that timestamp, not the eventual free space at download time.

## What remains unknown

| Question | Current status |
|---|---|
| Exact Version 1 attachment names | Unknown until public file rows are inspected or support confirms them |
| Individual attachment sizes | Unknown |
| Total compressed download size | Unknown; do not sum or estimate without official attachment sizes |
| Extracted size | Unknown; do not derive from image count or typical PNG size |
| Exact metadata CSV filename | Article confirms a CSV, but not the attachment filename |
| Whether metadata CSV is separately selectable | Unknown until the public file list is inspected |
| File/folder hierarchy | Not established from the accessible public page text |
| Archive or per-file checksum | Not found in the reports/public text reviewed; ask Mendeley support |
| Authentication required to preview public file rows | Official FAQ says no; any visibility problem would need browser-side diagnosis |
| Authentication required to download | Unknown and not tested |
| Download-time terms prompt | Unknown and not tested |

## User-side public-site inspection checklist

Use the official page only: [https://data.mendeley.com/datasets/zr7vgbcyr2/1](https://data.mendeley.com/datasets/zr7vgbcyr2/1).

1. Open the URL in a normal browser. Start signed out; do not enter credentials just to inspect a public record.
2. Confirm the heading says **Version 1** and the DOI ends in `zr7vgbcyr2.1`.
3. Scroll to **Files**. If folders or collapsed rows appear, expand/browse the rows for inspection only. Mendeley's FAQ states public published files may be previewed by any visitor.
4. For every visible file or folder, record the displayed exact name/path, listed size and file description. Keep folder sizes separate from file sizes so they are not double-counted.
5. Record the exact units shown (bytes, KB, MB, or GB). Do not convert rounded display values into exact bytes. If the page offers a details/preview view, inspect it without choosing Download, Download All, or any control that transfers a file.
6. For a ZIP, record only the archive's visible name and compressed size. Do not download it to inspect its contents. If the public listing does not disclose extracted size or archive members, mark those fields “not published.”
7. Record whether the visible inventory includes a metadata CSV, its exact name, its displayed size, and whether it appears as an individual file or inside an archive/folder. Do not download or open the CSV.
8. Record any displayed checksum and its algorithm exactly. Do not treat a browser transfer hash or a hash from an unofficial copy as an official checksum.
9. If previewing file rows redirects to sign-in, stop and note the exact page behavior. Do not send passwords, cookies, tokens, or screenshots that expose a logged-in account. The official FAQ indicates public-file preview should not require sign-in, so a sign-in prompt may warrant a support question.
10. Do not click **Download**, **Download All**, “open file” links that initiate transfer, or browser controls that save attachments. This phase is inventory-only.

Suggested values to send back for review: `filename/path | displayed size and unit | row type (file/folder) | description | checksum/algorithm if visible | notes`. Do not send credentials or browser session data.

## Official publisher support route

Mendeley Data's FAQ directs dataset questions to the [Elsevier/Mendeley support contact form](https://service.elsevier.com/app/contact/supporthub/mendeley/) with **Product Data** selected. The form is the official support route for the repository inventory question. The [Mendeley API documentation](https://data.mendeley.com/api/docs/) also publishes `data-queries@mendeley.com` for API client registration inquiries; this is not the first-choice route for the dataset's attachment inventory and is not needed for this request.

The Mendeley record identifies the dataset contributors, and the article has corresponding-author details. If Mendeley support cannot answer a release-content question, the user may separately contact the dataset authors through the contact information printed in the article. Do not infer that a particular author email is a repository support channel.

## Draft inquiry (not sent)

**Subject:** PAD-UFES-20 Version 1 — request for public attachment inventory and size details

Hello Mendeley Data Support,

I am reviewing the public PAD-UFES-20 dataset record (DOI 10.17632/zr7vgbcyr2.1, Version 1) for a research acquisition preflight. The public page I can access does not show its Files entries. Could you please confirm, without providing or transferring any dataset contents:

1. The exact filename/path and displayed size for every Version 1 attachment, plus the total compressed download size.
2. Whether the image files are packaged in an archive or exposed as individual files/folders, and whether an extracted-size figure is documented.
3. The exact metadata CSV filename and whether it can be selected separately from the images.
4. Whether the current Version 1 files are the same version cited by the 2020 Data in Brief article.
5. Whether an official archive/per-file checksum and algorithm are published.
6. Whether viewing the public file inventory should be possible while signed out, and whether downloading this public CC BY 4.0 record requires an account or additional terms acceptance.

I am not requesting access to restricted material and do not want files transferred as part of this inquiry. Thank you.

Regards,
Health-Nova-AI research team

## Download approval requirements

Keep download status **NO-GO** until all of the following are satisfied:

1. The exact official Version 1 file/folder inventory is recorded from the public record or confirmed by Mendeley support.
2. Each attachment's exact official size is recorded, and the total compressed size is calculated from those values where applicable. If values are rounded or absent, label them accordingly; do not promote rounded figures to exact bytes.
3. Any extracted-size requirement is either verified by an official source or explicitly left unknown. Do not estimate it.
4. The metadata CSV's official filename and whether it is separately accessible are confirmed.
5. Version and CC BY 4.0 attribution are rechecked at the time of acquisition.
6. D: free space is rechecked immediately before an approved download. The current recorded number is historical by then; the target directory remains uncreated until separately authorized.
7. The user reviews the inventory and grants explicit download approval. This phase itself does not authorize a download.

## Final decision and safety record

**NO-GO for downloading.** Public FAQ documentation establishes no-login preview for published public files, but exact dataset attachments and sizes remain unavailable to this audit. The proper next action is the user-side no-download browser inspection, followed by the official support form if the file listing remains hidden. No API request should be repeated absent a new legitimate source or a specifically authorized authenticated workflow.

- No downloads were performed, including metadata, dataset files, or article supplements.
- No authentication attempt, credential collection, package installation, training, or inference occurred.
- No directory, dataset, manifest, checkpoint, application, or production configuration was changed.
- The previously evaluated 1,419-image HAM10000 test subset and its artifacts were not accessed.

## Sources

Accessed 2026-12-30:

1. [PAD-UFES-20 official Mendeley Data Version 1 record](https://data.mendeley.com/datasets/zr7vgbcyr2/1).
2. [Mendeley Data FAQ](https://data.mendeley.com/faq) — public published-file preview and official Product Data support form.
3. [Mendeley Data archive process](https://data.mendeley.com/archive-process) — public published dataset access description.
4. [Mendeley Data API documentation](https://data.mendeley.com/api/docs/) — API authentication and client-registration documentation; no API call was made in this phase.
5. [Pacheco et al., Data in Brief 32 (2020), 106221](https://doi.org/10.1016/j.dib.2020.106221) — publication's data description and cited dataset version.
6. `docs/PAD_UFES20_DOWNLOAD_READINESS.md`, `docs/PAD_UFES20_STORAGE_AND_METADATA_VERIFICATION.md`, and `docs/PAD_UFES20_OFFICIAL_FILE_INVENTORY.md` — project findings and D: evidence carried forward.
