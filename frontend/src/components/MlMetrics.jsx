import {useEffect,useState} from 'react';
import {BarChart,Bar,Cell,XAxis,YAxis,Tooltip,ResponsiveContainer,LabelList} from 'recharts';
import {FiBarChart2} from 'react-icons/fi';
import {getModelPerformance} from '../services/reports';
import {summaryView} from '../utils/modelPerformance';

// Minimal research-model performance section. Every number comes from the ML service's model card
// (GET /api/reports/ml/model-performance); nothing is hardcoded or computed from the patient's report.
// The headline is the project's own selection metric (test-set ROC-AUC of the selected model), not accuracy.
// Why the metrics are missing, taken from the status the backend reports. Only explains the situation; it never supplies numbers.
const REASONS={disabled:'The ML service is not configured on this server.','not-trained':'No trained model was found on the ML service.',unavailable:'The ML service could not be reached.',error:'The report server could not be reached.'};

export default function MlMetrics(){
  const [state,setState]=useState({phase:'loading'});
  useEffect(()=>{const controller=new AbortController();getModelPerformance({signal:controller.signal}).then(({data})=>setState({phase:'done',data})).catch(error=>{if(error?.code!=='ERR_CANCELED')setState({phase:'error'})});return()=>controller.abort()},[]);
  const card=state.data?.status==='ok'?state.data.card:null;
  const view=card?summaryView(card):null;
  const animate=!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const reason=REASONS[state.phase==='error'?'error':state.data?.status];
  return <article className="content-card span-two ml-metrics" aria-labelledby="mlm-title">
    <h2 id="mlm-title"><FiBarChart2/> Performance Metrics</h2>
    {state.phase==='loading'&&<p className="empty-inline" role="status">Loading…</p>}
    {(state.phase==='error'||(state.phase==='done'&&!view))&&<p className="empty-inline" role="status">Model performance information is currently unavailable.{reason&&<small className="mlm-reason"> {reason}</small>}</p>}
    {view&&<>
      <div className="mlm-headline"><strong>{view.primary.display}</strong><div><b>{view.primary.label}</b><small>{view.primary.caption}</small></div></div>
      <div role="img" aria-label={`Bar chart of the evaluation results: ${view.bars.map(b=>`${b.name} ${b.display}`).join(', ')}`} className="mlm-chart">
        <ResponsiveContainer width="100%" height={view.bars.length*42+16}><BarChart data={view.bars} layout="vertical" margin={{top:0,right:52,left:0,bottom:0}}>
          <XAxis type="number" domain={[0,100]} hide/><YAxis type="category" dataKey="name" width={96} tick={{fill:'var(--gray-500)',fontSize:12}} axisLine={false} tickLine={false}/>
          <Tooltip formatter={(v,n,p)=>p.payload.display} cursor={{fill:'var(--gray-50)'}} contentStyle={{background:'var(--white)',border:'1px solid var(--gray-300)',color:'var(--text)',fontSize:12}}/>
          <Bar dataKey="value" radius={[0,6,6,0]} isAnimationActive={animate} barSize={20}>
            {view.bars.map(b=><Cell key={b.key} fill={b.primary?'var(--primary)':'var(--blue-light)'} fillOpacity={b.primary?1:.5}/>)}
            <LabelList dataKey="display" position="right" style={{fill:'var(--text)',fontSize:12,fontWeight:700}}/>
          </Bar>
        </BarChart></ResponsiveContainer>
      </div>
      {view.baselineNote&&<p className="mlm-base">{view.baselineNote}</p>}
    </>}
  </article>;
}
