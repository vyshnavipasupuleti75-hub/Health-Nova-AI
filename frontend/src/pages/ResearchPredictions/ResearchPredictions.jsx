import { Link } from 'react-router-dom';
import { FiActivity, FiArrowRight, FiHeart } from 'react-icons/fi';
import '../../styles/researchPredictions.css';

export default function ResearchPredictions() {
  return <>
    <header className="page-header"><div><span>EDUCATIONAL PROTOTYPE</span><h1>Research Predictions</h1><p>Explore two structured-data research models. No image, PDF, report, or chatbot input is used here.</p></div></header>
    <section className="research-page">
      <aside className="research-safety" aria-label="Research prediction safety notice">
        <strong>Experimental research outputs only</strong>
        <p>These models are not clinically validated and do not provide medical diagnoses or rule conditions in or out. Consult a qualified healthcare professional for medical interpretation.</p>
      </aside>
      <div className="research-choice-grid">
        <article className="research-choice-card">
          <span className="research-choice-icon"><FiHeart aria-hidden="true"/></span>
          <div><span className="research-card-kicker">STRUCTURED TABULAR MODEL</span><h2>Heart Disease</h2><p>Enter the 13 audited UCI Cleveland features. The `ca` and `thal` values can be left blank when unavailable.</p></div>
          <Link to="/research-predictions/heart">Open Heart Disease form <FiArrowRight aria-hidden="true"/></Link>
        </article>
        <article className="research-choice-card">
          <span className="research-choice-icon"><FiActivity aria-hidden="true"/></span>
          <div><span className="research-card-kicker">STRUCTURED TABULAR MODEL</span><h2>Breast Cancer Wisconsin</h2><p>Enter all 30 numeric diagnostic measurement features. This model does not accept images, reports, IDs, or diagnosis labels.</p></div>
          <Link to="/research-predictions/breast-cancer">Open Breast Cancer form <FiArrowRight aria-hidden="true"/></Link>
        </article>
      </div>
    </section>
  </>;
}
