import { useMemo, useState } from 'react';
import { FiAlertCircle, FiCheckCircle, FiClock, FiUploadCloud } from 'react-icons/fi';
import api from '../../services/api';
import '../../styles/imaging-research.css';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const researchDisclaimer = 'Research and educational use only. These models are not clinically validated and do not provide a medical diagnosis.';

// Values are copied from the checked-in evaluation_metrics.json artifacts. They describe
// validation splits only and are not estimates of clinical performance.
const choices = [
  {
    key: 'skin_lesion', label: 'Skin lesion', flag: 'VITE_ENABLE_SKIN_LESION', route: 'skin-lesion',
    model: 'HAM10000 seven-class MobileNetV2', version: 'ham10000-mobilenetv2-e1-epoch8',
    metrics: [['Accuracy', '76.2%'], ['Macro F1', '54.9%']],
    split: 'Validation split: 1,502 images. Patient independence is not established; no test-set metrics are available.',
  },
  {
    key: 'breast_ultrasound', label: 'Breast ultrasound', flag: 'VITE_ENABLE_BREAST_ULTRASOUND', route: 'breast-ultrasound',
    model: 'BUSI breast ultrasound EfficientNet-B0', version: 'busi-efficientnet-b0-seed-20270101',
    metrics: [['Accuracy', '87.8%'], ['Macro F1', '87.0%']],
    split: 'Validation split: 156 images, split by image. Images from the same patient may cross splits.',
  },
  { key: 'retinal_fundus', label: 'Retinal fundus', flag: 'VITE_ENABLE_RETINAL_FUNDUS', route: 'retinal-fundus' },
  { key: 'chest_xray', label: 'Chest X-ray', flag: 'VITE_ENABLE_CHEST_XRAY', route: 'chest-xray' },
  { key: 'liver_ct_ultrasound', label: 'Liver CT / ultrasound', flag: 'VITE_ENABLE_LIVER_CT_ULTRASOUND', route: 'liver-ct-ultrasound' },
  { key: 'thyroid_ultrasound', label: 'Thyroid ultrasound', flag: 'VITE_ENABLE_THYROID_ULTRASOUND', route: 'thyroid-ultrasound' },
  { key: 'brain_mri', label: 'Brain MRI (optional)', flag: 'VITE_ENABLE_BRAIN_MRI', route: 'brain-mri' },
];
const enabled = (name) => String((import.meta.env || {})[name] || 'false').toLowerCase() === 'true';
const statusMessage = (error) => {
  const status = error.response?.status;
  if (status === 413) return 'This image is larger than 10 MiB. Choose a smaller JPEG or PNG image.';
  if (status === 415) return 'This file is not a supported JPEG or PNG image. Choose an image file and try again.';
  if (status === 503) return 'This model is currently unavailable. Its model artifacts may be missing or the service may be offline.';
  if (status === 400 || status === 422) return error.response?.data?.message || 'The image could not be read. Choose a valid JPEG or PNG image.';
  if (error.code === 'ECONNABORTED') return 'Analysis took too long. Try again with a smaller image.';
  if (error.code === 'ERR_NETWORK') return 'The research service could not be reached. Check that the backend and ML service are running.';
  return error.response?.data?.message || 'The image could not be analyzed. Please try again.';
};

