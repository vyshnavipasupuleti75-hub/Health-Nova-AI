import { useState } from 'react';
import api from '../../services/api';

const enabled = String((import.meta.env || {}).VITE_ENABLE_SKIN_LESION || 'false').toLowerCase() === 'true';

export default function SkinLesionResearch() {
  const [image, setImage] = useState(null);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!image || busy) return;
    setBusy(true);
    setMessage('');
    setResult(null);
    try {
      const body = new FormData();
      body.append('image', image);
      const response = await api.post('/research-predictions/skin-lesion', body, { timeout: 120000 });
      setResult(response.data);
    } catch (error) {
      setMessage(error.response?.data?.message || 'The skin research service is unavailable.');
    } finally {
      setBusy(false);
    }
  };

  return <>
    <header className="page-header"><div><span>RESEARCH PREDICTIONS</span><h1>Skin lesion research</h1><p>Experimental image research output. It is not a diagnosis or a clinical probability.</p></div></header>
    <section className="content-card" aria-live="polite">
      <h2>Skin lesion model</h2>
      {!enabled ? <p role="status">Unavailable: skin lesion research inference is disabled. An administrator must enable the feature and provide the pinned model checkpoint.</p> : <>
        <p>Use JPEG or PNG images only. This experimental output does not confirm or rule out cancer and must not guide care.</p>
        <form onSubmit={submit}>
          <label htmlFor="skin-research-image">Choose a JPEG or PNG image</label><br />
          <input id="skin-research-image" type="file" accept="image/jpeg,image/png" onChange={(event) => { setImage(event.target.files?.[0] || null); setResult(null); setMessage(''); }} />
          <button className="link-btn" type="submit" disabled={!image || busy}>{busy ? 'Analyzing…' : 'Run research prediction'}</button>
        </form>
        {message && <p role="status">{message}</p>}
        {result && <div role="status"><h3>Research output: {result.prediction?.label || result.prediction?.class}</h3><p>{result.disclaimer}</p></div>}
      </>}
    </section>
  </>;
}
