import {FiAlertCircle,FiCpu} from 'react-icons/fi';

// Experimental screening estimate for ONE report. Kept separate from the measured values, the reference-range findings and the AI explanation.
// Patient-facing wording only: it never shows which algorithm, model version, dataset or raw score produced the estimate, and it is
// never presented as a probability or a diagnosis. Older saved reports have no mlPrediction.
const PATTERN={'resembles-ilpd-liver-patient-group':'The liver values in this report resemble a pattern that is more common in people with liver disease.','resembles-ilpd-non-liver-patient-group':'The liver values in this report resemble a pattern that is more common in people without liver disease.'};
const TOWARD=c=>c.effect>=0?'points toward this pattern':'points away from this pattern';

export default function MlPredictionCard({ml}){
  if(!ml||ml.status==='out-of-scope'||ml.status==='disabled')return null;
  return <article className="content-card span-two ml-card" aria-labelledby="ml-title">
    <h2 id="ml-title"><FiCpu/> Experimental screening estimate</h2>
    {ml.status==='ok'&&PATTERN[ml.pattern]?<>
      <p>{PATTERN[ml.pattern]}</p>
      <p className="source-note"><FiAlertCircle/> This is an experimental pattern match. It is not a diagnosis, it is not the chance that you have a liver condition, and it cannot tell what is causing any result. Clinical confirmation by a doctor, together with your symptoms and history, is needed.</p>
      {ml.topContributors?.length>0&&<><h4>Values that contributed most</h4><ul className="evidence-list">{ml.topContributors.map(c=><li key={c.feature}>{c.label}: {c.value}{c.unit?` ${c.unit}`:''} ({TOWARD(c)})</li>)}</ul></>}
      {ml.outsideTrainingRange?.length>0&&<p className="source-note"><FiAlertCircle/> Some values ({ml.outsideTrainingRange.map(o=>o.label).join(', ')}) are unusual for this estimate, so it is less reliable.</p>}
    </>:<p className="empty-inline" role="status"><FiAlertCircle/> An experimental estimate is not available for this report. The rest of the analysis is unaffected.</p>}
  </article>;
}
