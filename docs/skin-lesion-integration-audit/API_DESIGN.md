# Proposed skin-lesion research API

Design only; no endpoint is implemented. Keep this API distinct from report upload and report analysis.

## Route boundary

| Layer | Method/path | Input |
|---|---|---|
| Browser → Express | `POST /api/research-predictions/skin-lesion` | `multipart/form-data`, one `image` part, authenticated Bearer JWT |
| Express → private FastAPI | `POST /v1/predict/skin-lesion` | same bounded image bytes; service `X-API-Key`; private network only |

No `reportId`, report ownership lookup, extracted text, patient profile, or chat context is needed. The request is stateless. Do not store a `Report` document or retain the image as a report upload.

## Request and validation

Supported content: dermoscopic skin images submitted as JPEG or PNG. A file extension and browser/MIME declaration are not sufficient. Validate signature and decode with an approved image decoder. Apply byte limit, max width/height and total decoded-pixel limits, reject invalid/truncated data, animation/multiple frames, and unsupported formats. Define orientation/color-mode conversion explicitly and ensure it matches the training pipeline before serving.

Reject PDF, DICOM, CT, X-ray, radiograph, screenshots/documents, non-image, unsupported MIME/signature mismatch, malformed and decompression-bomb inputs. A decoder can verify image structure but cannot reliably prove the source is dermoscopic; the UI and response must state the supported intended input and limits.

Suggested initial limit: 10 MiB compressed, with a separately chosen pixel cap based on measured peak RAM and accepted source resolutions. The exact pixel cap and whether alpha/palette images are converted or rejected are implementation decisions requiring verification. Reject zero-size and extreme aspect/dimension inputs. Do not silently resize/crop before the documented model transform; trained preprocessing is direct RGB resize to 224×224 with ImageNet normalization.

## Successful response

Use stable, explicit field names. `researchScore` is the raw model score for the predicted class if computed from softmax; it is not calibrated confidence and must be labeled accordingly. If scores for every class are returned, define whether they are softmax scores and label them raw/un-calibrated. Do not call any score a cancer probability.

```json
{
  "status": "ok",
  "modelName": "HAM10000 seven-class MobileNetV2",
  "modelVersion": "ham10000-mobilenetv2-e1-epoch8",
  "checkpointSha256": "70e973d1d24681c5103f0720b15a0d42250bfefe2da098dde7d4bde2f5aa5229",
  "prediction": {
    "class": "NV",
    "label": "Melanocytic nevi"
  },
  "researchScore": 0.0,
  "scoreMeaning": "Raw model score; uncalibrated and not a clinical probability.",
  "clinicalValidation": false,
  "disclaimer": "Research-only output from a model that is not clinically validated. It does not confirm or rule out cancer and is not a diagnosis. Consult a qualified clinician for medical interpretation."
}
```

Illustrative response only; no prediction was made. The allowed class codes are `AKIEC`, `BCC`, `BKL`, `DF`, `MEL`, `NV`, and `VASC`. Use a controlled display-name map. Consider returning all seven raw class scores to avoid implying the top score is confidence; if the API returns only the top score, still call it a raw research score.

## Error contract

- `400`: missing multipart part / malformed request envelope.
- `401`: invalid/missing user JWT at Express; existing FastAPI key behavior remains internal.
- `413`: byte or decoded-pixel limit exceeded.
- `415`: unsupported or mismatched file type.
- `422`: supported container but invalid/undecodable or unacceptable image dimensions/mode.
- `429`: prediction rate limit.
- `503`: model unavailable, hash mismatch, unsupported runtime, or upstream timeout.
- `500`: generic internal failure with correlation ID only.

Do not echo filenames, image bytes, decoder internals, stack traces, user identifiers, or private medical information. FastAPI may log a fixed failure category and model version; Node should return a generic message plus request ID. Avoid logging the prediction class/score unless a documented privacy-reviewed operational need exists.

## Version pinning and model loading

Create a separate image-model adapter, not a registry/active pointer entry and not a change to report model routing. Pin the checkpoint at an approved immutable model location outside the source tree if deployment policy requires. At startup/lazy first-use: validate expected SHA-256, use safe `torch.load` (`weights_only=True`; narrowly allowlist required `TorchVersion` only if needed), construct MobileNetV2 with seven outputs, `load_state_dict(strict=True)`, set `eval()`, and use `torch.inference_mode()`. Fail closed if any check fails. Return version and exact digest from server-controlled constants/model metadata, never client input. Existing artifact remains untouched.

## Authentication, privacy, operations

JWT auth at Express and service API key at FastAPI. Never expose FastAPI directly to browsers. Rate limit by authenticated account with bounded IP fallback, plus global concurrency/backpressure. Timeout forwarding and model inference. Do not log payloads, original filenames, user ID, class score, or image metadata. Avoid request bodies in tracing/APM. Document transient memory/disk handling and ensure cleanup on success, error, disconnect, and timeout. Do not put image bytes or result in browser local storage.
