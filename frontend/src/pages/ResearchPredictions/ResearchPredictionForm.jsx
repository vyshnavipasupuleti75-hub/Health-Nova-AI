import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowLeft, FiAlertCircle, FiActivity } from 'react-icons/fi';
import '../../styles/researchPredictions.css';
import { researchPredictionError, validateResearchFeatures } from '../../services/researchPredictions';

function displayScore(score) {
  if (typeof score !== 'number' || !Number.isFinite(score)) return 'Not provided';
  return score.toFixed(4);
}

function SafetyNote() {
  return <aside className="research-safety" aria-label="Research prediction safety notice">
    <strong>Experimental research output only</strong>
    <p>This model is not clinically validated and does not provide a medical diagnosis. It cannot rule a condition in or out. Consult a qualified healthcare professional for medical interpretation.</p>
  </aside>;
}

function Field({ field, value, error, onChange }) {
  const id = `research-${field.name}`;
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [field.description ? helpId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return <div className={`research-field${error ? ' has-error' : ''}`}>
    <label htmlFor={id}>{field.label}{field.optional ? <span className="research-optional">Optional</span> : <span className="research-required" aria-hidden="true"> *</span>}</label>
    {field.options ? <select id={id} name={field.name} value={value} onChange={onChange} aria-invalid={Boolean(error)} aria-describedby={describedBy}>
      <option value="">{field.optional ? 'Not provided' : 'Select a value'}</option>
      {field.options.map(([option, label]) => <option key={option} value={option}>{label}</option>)}
    </select> : <input id={id} name={field.name} type="number" inputMode="decimal" step={field.step || 'any'} min={field.min} max={field.max} value={value} onChange={onChange} aria-invalid={Boolean(error)} aria-describedby={describedBy} />}
    {field.description && <small id={helpId}>{field.description}</small>}
    {error && <small className="research-field-error" id={errorId} role="alert">{error}</small>}
  </div>;
}

export default function ResearchPredictionForm({ title, subtitle, dataset, groups, initialValues, predict }) {
  const [values, setValues] = useState(() => ({ ...initialValues }));
  const [fieldErrors, setFieldErrors] = useState({});
  const [status, setStatus] = useState('idle');
  const [result, setResult] = useState(null);
  const [requestError, setRequestError] = useState(null);

  const change = (event) => {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => {
      if (!current[name] && !current.form) return current;
      const next = { ...current };
      delete next[name];
      delete next.form;
      return next;
    });
    if (status === 'error') setStatus('idle');
  };

  const submit = async (event) => {
    event.preventDefault();
    const checked = validateResearchFeatures(dataset, values);
    setFieldErrors(checked.errors);
    setResult(null);
    setRequestError(null);
    if (!checked.features) {
      setStatus('validation-error');
      return;
    }
    setStatus('loading');
    try {
      const response = await predict(checked.features);
      if (response.data?.status !== 'ok' || !response.data?.prediction) throw Object.assign(new Error('Unexpected response from prediction service.'), { response: { status: 502 } });
      setResult(response.data);
      setStatus('success');
    } catch (error) {
      setRequestError(researchPredictionError(error));
      setStatus('error');
    }
  };

  return <>
    <header className="page-header research-page-header"><div><span>RESEARCH PREDICTIONS</span><h1>{title}</h1><p>{subtitle}</p></div></header>
    <div className="research-page">
      <Link className="research-back" to="/research-predictions"><FiArrowLeft aria-hidden="true"/> All research predictions</Link>
      <SafetyNote />
      <form className="research-form content-card" onSubmit={submit} noValidate aria-busy={status === 'loading'}>
        {groups.map((group) => <fieldset className="research-group" key={group.title}>
          <legend>{group.title}</legend>
          {group.description && <p className="research-group-description">{group.description}</p>}
          <div className="research-fields">
            {group.fields.map((field) => <Field key={field.name} field={field} value={values[field.name]} error={fieldErrors[field.name]} onChange={change} />)}
          </div>
        </fieldset>)}
        {fieldErrors.form && <p className="research-validation" role="alert"><FiAlertCircle aria-hidden="true"/>{fieldErrors.form}</p>}
        {status === 'error' && <div className="research-request-error" role="alert"><strong>{requestError?.title}</strong><p>{requestError?.message}</p></div>}
        {status === 'success' && result && <div className="research-result" role="status" aria-live="polite">
          <div className="research-result-heading"><FiActivity aria-hidden="true"/><div><span>Research model output</span><h2>{result.prediction.label}</h2></div></div>
          <dl className="research-result-meta">
            <div><dt>Predicted class</dt><dd>{result.prediction.class}</dd></div>
            <div><dt>Model</dt><dd>{result.modelName}</dd></div>
            <div><dt>Model version</dt><dd>{result.modelVersion}</dd></div>
            <div><dt>Research score · uncalibrated</dt><dd>{displayScore(result.researchScore)}</dd></div>
          </dl>
          <p className="research-score-meaning">{result.scoreMeaning || 'This uncalibrated score is not a clinical probability.'}</p>
          <section className="research-limitations"><h3>Limitations</h3><ul>{(result.limitations || []).map((item) => <li key={item}>{item}</li>)}</ul></section>
          <p className="research-disclaimer">{result.disclaimer}</p>
        </div>}
        <div className="research-actions"><button className="primary-btn" type="submit" disabled={status === 'loading'}>{status === 'loading' ? 'Running research model…' : 'Run research prediction'}</button></div>
      </form>
      <SafetyNote />
    </div>
  </>;
}
