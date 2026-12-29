# Gemini data flow and consent

## Default behavior

The upload UI starts with external processing unchecked. Consent is reset when the user replaces or removes the selected file. The request submits an explicit `externalDataConsent=true` only after the user checks the control. The backend also checks for the literal value `true`; default configuration or a configured API key alone does not authorize report transmission.

Without consent:

- Local PDF extraction, local OCR, laboratory parsing, and rule-based analysis continue.
- `generateReportExplanation()` returns a consent-required state without making a request.
- `transcribeReportWithGemini()` returns without making a request.
- The analysis uses the rule-based text and preserves local extraction/manual-review notes.

## Data that can leave the backend after consent

1. **Transcription fallback:** if local image/scanned-PDF processing yields no parsed measurements and the route is eligible, the original uploaded JPEG/PNG/PDF bytes may be sent as inline data for transcription. The result is parsed locally, then passed through existing unit/range rules. Transcribed values are identified for user checking.
2. **Explanation:** the prompt contains structured report context, including parsed patient details when present, measurements, findings, report type, and related research-model context. It does not send the original report bytes in this explanation request.

The API key is read server-side from existing configuration and is not sent in the request body or returned to the browser. Provider failures return safe fallback states. No Gemini request is made by the automated tests.

## Existing separate model-service flow

The existing liver screening integration is a separate path from Gemini. When its ML service URL and server-side API key are configured, the report analyzer can send selected, exactly parsed liver-panel features and available age/sex to that service. The Gemini checkbox does not currently gate this existing flow. The ML client documents its selected feature mapping in `backend/services/mlClient.js`; verify the destination, processing terms, and consent policy before production use.

## Other network activity

On first local OCR use, Tesseract English language data may be fetched from the configured `TESSERACT_ENG_DATA_URL`, or the existing default CDN URL, and cached under `backend/.cache/tesseract`. This is language data; uploaded report bytes are not included in that request. Tests inject fetch behavior and do not rely on this download.

## Operational caveats

Consent is an application control, not a substitute for legal/privacy review. Before enabling external processing in a deployed medical workflow, review user consent wording, Google service terms, data retention, processing region, access controls, and organizational policy. The repository does not establish vendor retention behavior, at-rest encryption, or a report retention TTL. Existing database persistence still stores report content and requires working database-backed owner-scoped verification.

## Relevant implementation

- UI: `frontend/src/pages/Upload/Upload.jsx`
- Gate and rule-based fallback: `backend/services/reportAnalysis.js`
- Independent helper guards and request construction: `backend/services/reportAI.js`
- Safe fixed logging: `backend/controllers/reportController.js` and `backend/services/reportAI.js`
- Synthetic no-consent and mocked-consent coverage: `backend/tests/geminiExplanation.test.js`, `backend/tests/aiExplanationRobustness.test.js`
