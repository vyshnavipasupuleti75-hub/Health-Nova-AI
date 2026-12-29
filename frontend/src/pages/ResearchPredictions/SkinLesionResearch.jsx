import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowLeft, FiImage, FiTrash2, FiUploadCloud } from 'react-icons/fi';
import { predictSkinLesionImage, skinLesionRequestError, validateSkinImageSelection } from '../../services/skinLesionResearch.js';
import '../../styles/researchPredictions.css';

function formatBytes(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export default function SkinLesionResearch() {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [requestError, setRequestError] = useState(null);
  const [selectionError, setSelectionError] = useState('');
  const [loading, setLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const inputRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function clearImageAndResult() {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setFile(null);
    setResult(null);
    setRequestError(null);
    setSelectionError('');
    if (inputRef.current) inputRef.current.value = '';
  }

  function chooseFile(event) {
    const selected = event.target.files?.[0] || null;
    event.target.value = '';
    setResult(null);
    setRequestError(null);
    const error = selected ? validateSkinImageSelection(selected) : '';
    if (error) {
      setSelectionError(error);
      setFile(null);
      return;
    }
    setSelectionError('');
    setFile(selected);
  }

  async function submitImage(event) {
    event.preventDefault();
    if (!file || loading) return;
    const error = validateSkinImageSelection(file);
    if (error) {
      setSelectionError(error);
      return;
    }
    setResult(null);
    setRequestError(null);
    setLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const prediction = await predictSkinLesionImage(file, { signal: controller.signal });
      if (!controller.signal.aborted) setResult(prediction);
    } catch (error) {
      if (!controller.signal.aborted) setRequestError(skinLesionRequestError(error));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (!controller.signal.aborted) {
        setLoading(false);
        setFile(null);
        if (inputRef.current) inputRef.current.value = '';
      }
    }
  }

  return <>
    <header className="page-header"><div><span>SEPARATE SKIN IMAGE WORKFLOW</span><h1>Skin Lesion Research</h1><p>Research classification for dermoscopic skin images only.</p></div></header>
    <section className="research-page skin-research-page">
      <Link className="research-back" to="/research-predictions"><FiArrowLeft aria-hidden="true"/> Back to Research Predictions</Link>
      <aside className="research-safety" aria-label="Skin image research limitation">
        <strong>Research only — not clinically validated</strong>
        <p>This output is not a diagnosis and cannot confirm or rule out cancer. It is not a substitute for assessment by a qualified dermatologist. Do not upload medical reports, PDFs, CT scans, X-rays, screenshots, or unrelated images.</p>
      </aside>

      <form className="research-form skin-research-form" onSubmit={submitImage}>
        <h2>Choose a skin image</h2>
        <p className="skin-research-hint">Supported formats: JPEG and PNG. Maximum file size: 10 MiB. Submit dermoscopic skin images only. The image is sent for transient analysis and is not added to medical reports or report history.</p>
        <label className="skin-file-label" htmlFor="skin-research-image"><FiUploadCloud aria-hidden="true"/> Select JPEG or PNG image</label>
        <input ref={inputRef} id="skin-research-image" className="skin-file-input" type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" onChange={chooseFile} disabled={loading} aria-describedby="skin-image-help skin-image-error" />
        <span id="skin-image-help" className="skin-file-help">One image, up to 10 MiB. The server performs the authoritative format and image validation.</span>
        {selectionError && <p id="skin-image-error" className="research-validation" role="alert">{selectionError}</p>}

        {file && <div className="skin-image-review">
          {previewUrl && <img className="skin-image-preview" src={previewUrl} alt="Preview of selected skin image" />}
          <div className="skin-image-file"><strong>{file.name}</strong><span>{formatBytes(file.size)}</span></div>
          <button className="skin-clear-button" type="button" onClick={clearImageAndResult} disabled={loading}><FiTrash2 aria-hidden="true"/> Remove image and result</button>
        </div>}

        {requestError && <div className="research-request-error" role="alert"><strong>{requestError.title}</strong><p>{requestError.message}</p></div>}
        <div className="research-actions skin-research-actions">
          <button className="primary-btn" type="submit" disabled={!file || loading}>{loading ? 'Analyzing image…' : 'Run research image analysis'}</button>
          {loading && <button className="secondary-btn" type="button" onClick={clearImageAndResult}>Cancel</button>}
          {result && <button className="secondary-btn" type="button" onClick={clearImageAndResult}>Clear image and result</button>}
        </div>
        <p className="skin-loading-status" role="status" aria-live="polite">{loading ? 'Image submitted. Waiting for the research service.' : ''}</p>
      </form>

      {result && <section className="research-result skin-research-result" aria-live="polite" aria-label="Skin image research result">
        <div className="research-result-heading"><FiImage aria-hidden="true"/><div><span>Research model output</span><h2>{result.prediction.class} — {result.prediction.label}</h2></div></div>
        <dl className="research-result-meta">
          <div><dt>Raw research score</dt><dd>{result.researchScore.toFixed(4)}</dd></div>
          <div><dt>Model version</dt><dd>{result.modelVersion}</dd></div>
          <div className="skin-result-hash"><dt>Checkpoint SHA-256</dt><dd>{result.checkpointSha256}</dd></div>
          <div><dt>Clinical validation</dt><dd>false</dd></div>
        </dl>
        <p className="research-score-meaning">{result.scoreMeaning}</p>
        <p className="research-disclaimer">{result.disclaimer}</p>
        <p className="skin-dermatologist-note">For medical interpretation, consult a qualified dermatologist.</p>
      </section>}
    </section>
  </>;
}
