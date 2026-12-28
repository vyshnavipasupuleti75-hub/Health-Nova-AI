import {FiAlertTriangle,FiTarget} from 'react-icons/fi';

// The first thing in the Medical Summary: the main suspected condition and the values behind it.
// Everything shown comes from analysis.primaryCondition, which the backend derives from THIS report's extracted values
// (rule-based, see backend/services/primaryCondition.js). ML model output is never used here.
const STATUS={high:'High',low:'Low',abnormal:'Positive',normal:'Normal'};
const tokens=t=>String(t||'').toLowerCase().match(/[a-z0-9]+/g)||[];
const testName=m=>{const have=new Set(tokens(m.name));return m.label&&!tokens(m.label).some(t=>have.has(t))?`${m.name} (${m.label})`:m.name;};
const valueLine=m=>`${m.valueText}${m.unit?` ${m.unit}`:''}`;
const Steps=({items})=><ul className="evidence-list">{items.map(line=><li key={line}>{line}</li>)}</ul>;

const Values=({rows})=><ul className="pc-values">{rows.map(m=><li key={m.key}><span className="pc-test">{m.name}{m.label&&m.label.toLowerCase()!==m.name.toLowerCase()&&!m.name.toLowerCase().includes(m.label.toLowerCase())?` (${m.label})`:''}</span><b>{valueLine(m)}</b><span className="pc-range">{m.referenceRange?`Reference ${m.referenceRange}`:'No range on report'}</span><span className={`status-chip ${m.status}`}>{STATUS[m.status]||m.status}</span></li>)}</ul>;

export default function PrimaryCondition({pc,consultation}){
  if(!pc)return null;
  const determined=pc.status==='determined';
  const labOnly=pc.classification==='laboratory-abnormality';
  const heading=determined?pc.name:pc.headline||pc.message;
  const urgent=pc.urgency==='urgent';
  const otherValues=pc.otherAbnormal||[];
  const otherFindings=pc.otherFindings||[];
  const steps=[...new Set([...(pc.nextSteps||[]),...(consultation?[consultation]:[])])];
  // One concise qualifier, only where it adds information: a named condition is "suspected" or "needs confirmation";
  // a plain out-of-range result is described by its values and needs no extra badge.
  const qualifier=determined&&!labOnly?(pc.findingStatus==='requires-confirmation'?'Possible — needs confirmation':'Suspected'):null;
  return <div className={`primary-condition${determined||pc.headline?'':' undetermined'}`}>
    <span className="pc-label"><FiTarget aria-hidden="true"/> {labOnly?'Primary Finding':'Primary Suspected Condition'}</span>
    <h3 className={`pc-name${determined||pc.headline?'':' pc-none'}`}>{heading}</h3>
    {(qualifier||urgent)&&<div className="pc-tags">{qualifier&&<span className="tag">{qualifier}</span>}{urgent&&<span className="tag urgent"><FiAlertTriangle aria-hidden="true"/> Seek care urgently</span>}</div>}
    {determined?<>
      <p className="pc-why">{pc.explanation}</p>
      {pc.supporting.length>0?<><h4>{labOnly?'Result from your report':'Key supporting values from your report'}</h4><Values rows={pc.supporting}/></>
        :pc.evidence.length>0&&<><h4>Based on these values from your report</h4><Steps items={pc.evidence}/></>}
      {pc.contradictory?.length>0&&<><h4>Results that do not fit this pattern</h4><Steps items={pc.contradictory}/></>}
      {pc.missingEvidence?.length>0&&<><h4>Missing or still needed</h4><Steps items={pc.missingEvidence}/></>}
    </>:<>
      {pc.headline&&<Values rows={pc.supporting}/>}
      <p className="pc-why">{pc.missing}</p>
    </>}
    {(otherFindings.length>0||otherValues.length>0)&&<><h4>Other significant findings</h4>
      <ul className="pc-others">{otherFindings.map(f=><li key={f.id}><b>{f.condition||f.title}</b>{f.condition&&f.title&&<span> — {f.title}</span>}</li>)}
        {otherValues.map(m=><li key={m.key}><b>{m.name}</b> <span>{valueLine(m)}{m.referenceRange?` (reference ${m.referenceRange})`:''} — {STATUS[m.status]||m.status}</span></li>)}</ul></>}
    {steps.length>0&&<><h4>Recommended next steps</h4><Steps items={steps}/></>}
  </div>;
}
