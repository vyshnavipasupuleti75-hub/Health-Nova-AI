import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiFile, FiUploadCloud, FiX } from 'react-icons/fi';
import { uploadReport } from '../../services/reports';
import { useAuth } from '../../auth/AuthContext';
import { showLocalNotification } from '../../utils/notifications';
import '../../styles/upload.css';

const allowed = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function notifyAnalysisReady(settings, report, pushed) {
  if (pushed || !settings.healthNotifications || !document.hidden) return;
  showLocalNotification('HealthNova', {
    body: 'Report analysis complete. Your health report analysis is ready to review.',
    tag: 'healthnova-report',
    data: { url: `/analysis?report=${encodeURIComponent(report._id)}`, kind: 'report' },
  }).catch(() => {});
}

export default function Upload() {
  const { settings } = useAuth();
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState('');
  const [processing, setProcessing] = useState(false);
  const [externalDataConsent, setExternalDataConsent] = useState(false);
  const input = useRef();
  const navigate = useNavigate();

  const selectFile = (next) => {
    setStatus('');
    if (!next) return;
    if (!allowed.has(next.type)) return setStatus('Select a PDF, JPEG, or PNG report. The server will verify the file contents.');
    if (next.size <= 0) return setStatus('The selected file is empty. Choose the original report.');
    if (next.size > MAX_UPLOAD_BYTES) return setStatus('Please select a file no larger than 10 MiB.');
    setExternalDataConsent(false);
    setFile(next);
  };

  const continueToAnalysis = async () => {
    if (!file || processing) return;
    try {
      setProcessing(true);
      setStatus('Uploading and reading your report... image reports can take up to a minute.');
      const data = new FormData();
      data.append('report', file);
      data.append('externalDataConsent', String(externalDataConsent));
      const response = await uploadReport(data);
      const report = response.data.report;
      localStorage.setItem('analysis', JSON.stringify(report.analysis));
      localStorage.setItem('currentReport', JSON.stringify(report));
      notifyAnalysisReady(settings, report, response.data.notificationPushed);
      navigate('/analysis', { state: { report } });
    } catch (error) {
      const code = error.response?.data?.code;
      setStatus(code === 'REPORT_PERSISTENCE_UNAVAILABLE'
        ? 'The report could not be saved because report storage is unavailable. Your upload was removed; try again later.'
        : error.response?.data?.message || 'The report could not be processed. Please try again.');
      setProcessing(false);
    }
  };

  return <>
    <header className="page-header">
      <div><span>MEDICAL REPORTS</span><h1>Upload Medical Report</h1><p>PDF, JPEG, or PNG files up to 10 MiB.</p></div>
    </header>
    <section className="upload-card">
      <div
        className="drop-zone"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); selectFile(event.dataTransfer.files[0]); }}
        onClick={() => !processing && input.current?.click()}
      >
        <FiUploadCloud aria-hidden="true" />
        <h2>Drag &amp; drop your report here</h2>
        <p>or click to browse a file</p>
        <button type="button" className="outline-btn">Browse file</button>
        <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png" hidden onChange={(event) => selectFile(event.target.files?.[0])} />
      </div>

      {file && <div className="file-preview">
        <FiFile aria-hidden="true" />
        <div><b>{file.name}</b><small>{(file.size / (1024 * 1024)).toFixed(2)} MiB · Ready to submit</small></div>
        <button type="button" disabled={processing} onClick={() => { setFile(null); setExternalDataConsent(false); }} aria-label="Remove selected file"><FiX aria-hidden="true" /></button>
      </div>}

      <fieldset className="external-ai-consent" disabled={processing}>
        <legend>Optional external processing</legend>
        <label>
          <input type="checkbox" checked={externalDataConsent} onChange={(event) => setExternalDataConsent(event.target.checked)} />
          <span>I consent to send this report’s image or PDF bytes, and extracted patient details and measurements, to Google Gemini for transcription or an educational explanation when needed. If unchecked, processing stays local to Health-Nova-AI and rule-based results are used.</span>
        </label>
      </fieldset>

      {status && <div className={`processing-status${processing ? ' loading' : ''}`} role={processing ? 'status' : 'alert'} aria-live="polite">
        {processing && <span aria-hidden="true" />}<p>{status}</p>
      </div>}
      <div className="upload-actions single-action">
        <button className="primary-btn" disabled={!file || processing} onClick={continueToAnalysis}>{processing ? 'Analyzing...' : 'Continue →'}</button>
      </div>
    </section>
  </>;
}
