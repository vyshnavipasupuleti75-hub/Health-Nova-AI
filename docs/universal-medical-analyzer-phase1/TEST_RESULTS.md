# Phase 1 test results

## Commands run

Commands were run from each package directory with `npm.cmd` because this machine's PowerShell execution policy blocks the `npm.ps1` shim. No dependency install was performed.

```text
backend: npm.cmd test
frontend: npm.cmd test
frontend: npm.cmd run build
```

## Results

| Check | Result |
| --- | --- |
| Backend full package suite | 223 tests: 221 passed, 2 skipped, 0 failed |
| Frontend full package suite | 109 tests: 109 passed, 0 skipped, 0 failed |
| Vite production build | Passed; 747 modules transformed |
| Build warning | One bundled JavaScript chunk is over 500 kB minified; build still passed |

The skipped backend cases are the intentionally disabled external Gemini live test and the optional real ML-service integration test. No external provider or ML-service request was made.

## Database separation

The run did not start Express, Mongoose, or MongoDB and did not use a database-backed account. Pure/service tests use synthetic reports and mocked provider/ML responses. Database-dependent upload persistence, authentication against a database, report history, cross-account access, download, save, and deletion are not verified and must not be counted as passed.

## Focused Phase 1 coverage

- Synthetic digital PDF extraction, report routing, parser/rule behavior, OCR failure notes, and privacy-safe logs.
- PDF malformed and page-limit rejection; image signature/MIME/extension, empty and oversized input, pre-decode dimensions, aspect ratio, corrupt-image rejection, EXIF orientation, and alpha normalization.
- Multer error response mapping for 413 and one-file-only rejection.
- Gemini no-consent blocking for analysis and direct transcription; explicit-consent tests use mocked responses.
- Frontend consent copy/request mapping and visible partial-extraction and persistence-failure states.

## Coverage gaps

- Automated tests do not execute a real Multer upload against a disposable Express app; Multer error mapping and route configuration are covered separately.
- PDF password-protection behavior and a real 21+ page scanned document are not exercised end-to-end in this suite.
- OCR quality across representative grayscale/palette/rotated scans and production resource ceilings needs a curated, de-identified test set and deployment-host benchmark.
- Persistence cleanup and cross-account lifecycle checks need an explicitly disposable database and isolated upload directory.
