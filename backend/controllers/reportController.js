import fs from 'fs/promises';import path from 'path';import {fileURLToPath} from 'url';import Report from '../models/Report.js';import {randomUUID} from 'crypto';import {analyzeReport} from '../services/reportAnalysis.js';import {extractReportText} from '../services/reportExtraction.js';import {getModelPerformance} from '../services/mlClient.js';import {selectPrimaryCondition} from '../services/primaryCondition.js';import {getEvaluationSummary} from '../services/evaluationSummary.js';import {withPatientName} from '../services/patientName.js';import {buildDashboardSummary} from '../services/dashboardSummary.js';import {NOTIFICATIONS,sendToUser} from '../services/pushService.js';import {resolveUploadPath} from '../services/uploadCleanup.js';
const uploadsDirectory=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../uploads');
async function removeStoredFile(fileName){if(!fileName)return;try{await fs.unlink(resolveUploadPath(uploadsDirectory,fileName)).catch(()=>{})}catch{/* The report document is still deleted; an invalid path is never followed. */}}
export async function uploadReport(req,res,next){
  if(!req.file)return res.status(400).json({message:'Please select a report'});
  const requestId=randomUUID();
  let stage='validation';
  try{
    const buffer=await fs.readFile(req.file.path);
    // Validate signatures, declared MIME/extension, decoding and PDF complexity
    // before any database query or interpretation can happen.
    const preExtracted=await extractReportText(buffer,{mimeType:req.file.mimetype,originalName:req.file.originalname});
    stage='database-read';
    const previous=await Report.find({user:req.user._id,status:'saved','analysis.engineVersion':{$exists:true},'analysis.score':{$ne:null}}).sort({createdAt:-1}).limit(5).select('analysis.score createdAt').lean();
    const previousScores=previous.reverse().map(r=>({name:new Date(r.createdAt).toLocaleDateString('en-GB',{day:'numeric',month:'short'}),score:r.analysis.score}));
    stage='analysis';
    const externalDataConsent=req.body?.externalDataConsent==='true';
    const {analysis,extractedText,extraction}=await analyzeReport({buffer,mimeType:req.file.mimetype,originalName:req.file.originalname,requestId,previousScores,preExtracted,externalDataConsent});
    console.info(`[report:${requestId}] upload analysis completed`);
    stage='database-write';
    const report=await Report.create({user:req.user._id,originalName:req.file.originalname,fileName:req.file.filename,mimeType:extraction.fileType||req.file.mimetype,size:req.file.size,reportType:analysis.reportType,status:'draft',extractedText,extraction,analysisVersion:analysis.engineVersion,analysis});
    stage='post-write';
    // Health notifications: push to the user's browsers; the service worker only shows it when HealthNova is not the visible tab.
    const notificationPushed=req.user.settings?.healthNotifications?await sendToUser(req.user._id,NOTIFICATIONS.report(report._id)).then(n=>n>0,()=>false):false;
    res.status(201).json({message:analysis.routing?.supported?analysis.insufficientInformation?'Report uploaded, but no readable values were found':'Report uploaded and analyzed':analysis.routing?.message||'Analysis is not available for this file type yet.',reportId:report._id,report,notificationPushed});
  }catch(e){
    if(stage!=='post-write')await removeStoredFile(req.file.filename);
    if(e.status>=400&&e.status<500)return res.status(e.status).json({code:e.code||'REPORT_REJECTED',message:e.message});
    if(stage==='database-read'||stage==='database-write')return res.status(503).json({code:'REPORT_PERSISTENCE_UNAVAILABLE',message:'The report could not be saved because report storage is unavailable. Your uploaded file was removed; try again later.'});
    next(e);
  }
}
// Dashboard numbers for the authenticated user only (user id always comes from the JWT, never from the request).
export async function reportSummary(req,res,next){try{const fields='originalName status savedAt createdAt analysis.score analysis.engineVersion analysis.prediction analysis.riskLevel analysis.measurements.status';const [saved,latestDraft]=await Promise.all([Report.find({user:req.user._id,$or:[{status:'saved'},{status:{$exists:false}}]}).select(fields).lean(),Report.findOne({user:req.user._id,status:'draft'}).sort({createdAt:-1}).select(fields).lean()]);res.json(buildDashboardSummary({saved,latestDraft}))}catch(e){next(e)}}
// Aggregate, dataset-level evaluation results (no patient data). Authenticated like every other report route.
export async function evaluationSummary(req,res,next){try{res.json(getEvaluationSummary())}catch(e){next(e)}}
export async function modelPerformance(req,res,next){try{res.json(await getModelPerformance())}catch(e){next(e)}}
export async function listReports(req,res,next){try{res.json(await Report.find({user:req.user._id,$or:[{status:'saved'},{status:{$exists:false}}]}).sort({savedAt:-1,createdAt:-1}))}catch(e){next(e)}}
export async function getReport(req,res,next){try{const report=await Report.findOne({_id:req.params.id,user:req.user._id}).select('+extractedText');if(!report)return res.status(404).json({message:'Report not found'});const out=report.toObject();const a=out.analysis;if(a?.engineVersion&&!a.primaryCondition)a.primaryCondition=selectPrimaryCondition({findings:a.possibleConditions||[],measurements:a.measurements||[],insufficient:Boolean(a.insufficientInformation)});out.analysis=withPatientName(out.analysis,out.extractedText);res.json(out)}catch(e){next(e)}}
export async function downloadReportFile(req,res,next){try{const report=await Report.findOne({_id:req.params.id,user:req.user._id}).select('fileName originalName mimeType fileDeleted fileExpiredAt');if(!report)return res.status(404).json({message:'Report not found'});const expiredMessage='Original file expired under retention policy';if(report.fileDeleted)return res.status(404).json({message:expiredMessage});let target;try{target=resolveUploadPath(uploadsDirectory,report.fileName)}catch{return res.status(404).json({message:'Report file not found'})}try{await fs.access(target)}catch(error){return res.status(404).json({message:report.fileExpiredAt?expiredMessage:'Report file not found'})}res.set('Cache-Control','private, no-store');res.set('X-Content-Type-Options','nosniff');if(report.mimeType)res.type(report.mimeType);res.download(target,report.originalName||'medical-report',error=>{if(error&&!res.headersSent){if(error.code==='ENOENT')return res.status(404).json({message:report.fileExpiredAt?expiredMessage:'Report file not found'});next(error)}})}catch(error){next(error)}}
export async function saveReport(req,res,next){try{const report=await Report.findOne({_id:req.params.id,user:req.user._id});if(!report)return res.status(404).json({message:'Report not found'});if(report.status!=='saved'){report.status='saved';report.savedAt=new Date();await report.save()}res.json({message:'Report saved',report})}catch(e){next(e)}}
export async function deleteReport(req,res,next){try{const report=await Report.findOneAndDelete({_id:req.params.id,user:req.user._id});if(!report)return res.status(404).json({message:'Report not found'});await removeStoredFile(report.fileName);res.json({message:'Report deleted'})}catch(e){next(e)}}
