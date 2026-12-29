# Upload and extraction limits

## Accepted upload

| Control | Current limit or behavior |
| --- | --- |
| Files per request | 1 (`Multer limits.files`) |
| Compressed upload size | 10 MiB (10 × 1024 × 1024 bytes); HTTP 413 when exceeded |
| Formats | PDF, JPEG, PNG |
| Type checks | Backend signature, declared MIME, filename extension, then parser/decoder |
| Storage name | Server-generated UUID; user filename is never used as a storage path |
| Unsupported/mismatch response | Safe 4xx response; no analysis/database lookup after signature/type validation fails |

## PDF processing

- Maximum accepted PDF page count: 100.
- PDF info/text/render operations have a 30 second timeout each.
- Scanned PDF OCR processes at most the first 20 pages.
- OCR is bounded to 20 seconds per page and 120 seconds total for scanned-PDF OCR.
- If the scanned document has more than 20 pages, the result is marked partial and names the unprocessed page count.
- Page-level OCR failure, unreadable page, and confidence below 60% are retained as extraction notes; failed pages are not silently described as complete.
- Empty/near-empty text layers take the scanned-document OCR path. Malformed or password-protected PDFs fail with safe messages.

## JPEG/PNG image processing

| Control | Limit |
| --- | ---: |
| Width | 6000 pixels |
| Height | 6000 pixels |
| Total decoded pixels | 8,000,000 |
| Maximum aspect ratio | 20:1 |
| Minimum width and height | 16 pixels each |

These limits are applied from image headers before decoding, and decoded dimensions are checked against those headers. The 8 MP limit caps a single RGBA pixel buffer at roughly 32 MB before decoder/intermediate copies; the 10 MiB compressed cap and OCR timeouts add separate bounds. This is a conservative engineering cap for the existing server-side Jimp/Tesseract path, not a measured deployment capacity guarantee.

JPEG EXIF orientation is applied before OCR. PNG transparency is composited onto white and normalized to PNG so OCR sees a deterministic opaque image. Grayscale, RGB, RGBA, and palette PNG inputs rely on the existing Jimp decoder; structurally invalid or undecodable images are rejected.

## Laboratory interpretation

The existing `labParser.js`, `labCatalog.js`, and `clinicalRules.js` remain the interpretation path. Missing, ambiguous, implausible, conflicting, unknown-unit, pediatric, and printed-flag cases retain existing manual-review/uncertainty behavior. No missing value is replaced by zero. Printed laboratory flags are not treated as a diagnosis. See the existing parser and clinical rules for the exact supported analytes and unit conversions.

## Boundaries

- A structurally valid JPEG/PNG is only an image report input; it is not proof of dermoscopic, X-ray, CT, or MRI content.
- Radiology routing remains unsupported and does not imply image interpretation.
- Limits are hard-coded in `backend/services/reportExtraction.js` and the upload middleware in `backend/routes/reportRoutes.js`; changing them requires fresh resource testing.