export default function ImagingResearch() {
  const models = useMemo(() => choices.map((choice) => ({ ...choice, enabled: enabled(choice.flag) })), []);
  const activeModels = models.filter((model) => model.enabled);
  const [modality, setModality] = useState(activeModels[0]?.key || '');
  const [image, setImage] = useState(null);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [failedModel, setFailedModel] = useState('');
  const selected = activeModels.find((model) => model.key === modality);

  const chooseImage = (file) => {
    setImage(null);
    setResult(null);
    setMessage('');
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setMessage('Choose a JPEG or PNG image. Other file types are not accepted.');
      return;
    }
    if (file.size <= 0) {
      setMessage('This file is empty. Choose a JPEG or PNG image with image data.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setMessage('This image is larger than 10 MiB. Choose a smaller JPEG or PNG image.');
      return;
    }
    setImage(file);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!selected || !image || busy) return;
    setBusy(true);
    setResult(null);
    setMessage('');
    setFailedModel('');
    try {
      const form = new FormData();
      form.append('image', image);
      const response = await api.post(`/research-predictions/${selected.route}`, form, { timeout: 120000 });
      setResult(response.data);
    } catch (error) {
      setMessage(statusMessage(error));
      if (error.response?.status === 503) setFailedModel(selected.key);
    } finally {
      setBusy(false);
    }
  };

  return <>
    <header className="page-header imaging-header">
      <div><span>RESEARCH PREDICTIONS</span><h1>Imaging research</h1><p>Select a scan type to explore an experimental image model.</p></div>
    </header>
    <aside className="imaging-disclaimer" role="note"><FiAlertCircle aria-hidden="true"/><p>{researchDisclaimer}</p></aside>

    <section className="imaging-models" aria-label="Imaging model availability">
      {models.map((model) => {
        const isUnavailable = !model.enabled || failedModel === model.key;
        const isSelected = model.enabled && model.key === modality;
        return <article className={`imaging-model-card${isSelected ? ' selected' : ''}`} key={model.key}>
          <div className="imaging-model-heading">
            <div><h2>{model.label}</h2>{model.model && <p>{model.model}</p>}</div>
            <span className={`imaging-status ${isUnavailable ? 'unavailable' : 'ready'}`}>
              {isUnavailable ? <><FiClock aria-hidden="true"/> {model.enabled ? 'Unavailable' : 'Unavailable / Pending model artifact'}</> : <><FiCheckCircle aria-hidden="true"/> Active / Ready</>}
            </span>
          </div>
          {model.enabled && model.metrics ? <>
            <div className="imaging-metrics" aria-label={`${model.label} validation metrics`}>
              {model.metrics.map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}
            </div>
            <p className="imaging-model-note">{model.split}</p>
            <p className="imaging-version">Model version: <code>{model.version}</code></p>
            <button type="button" className="imaging-select" aria-pressed={isSelected} onClick={() => { setModality(model.key); setImage(null); setResult(null); setMessage(''); setFailedModel(''); }}>
              {isSelected ? 'Selected for analysis' : 'Select model'}
            </button>
          </> : <p className="imaging-model-note">This modality stays disabled until its complete model artifacts are installed and validated.</p>}
        </article>;
      })}
    </section>

    {selected && <section className="content-card imaging-run-card" aria-labelledby="imaging-run-title">
      <h2 id="imaging-run-title">Run {selected.label} research</h2>
      <p>Use a JPEG or PNG image up to 10 MiB. The image is processed for this request and is not saved as a report.</p>
      <form onSubmit={submit}>
        <label htmlFor="imaging-file">Choose an image</label>
        <input id="imaging-file" type="file" accept="image/jpeg,image/png" onChange={(event) => { chooseImage(event.target.files?.[0] || null); event.target.value = ''; }} />
        {image && <p className="imaging-file-name">Selected: {image.name} ({(image.size / (1024 * 1024)).toFixed(2)} MiB)</p>}
        <button className="primary-btn imaging-submit" type="submit" disabled={!image || busy}>
          <FiUploadCloud aria-hidden="true"/>{busy ? 'Analyzing image…' : 'Run research analysis'}
        </button>
      </form>
      {message && <p className="imaging-feedback error" role="alert">{message}</p>}
      {result && <div className="imaging-result" role="status" aria-live="polite">
        <div className="imaging-result-heading"><FiCheckCircle aria-hidden="true"/><div><small>Research output</small><h3>{result.prediction?.label || result.prediction?.class || 'Analysis complete'}</h3></div></div>
        {result.classProbabilities && <dl>{Object.entries(result.classProbabilities).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{(value * 100).toFixed(1)}%</dd></div>)}</dl>}
        {result.validationMetrics && <p className="imaging-result-metrics">Validation metrics are available on the model card above. These are dataset-level results, not confidence in this image.</p>}
        <p className="imaging-result-disclaimer">{result.disclaimer || researchDisclaimer}</p>
      </div>}
    </section>}
  </>;
}
