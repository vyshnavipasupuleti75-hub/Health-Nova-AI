import { useMemo, useState } from 'react';
import api from '../../services/api';

const choices = [
  ['skin_lesion', 'Skin lesion', 'VITE_ENABLE_SKIN_LESION', 'skin-lesion'],
  ['breast_ultrasound', 'Breast ultrasound · Breast cancer research', 'VITE_ENABLE_BREAST_ULTRASOUND', 'breast-ultrasound'],
  ['retinal_fundus', 'Retinal fundus · Diabetes research', 'VITE_ENABLE_RETINAL_FUNDUS', 'retinal-fundus'],
  ['liver_ct_ultrasound', 'Liver CT / ultrasound · Liver disease research', 'VITE_ENABLE_LIVER_CT_ULTRASOUND', 'liver-ct-ultrasound'],
  ['thyroid_ultrasound', 'Thyroid ultrasound · Thyroid research', 'VITE_ENABLE_THYROID_ULTRASOUND', 'thyroid-ultrasound'],
  ['chest_xray', 'Chest X-ray', 'VITE_ENABLE_CHEST_XRAY', 'chest-xray'],
  ['brain_mri', 'Brain MRI (optional)', 'VITE_ENABLE_BRAIN_MRI', 'brain-mri'],
];
const enabled = (name) => String((import.meta.env || {})[name] || 'false').toLowerCase() === 'true';

export default function ImagingResearch() {
  const available = useMemo(() => choices.filter(([, , flag]) => enabled(flag)), []);
  const [modality, setModality] = useState(available[0]?.[0] || '');
  const [image, setImage] = useState(null);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const selected = available.find(([key]) => key === modality);
  const submit = async (event) => {
    event.preventDefault();
    if (!selected || !image || busy) return;
    setBusy(true); setResult(null); setMessage('');
    try {
      const form = new FormData(); form.append('image', image);
      const response = await api.post(`/research-predictions/${selected[3]}`, form, { timeout: 120000 });
      setResult(response.data);
    } catch (error) { setMessage(error.response?.data?.message || 'The imaging research service is unavailable.'); }
    finally { setBusy(false); }
  };
  return <>
    <header className="page-header"><div><span>RESEARCH PREDICTIONS</span><h1>Imaging research</h1><p>Select the scan type explicitly. Experimental image analysis is for research and educational use only — not a medical diagnosis.</p></div></header>
    <section className="content-card" aria-live="polite"><h2>Available imaging modalities</h2>
      {!available.length ? <p role="status">No imaging models are enabled. An administrator can enable a modality after installing and validating its model.</p> : <form onSubmit={submit}>
        <label htmlFor="imaging-modality">Scan type</label><br />
        <select id="imaging-modality" value={modality} onChange={(event) => { setModality(event.target.value); setImage(null); setResult(null); }}>
          {available.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select><br />
        <label htmlFor="imaging-file">Choose a JPEG or PNG image</label><br />
        <input id="imaging-file" type="file" accept="image/jpeg,image/png" onChange={(event) => { setImage(event.target.files?.[0] || null); setResult(null); }} />
        <button className="link-btn" type="submit" disabled={!image || busy}>{busy ? 'Analyzing…' : 'Run research analysis'}</button>
      </form>}
      {message && <p role="status">{message}</p>}{result && <div role="status"><pre>{JSON.stringify(result, null, 2)}</pre><p>{result.disclaimer}</p></div>}
    </section>
  </>;
}
