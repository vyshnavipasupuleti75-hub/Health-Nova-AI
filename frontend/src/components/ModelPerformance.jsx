import {useEffect,useState} from 'react';
import {BarChart,Bar,CartesianGrid,XAxis,YAxis,Tooltip,ResponsiveContainer,Legend} from 'recharts';
import {FiAlertCircle,FiBarChart2} from 'react-icons/fi';
import {getModelPerformance} from '../services/reports';
import {comparisonRows,prfRows,trainValRows,confusionCells,selectedFamily,pct,num3,formatDate} from '../utils/modelPerformance';

// "AI Model Performance": aggregate TEST-SET results read from the ML service's model card.
// Nothing here is hardcoded; with no trained model the section shows a setup status instead of numbers.
const COLORS=['var(--primary)','var(--purple)','var(--blue-light)','var(--green)'];
const tick={fill:'var(--gray-500)',fontSize:12};
const SETUP={disabled:'The ML service is not configured on this server.','not-trained':'No trained model was found. Train one with "python -m hn_ml.train" in ml-service/.',unavailable:'The ML service could not be reached right now.'};

function GroupedBars({rows,series,label,unit='%',height=260}){
  const animate=!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return <div role="img" aria-label={label}><ResponsiveContainer width="100%" height={height}><BarChart data={rows} margin={{top:8,right:8,left:-12,bottom:0}}>
    <CartesianGrid strokeDasharray="3 3" stroke="var(--gray-100)"/><XAxis dataKey="name" tick={tick} interval={0}/><YAxis domain={[0,100]} unit={unit} tick={tick}/>
    <Tooltip formatter={v=>v==null?'not available':`${v}${unit}`} contentStyle={{background:'var(--white)',border:'1px solid var(--gray-300)',color:'var(--text)'}}/>
    <Legend wrapperStyle={{fontSize:12}}/>
    {series.map((s,i)=><Bar key={s} dataKey={s} fill={COLORS[i%COLORS.length]} isAnimationActive={animate} radius={[5,5,0,0]}/>)}
  </BarChart></ResponsiveContainer></div>;
}

function ConfusionMatrix({model}){
  const c=confusionCells(model);
  if(!c)return <p className="empty-inline">Confusion matrix not available.</p>;
  const shade=n=>`color-mix(in srgb, var(--primary) ${Math.round(8+72*n/Math.max(c.tn,c.fp,c.fn,c.tp,1))}%, transparent)`;
  const cell=(n,name,good)=><td style={{background:shade(n)}} className={good?'cm-good':'cm-bad'}><b>{n}</b><small>{name}</small></td>;
  return <div className="cm-wrap"><table className="cm-table" aria-label={`Confusion matrix for ${model.label} on ${c.total} test records: ${c.tp} true positives, ${c.tn} true negatives, ${c.fp} false positives, ${c.fn} false negatives`}>
    <thead><tr><th/><th scope="col">Predicted: liver patient</th><th scope="col">Predicted: non-liver patient</th></tr></thead>
    <tbody><tr><th scope="row">Actual: liver patient</th>{cell(c.tp,'true positive',true)}{cell(c.fn,'false negative',false)}</tr>
    <tr><th scope="row">Actual: non-liver patient</th>{cell(c.fp,'false positive',false)}{cell(c.tn,'true negative',true)}</tr></tbody></table>
    <p className="source-note">{model.label}, test set, {c.total} records, decision threshold {model.test.threshold}.</p></div>;
}

export default function ModelPerformance(){
  const [state,setState]=useState({phase:'loading'});
  useEffect(()=>{const controller=new AbortController();getModelPerformance({signal:controller.signal}).then(({data})=>setState({phase:'done',data})).catch(error=>{if(error?.code!=='ERR_CANCELED')setState({phase:'error'})});return()=>controller.abort()},[]);

  let body;
  if(state.phase==='loading')body=<p className="empty-inline" role="status">Loading model evaluation…</p>;
  else if(state.phase==='error')body=<p className="empty-inline" role="alert"><FiAlertCircle/> Model evaluation results could not be loaded. The rest of your report is unaffected.</p>;
  else if(state.data?.status!=='ok')body=<p className="empty-inline" role="status"><FiAlertCircle/> Setup status: {SETUP[state.data?.status]||state.data?.message||'Model results are not available.'} No performance numbers are shown until a model has been trained and evaluated.</p>;
  else{
    const card=state.data.card,sel=selectedFamily(card),test=sel?.test,cmp=comparisonRows(card),prf=prfRows(card),tv=trainValRows(card),ci=sel?.testConfidenceIntervals95||{};
    const names=Object.values(card.models).map(m=>m.label);
    body=<>
      <div className="mp-meta"><div><small>Model</small><b>{sel?.label} · v{card.modelVersion}</b></div><div><small>Dataset</small><b>{card.dataset?.name}</b></div><div><small>Evaluated on</small><b>{card.dataset?.splitSizes?.test} held-out test records · {formatDate(card.trainedAt)}</b></div></div>
      <p className="source-note"><FiAlertCircle/> These are aggregate results on a held-out test set from the research dataset. They describe how the model performed on that data, not the accuracy of any single patient's result, and not a clinical validation.</p>
      {test&&<div className="mp-kpis">{[['Accuracy','accuracy'],['Precision','precision'],['Recall / sensitivity','recall'],['Specificity','specificity'],['F1-score','f1'],['ROC-AUC','rocAuc']].map(([name,k])=>test[k]==null?null:<div key={k}><small>{name}</small><b>{k==='rocAuc'?num3(test[k]):pct(test[k])}</b>{ci[k]&&<small>95% CI {k==='rocAuc'?`${num3(ci[k][0])}–${num3(ci[k][1])}`:`${pct(ci[k][0],0)}–${pct(ci[k][1],0)}`}</small>}</div>)}</div>}
      {card.majorityClassBaseline&&test&&<p className="source-note">For context: always guessing the most common class would score {pct(card.majorityClassBaseline.accuracy)} accuracy on this test set. {test.accuracy<card.majorityClassBaseline.accuracy?'The model’s accuracy is below that baseline, so these results are only a weak screening signal.':''}</p>}
      <p className="source-note">Why {sel?.label}? {card.selectionRationale}</p>
      <div className="mp-grid">
        <div><h3>Model comparison (test set)</h3><GroupedBars rows={cmp} series={names} label="Bar chart comparing the models on accuracy, ROC-AUC, specificity and balanced accuracy"/></div>
        <div><h3>Precision, recall and F1-score (test set)</h3><GroupedBars rows={prf} series={names} label="Bar chart of precision, recall and F1-score for each model"/></div>
        <div><h3>Confusion matrix</h3><ConfusionMatrix model={sel}/></div>
        {tv.rows.length>0&&<div><h3>Training vs validation</h3><GroupedBars rows={tv.rows} series={tv.series} label="Bar chart of training versus validation performance for each model"/><p className="source-note">A large gap (training far above validation) means a model memorised its training data.</p></div>}
      </div>
      {card.dataset?.limitations?.length>0&&<><h3>Limitations</h3><ul className="insight-list">{card.dataset.limitations.map(x=><li key={x}>{x}</li>)}<li>{card.trainingConfig?.calibration}</li></ul></>}
      <p className="source-note">Data: {card.dataset?.name}, UCI Machine Learning Repository ({card.dataset?.license}). Evaluation date: {formatDate(card.trainedAt)}.</p>
    </>;
  }
  return <article className="content-card span-two model-performance" aria-labelledby="mp-title"><h2 id="mp-title"><FiBarChart2/> AI Model Performance</h2>{body}</article>;
}
