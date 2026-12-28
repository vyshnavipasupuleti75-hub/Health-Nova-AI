import {useEffect,useState} from 'react';
import {FiBarChart2} from 'react-icons/fi';
import {getEvaluationSummary} from '../services/reports';
import {buildView} from '../utils/performanceView';

// "Performance Metrics": how well the report-reading software performed on real, de-identified, clinician-verified reports.
// Everything shown is decided by utils/performanceView.js from GET /api/reports/evaluation-summary. Nothing is hardcoded here,
// and nothing describes how the software is built.
const Row=({row})=>row.percent===null
  ?<div className="pm-row pm-na"><dt>{row.label}</dt><dd>{row.valueText}</dd></div>
  :<div className="pm-row"><dt>{row.label}</dt><dd>{row.valueText}</dd><span className="mlm-bar" aria-hidden="true"><i style={{width:`${row.percent}%`}}/></span><small>{row.detail}</small></div>;

export default function PerformanceMetrics(){
  const [state,setState]=useState({phase:'loading'});
  useEffect(()=>{const controller=new AbortController();getEvaluationSummary({signal:controller.signal}).then(({data})=>setState({phase:'done',data})).catch(error=>{if(error?.code!=='ERR_CANCELED')setState({phase:'error'})});return()=>controller.abort()},[]);
  const view=buildView(state.phase,state.data);
  return <article className="content-card span-two ml-metrics perf-metrics" aria-labelledby="pm-title">
    <h2 id="pm-title"><FiBarChart2/> {view.heading}</h2>
    {view.kind==='loading'&&<p className="empty-inline" role="status">Loading…</p>}
    {view.message&&<p className="empty-inline" role="status">{view.message}</p>}
    {view.kind==='established'&&<>
      <div className="pm-groups">{view.groups.map(g=><section className="pm-group" key={g.title}><h3>{g.title}</h3><dl>{g.rows.map(r=><Row key={r.label} row={r}/>)}</dl></section>)}</div>
      <p className="mlm-base">{view.basis}</p>
    </>}
  </article>;
}
