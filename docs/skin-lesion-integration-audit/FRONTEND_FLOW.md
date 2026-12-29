# Proposed frontend flow: skin image versus medical report

Design only. Keep `/upload` and `/analysis` as the current medical-report path; do not add skin classification to the report OCR/analysis pipeline.

## Entry point

Add a distinct “Skin Image Research” choice under the existing authenticated Research Predictions area. The current research landing page should explain that its routes take structured research inputs and not report content; update that copy only when an explicitly separate skin-image card is added. The card should link to a dedicated route such as `/research-predictions/skin-lesion`, visually separate from both “Upload Medical Report” and report history.

## Dedicated image flow

1. **Purpose and consent screen:** “Research-only skin image analysis.” State that dermoscopic skin images are the supported input; it is not clinically validated and cannot confirm or rule out cancer. Ask users not to upload reports, PDFs, CT scans, X-rays, screenshots, or unrelated images. Explain whether image bytes are processed transiently and not added to report history.
2. **Local selection:** `accept="image/jpeg,image/png,.jpg,.jpeg,.png"`; client checks size and likely MIME only for quick feedback. Do not treat client validation as security. No auto-upload, OCR, report creation, or persistent browser storage.
3. **Review and submit:** show filename/size and a clear “Run research image analysis” action. Remove/change selection before submission. Use FormData field `image`, same-origin Node API, and a bounded timeout with cancellation/retry control. Clear bytes/object URLs after response or abandoning the flow.
4. **Server validation:** Express auth/rate/size gate, FastAPI decoder/signature/dimension checks and pinned checkpoint validation. Unsupported PDFs, CT, X-rays, malformed or non-image inputs get an actionable type error; never route them into report OCR.
5. **Result:** visually label as “Research model output.” Show predicted class, label, raw uncalibrated research score, model version and checkpoint hash. Keep the disclaimer prominent: “Not a diagnosis, not clinically validated; does not confirm or rule out cancer.” Add a human-facing instruction to seek professional medical interpretation. Avoid risk colors, cancer-positive/negative language, urgency scoring, treatment or follow-up directives.
6. **No clinical record side effects:** do not send the result to report history, dashboard lab metrics, chatbot context, notifications, report trends, or user profile. Do not save image or score by default. If future persistence is requested, it requires a separate privacy/data-model review.

## User experience requirements

- Keep report and skin-image page headings, icons, breadcrumbs, and result cards distinct.
- State the accepted input before file selection and repeat it near the result.
- Keyboard accessible file selection, progress status (`aria-live`), clear validation/error states, and a way to cancel/reset.
- Never present an empty/failed inference as a class label. If the service is unavailable or checkpoint hash fails, show a neutral unavailable state.
- Do not show “cancer detected,” “no cancer,” “benign,” “safe,” “cleared,” or other confirm/rule-out wording. Keep class code/label as the model’s research category, with explicit limits.
- Don’t store filename or input/result in localStorage, analytics, notifications, or URL query parameters.
