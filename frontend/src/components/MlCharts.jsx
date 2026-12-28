import {BarChart,Bar,CartesianGrid,XAxis,YAxis,Tooltip,ResponsiveContainer,Legend} from 'recharts';
import {metricComparisonRows,trainValidationByModel,confusionCells,num3,pct} from '../utils/modelPerformance';

// Charts for the ML Model Performance section. Every bar and matrix cell is read from the model card; nothing is added or estimated.
const COLORS=['var(--primary)','var(--blue-light)','var(--green)','var(--purple)'];
const tick={fill:'var(--gray-500)',fontSize:11};
const fmt=(v,name)=>v==null?'not available':(name==='ROC-AUC'?num3(v):pct(v));

function Bars({rows,series,label,colors=COLORS,height=230,angled=false}){
  const animate=!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return <div role="img" aria-label={label}><ResponsiveContainer width="100%" height={height}><BarChart data={rows} margin={{top:6,right:6,left:-22,bottom:0}}>
    <CartesianGrid strokeDasharray="3 3" stroke="var(--gray-100)" vertical={false}/><XAxis dataKey="name" tick={tick} interval={0} {...(angled?{angle:-35,textAnchor:'end',height:54}:{})}/><YAxis domain={[0,1]} ticks={[0,.25,.5,.75,1]} tick={tick}/>
    <Tooltip formatter={(v,n,p)=>fmt(v,p?.payload?.name)} contentStyle={{background:'var(--white)',border:'1px solid var(--gray-300)',color:'var(--text)',fontSize:12}}/>
    <Legend wrapperStyle={{fontSize:12}}/>
    {series.map((s,i)=><Bar key={s} dataKey={s} fill={colors[i%colors.length]} isAnimationActive={animate} radius={[4,4,0,0]}/>)}
  </BarChart></ResponsiveContainer></div>;
}

function Matrix({model}){
  const c=confusionCells(model);
  if(!c)return null;
  const max=Math.max(c.tn,c.fp,c.fn,c.tp,1);
  const shade=n=>`color-mix(in srgb, var(--primary) ${Math.round(8+62*n/max)}%, transparent)`;
  const cell=(n,name)=><td style={{background:shade(n)}}><b>{n}</b><small>{name}</small></td>;
  return <figure className="mlm-cm"><figcaption>{model.label}</figcaption>
    <table aria-label={`Confusion matrix for ${model.label}, ${c.total} test records: ${c.tp} true positives, ${c.tn} true negatives, ${c.fp} false positives, ${c.fn} false negatives`}>
      <thead><tr><td/><th scope="col">Predicted liver</th><th scope="col">Predicted non-liver</th></tr></thead>
      <tbody><tr><th scope="row">Actual liver</th>{cell(c.tp,'true positive')}{cell(c.fn,'false negative')}</tr>
      <tr><th scope="row">Actual non-liver</th>{cell(c.fp,'false positive')}{cell(c.tn,'true negative')}</tr></tbody></table></figure>;
}

export default function MlCharts({card,models}){
  const names=models.map(m=>m.label),cmp=metricComparisonRows({models:Object.fromEntries(models.map(m=>[m.key,m]))}),tv=trainValidationByModel(card);
  const matrices=models.filter(m=>confusionCells(m));
  return <div className="mlm-charts">
    {cmp.length>0&&<section><h3>Metric comparison <small>(test set)</small></h3><Bars rows={cmp} series={names} angled label="Bar chart comparing Random Forest and XGBoost on the test set across accuracy, precision, recall, specificity, F1-score and ROC-AUC"/></section>}
    {matrices.length>0&&<section><h3>Confusion matrices <small>(test set)</small></h3><div className="mlm-cms">{matrices.map(m=><Matrix key={m.key} model={m}/>)}</div></section>}
    {tv.length>0&&<section><h3>Training vs validation</h3><div className="mlm-tv">{tv.map(m=><div key={m.key}><h4>{m.label}</h4><Bars rows={m.rows} series={['Training','Validation']} colors={['var(--gray-500)','var(--primary)']} height={190} label={`Bar chart of ${m.label} training versus validation performance`}/></div>)}</div>
      <p className="mlm-hint">A much higher training bar than validation bar means the model memorised its training data.</p></section>}
  </div>;
}
