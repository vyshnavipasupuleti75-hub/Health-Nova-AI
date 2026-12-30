// Report analysis pipeline:
//   file validation -> text/OCR extraction -> structured values -> reference-range evaluation
//   -> rule-based possible findings -> Gemini educational explanation (validated) -> result
// Every number shown to the user comes from the uploaded report. Nothing here is hardcoded per
// disease, and a report without readable values returns "Insufficient information".
import { extractReportText } from './reportExtraction.js';
import { parseReportText, parsePatientDetails, hasLabAlert } from './labParser.js';
import { evaluateMeasurement, deriveFindings, describeMeasurement } from './clinicalRules.js';
import { predictLiver } from './mlClient.js';
import { selectPrimaryCondition } from './primaryCondition.js';
import { enrichFindings } from './evidenceContext.js';
import { UNVALIDATED_NOTICE } from './clinicalThresholds.js';
import { generateReportExplanation, isGeminiEnabled, transcribeReportWithGemini } from './reportAI.js';
import { routeDocument } from './documentRouter.js';
import { parsePathologyText } from './pathologyParser.js';
import { predictResearch } from './researchPredictionClient.js';

export const ANALYSIS_ENGINE_VERSION = '2.0.0';
export const INSUFFICIENT_MESSAGE = 'Insufficient information for a reliable interpretation.';
export const NORMAL_MESSAGE = 'Based on the available values, no major abnormality was identified.';
const DISCLAIMER = 'This is an AI-assisted educational interpretation, not a medical diagnosis. Findings are possibilities based only on the values in this report and must be reviewed by a qualified healthcare professional.';
const PATHOLOGY_DISCLAIMER = 'Educational and research review only; these extracted findings are not a diagnosis and require confirmation by a qualified clinician or pathologist.';
const WDBC_NOTICE = 'The WDBC breast-cancer research model requires all 30 numeric fine-needle-aspirate (FNA) morphometry features (radius, texture, perimeter, area, smoothness, and related measures). Standard IHC or histopathology findings do not provide those features, so the model was not run.';

const SEVERITY_WEIGHT = { critical: 40, marked: 20, moderate: 10, mild: 4 };
const CATEGORY_LABEL = { blood: 'Blood count', metabolic: 'Diabetes & metabolism', cardiovascular: 'Heart & lipids', kidney: 'Kidney', liver: 'Liver', thyroid: 'Thyroid', electrolytes: 'Electrolytes', nutrition: 'Vitamins & iron', inflammation: 'Inflammation', coagulation: 'Clotting', 'tumour-marker': 'Tumour markers', urine: 'Urine', infection: 'Infection tests', vitals: 'Vital signs' };

function inferReportType(evaluated, fileType) {
  const categories = new Set(evaluated.map((e) => e.category));
  const parts = Object.entries(CATEGORY_LABEL).filter(([key]) => categories.has(key)).map(([, label]) => label);
  if (!parts.length) return fileType === 'application/pdf' ? 'PDF report' : 'Image report';
  return parts.length > 3 ? `Multi-panel report (${parts.slice(0, 3).join(', ')} +${parts.length - 3})` : parts.join(', ');
}

function pathologySummary(fields, wdbcResult = null) {
  const profile = fields.filter((item) => !item.key.startsWith('wdbc_')).map((item) => `${item.name}: ${item.valueText}`).join('; ');
  const modelNote = wdbcResult
    ? wdbcResult.status === 'ok' ? ` A WDBC research model response was returned (model ${wdbcResult.modelVersion}); it is not a diagnosis and needs clinician review.` : ` WDBC research model status: ${wdbcResult.status}.`
    : ` ${WDBC_NOTICE}`;
  return `${profile ? `The report lists these pathology findings: ${profile}.` : 'No supported pathology or IHC fields could be extracted from this report.'} These are findings transcribed from the document, not a diagnosis; interpretation depends on the complete pathology report and clinical context.${modelNote} ${PATHOLOGY_DISCLAIMER}`;
}

async function analyzePathologyReport({ text, extraction, routing, parsed, requestId, aiDeps, externalDataConsent, mlOptions }) {
  const patient = parsePatientDetails(parsed.normalizedText);
  const findings = parsed.fields.map((item) => ({ ...item, patient }));
  const fields = findings.map(({ patient: _patient, ...item }) => item);
  let wdbcPrediction = { status: 'not-run', reason: WDBC_NOTICE };
  if (parsed.wdbcFeatures) {
    wdbcPrediction = await predictResearch({
      dataset: 'breast-cancer', features: parsed.wdbcFeatures,
      env: mlOptions.env || process.env, fetchImpl: mlOptions.fetchImpl || fetch,
    });
  }
  const ruleBasedSummary = pathologySummary(fields, parsed.wdbcFeatures ? wdbcPrediction : null);
  const evaluated = fields.map((item) => ({
    key: item.key, name: item.name, label: item.label, value: item.value, valueText: item.valueText,
    unit: item.unit, unitNormalised: item.unit.toLowerCase(), status: 'info', canonicalValue: null, canonicalUnit: null,
  }));
  let ai = { used: false, outcome: 'disabled', failure: externalDataConsent ? 'disabled' : 'consent-required', reason: externalDataConsent ? 'AI explanation is not enabled on this server' : 'External AI processing was not enabled because consent was not provided.' };
  ai = await generateReportExplanation({
    patient, evaluated, findings: [], reportType: 'Pathology and IHC report', mlPrediction: null,
    pathologyContext: { fields, rawText: text },
  }, requestId, { ...aiDeps, externalDataConsent });
  const aiFooter = `${parsed.wdbcFeatures ? '' : ` ${WDBC_NOTICE}`} ${PATHOLOGY_DISCLAIMER}`;
  const summary = ai.used ? `${ai.summary}${aiFooter}` : ruleBasedSummary;
  const doctorExplanation = ai.used ? `${ai.doctorExplanation}${aiFooter}` : ruleBasedSummary;
  const warnings = [...(extraction.warnings || [])];
  if (String(extraction.method).includes('ocr')) warnings.push('Pathology values were read from an image by text recognition. Check every extracted field against the original report.');
  if (!parsed.wdbcFeatures) warnings.push(WDBC_NOTICE);
  const measurements = fields.map((item) => ({ ...item, reviewReasons: [] }));
  const analysis = {
    engineVersion: ANALYSIS_ENGINE_VERSION, reportDate: new Date().toISOString(), reportType: 'Pathology / IHC report', routing,
    insufficientInformation: false, summary, doctorExplanation, ruleBasedSummary,
    aiExplanation: ai.used
      ? { used: true, outcome: ai.outcome, provider: ai.provider, model: ai.model, keyPoints: ai.keyPoints, questionsForDoctor: ai.questionsForDoctor, recovered: Boolean(ai.recovered), finishReason: ai.finishReason, attempts: ai.attempts }
      : { used: false, outcome: ai.outcome, failure: ai.failure, reason: ai.reason, finishReason: ai.finishReason, attempts: ai.attempts },
    prediction: parsed.wdbcFeatures ? `WDBC research model: ${wdbcPrediction.status}` : 'Pathology findings extracted',
    mlPrediction: { status: 'out-of-scope', message: 'Numeric laboratory disease models were not run on qualitative pathology findings.' },
    researchPrediction: wdbcPrediction, riskLevel: 'Unknown', riskScore: null, riskBasis: 'not-assessed', riskNote: PATHOLOGY_DISCLAIMER,
    paediatricNotInterpreted: false, labAlerts: [], unrecognisedResults: [], score: null, patient, possibleConditions: [], primaryCondition: null,
    urgentFindings: [], measurements, pathologyFindings: fields, reviewCount: 0,
    keyFindings: fields.map((item) => `${item.name}: ${item.valueText}`),
    observations: [`${fields.length} pathology finding${fields.length === 1 ? '' : 's'} extracted (${extraction.method})`],
    abnormalValues: [], risks: [], recommendations: ['Review the complete report with a qualified clinician or pathologist.'],
    lifestyleSuggestions: [], exerciseSuggestions: [], sleepSuggestions: [], hydrationSuggestions: [], stressSuggestions: [], medicineSuggestions: [],
    dietPlan: { avoid: [], eatMore: [] },
    medicalRecommendations: { consultation: 'A qualified clinician or pathologist should confirm and interpret these findings in clinical context.', additionalTests: [], monitoring: [], prevention: [] },
    metrics: [], vitals: [], trend: [], extraction: { method: extraction.method, fileType: extraction.fileType, pages: extraction.pages, pagesProcessed: extraction.pagesProcessed ?? extraction.pages, partial: Boolean(extraction.partial), imageOrientation: extraction.imageOrientation ?? null, characters: text.length, ocrConfidence: extraction.ocrConfidence, valuesFound: fields.length, externalDataConsent: externalDataConsent === true },
    warnings: unique(warnings), limitations: [PATHOLOGY_DISCLAIMER, WDBC_NOTICE], disclaimer: PATHOLOGY_DISCLAIMER,
  };
  return { analysis, extractedText: text, extraction: analysis.extraction, aiPrompt: ai.prompt || null };
}

// Why a value should be checked against the original report. Uncertain readings are marked here, never silently settled.
export function reviewReasonsFor(e, conflictKeys = new Set(), method = '') {
  const reasons = [];
  if (e.unitAssumed) reasons.push({ code: 'unit-assumed', message: e.unitAmbiguous ? 'No unit was printed and this test is reported on more than one scale, so the unit was assumed. It is not classified against a built-in range and no critical limit is applied.' : 'No unit was printed, so the most likely unit was assumed.' });
  if (e.unitMismatch) reasons.push({ code: 'unit-mismatch', message: 'The printed unit does not belong to this test, so the value was not converted or classified. Check the original report.' });
  if (e.rangeAmbiguous) reasons.push({ code: 'multiple-ranges', message: `The report prints more than one reference range (${e.rangeAmbiguous.candidates.map((c) => (c.applies ? `${c.applies}: ${c.text}` : c.text)).join('; ')}) and the patient's details do not identify which applies.` });
  if (e.status === 'implausible') reasons.push({ code: 'implausible-value', message: 'The value looks implausible (possible reading error) and was not interpreted.' });
  if (e.flagConflict) reasons.push({ code: 'flag-range-conflict', message: 'The report’s own High/Low mark disagrees with its printed range.' });
  if (conflictKeys.has(e.key)) reasons.push({ code: 'conflicting-duplicate', message: 'The report prints this test more than once with different results.' });
  if (e.ambiguousNumber) reasons.push({ code: 'ambiguous-number', message: 'The number could be read two ways (thousands separator or decimal comma).' });
  if (e.rangeIgnored) reasons.push({ code: 'printed-range-ignored', message: 'The printed range does not fit the value’s scale and was not used.' });
  if (e.labAlert) reasons.push({ code: 'lab-critical-flag', message: `The laboratory flagged this result "${(e.flags || []).join(' ')}" (a critical / extreme flag). This software does not confirm, grade or downgrade the laboratory's flag: it needs review by a doctor${e.severity === 'critical' ? '' : ', even though the software\'s own classification below is different'}.` });
  if (e.paediatricNotInterpreted) reasons.push({ code: 'paediatric-not-interpreted', message: 'The patient is under 18. This result is not interpreted under validated age-specific rules (the software only has adult rules for it).' });
  if (e.minorWithoutRange) reasons.push({ code: 'no-paediatric-range', message: 'No range was printed and adult ranges are not applied to children.' });
  if (String(method).includes('ocr')) reasons.push({ code: 'read-by-ocr', message: 'Read from an image by text recognition; verify against the original.' });
  return reasons;
}

function unique(items) {
  return [...new Set(items.filter(Boolean))];
}

function suggestionsFor(categories, findings, insufficient) {
  const has = (...names) => names.some((n) => categories.has(n));
  const ids = new Set(findings.map((f) => f.id));
  const lifestyle = ['Keep a record of your symptoms, medicines, and supplements to share with your doctor.'];
  const exercise = [];
  const diet = { breakfast: 'A balanced breakfast with whole grains, fruit, and a protein source', lunch: 'Vegetables, whole grains, and a lean protein', dinner: 'A lighter balanced meal with vegetables', snacks: 'Fruit, unsalted nuts, or yoghurt', avoid: ['Sugary drinks', 'Highly processed, salty packaged foods'], eatMore: ['Vegetables', 'Whole grains', 'Fibre-rich foods'], water: 'Drink to thirst; follow your doctor’s advice if fluids are restricted', protein: 'Individual needs vary; ask a doctor or dietitian', calories: 'Individual needs vary by age, size, and activity' };
  if (has('metabolic') || ids.has('dyslipidemia')) {
    lifestyle.push('Regular physical activity and gradual weight management can improve blood sugar and lipid levels.');
    diet.avoid.push('Refined sugar and white-flour snacks', 'Fried and fatty fast food');
    diet.eatMore.push('Legumes and pulses', 'Oats and other soluble fibre');
    exercise.push('Aim for about 150 minutes of moderate activity per week if your doctor says it is safe.');
  }
  if (ids.has('liver-enzymes') || ids.has('bilirubin')) {
    lifestyle.push('Avoid alcohol until you have discussed these liver results with a doctor.');
  }
  if (ids.has('kidney-function') || ids.has('proteinuria')) {
    lifestyle.push('Do not change your fluid, salt, or protein intake drastically without advice from a doctor — kidney needs are individual.');
    diet.water = 'Ask your doctor how much fluid is right for you';
    diet.protein = 'Ask your doctor — protein needs change with kidney function';
  }
  if (ids.has('anemia') || ids.has('iron-low')) diet.eatMore.push('Iron-rich foods such as leafy greens, legumes, and lean meat or fish');
  if (ids.has('uric-acid')) diet.avoid.push('Excess red meat, organ meat, and sugary drinks');
  if (ids.has('bp-high')) diet.avoid.push('High-salt foods such as pickles, chips, and processed meats');
  if (!exercise.length) exercise.push('Regular moderate activity, such as brisk walking, if medically suitable.');
  exercise.push('Stop and seek medical advice for chest pain, faintness, or unusual breathlessness.');
  if (findings.some((f) => f.urgency === 'urgent')) {
    exercise.length = 0;
    exercise.push('Avoid strenuous activity until a doctor has reviewed the urgent findings in this report.');
  }
  return {
    lifestyleSuggestions: unique(lifestyle),
    exerciseSuggestions: unique(exercise),
    sleepSuggestions: ['Aim for 7–9 hours of regular sleep.'],
    hydrationSuggestions: [diet.water],
    stressSuggestions: ['Breathing exercises, social support, and relaxation breaks can help manage stress.'],
    medicineSuggestions: ['Do not start, stop, or change any medicine or supplement based on this analysis. Discuss any changes with your doctor or pharmacist.'],
    dietPlan: insufficient ? { ...diet, avoid: [], eatMore: [] } : { ...diet, avoid: unique(diet.avoid), eatMore: unique(diet.eatMore) },
  };
}

const PAEDIATRIC_SUMMARY = 'This patient is under 18, so this report has not been interpreted under validated age-specific rules: adult-only rules were not applied, and no conditions, urgency or risk level are given.';

// Fixed sentences that always accompany the summary (rule-based or AI), because they state facts the AI must not be able to leave out.
function fixedNotices({ labAlerts = [], unrecognisedFlagged = [], paediatric = false }) {
  const alertNote = labAlerts.length ? ` ${labAlerts.length === 1 ? '1 result carries' : `${labAlerts.length} results carry`} a laboratory critical or extreme flag (${labAlerts.slice(0, 3).map((a) => `${a.name} ${a.flags.join(' ')}`).join('; ')}). This software does not confirm or downgrade the laboratory's flag and has not assessed how urgent it is; please have it reviewed by a doctor.` : '';
  const unrecognisedNote = unrecognisedFlagged.length ? ` ${unrecognisedFlagged.length === 1 ? '1 flagged result' : `${unrecognisedFlagged.length} flagged results`} could not be matched to a known test and ${unrecognisedFlagged.length === 1 ? 'was' : 'were'} not interpreted; check ${unrecognisedFlagged.length === 1 ? 'it' : 'them'} in the original report.` : '';
  return { prefix: paediatric ? `${PAEDIATRIC_SUMMARY} ` : '', suffix: `${alertNote}${unrecognisedNote}` };
}

function buildRuleSummary({ evaluated, judged, abnormal, findings, insufficient, urgent, labAlerts = [], unrecognisedFlagged = [], paediatric = false }) {
  const base = buildBaseRuleSummary({ evaluated, judged, abnormal, findings, insufficient, urgent, noReassurance: labAlerts.length > 0 || unrecognisedFlagged.length > 0 || paediatric });
  const { prefix, suffix } = fixedNotices({ labAlerts, unrecognisedFlagged, paediatric });
  return { summary: `${prefix}${base.summary}${suffix}`, doctorExplanation: base.doctorExplanation };
}

function buildBaseRuleSummary({ evaluated, judged, abnormal, findings, insufficient, urgent, noReassurance = false }) {
  // Values that were read but could not be classified (several ranges that could not be chosen between, a missing or mismatched unit,
  // no usable range). The text must say so: it must not read as reassurance, and must not say nothing could be read.
  const unclassified = evaluated.filter((e) => e.status === 'unknown');
  const n = unclassified.length;
  const unclassifiedNote = n ? ` ${n} value${n === 1 ? '' : 's'} could not be classified and ${n === 1 ? 'was' : 'were'} not assessed; please check ${n === 1 ? 'it' : 'them'} against your original report.` : '';
  if (insufficient && n) {
    return {
      summary: `${INSUFFICIENT_MESSAGE}${unclassifiedNote} No condition has been suggested.`,
      doctorExplanation: 'Values were read from this file, but none could be classified (see the note beside each value), so nothing has been interpreted. Check them against the original report and discuss the report with a doctor.',
    };
  }
  if (insufficient) {
    return {
      summary: `${INSUFFICIENT_MESSAGE} No measurable laboratory values or vital signs could be read from this file, so no condition has been suggested.`,
      doctorExplanation: 'The analysis only uses values that are actually printed on the report. Try uploading a clearer image or the original PDF from the laboratory, and discuss the report with a doctor.',
    };
  }
  if (!abnormal.length && findings.length) {
    // No value is outside its printed range, yet this software's own rules raised findings (for example adult vital-sign limits): say both.
    const titles = findings.map((f) => f.condition || f.title);
    return {
      summary: `${judged.length} value${judged.length === 1 ? ' was' : 's were'} checked; none is outside the printed reference range, but this software's own rules raised: ${titles.slice(0, 4).join('; ')}.${urgent ? ' Some findings may need urgent medical attention.' : ''} These are possibilities based on the report values, not a diagnosis.${unclassifiedNote}`,
      doctorExplanation: findings.slice(0, 4).map((f) => `${f.title}: ${f.explanation}`).join(' '),
    };
  }
  if (!abnormal.length && noReassurance) {
    // A laboratory flag, an unreadable flagged result or an under-18 patient: this software must not call the report normal.
    return {
      summary: `${judged.length} value${judged.length === 1 ? ' was' : 's were'} compared with the reference ranges printed on the report and none is outside them, but this does not make the report reassuring (see the notes). Only the tests in this report were assessed.${unclassifiedNote}`,
      doctorExplanation: `This software has not decided that these results are normal.${n ? ' Values that could not be classified need checking against your original report.' : ''} Please review the report with a doctor.`,
    };
  }
  if (!abnormal.length) {
    return {
      summary: `${NORMAL_MESSAGE} ${judged.length} value${judged.length === 1 ? ' was' : 's were'} checked against reference ranges. This does not rule out every medical condition — only the tests in this report were assessed.${unclassifiedNote}`,
      doctorExplanation: `All interpretable values are within their reference ranges.${n ? ' Values that could not be classified need checking against your original report.' : ''} Continue routine check-ups as advised by your doctor, and seek advice for any symptoms regardless of these results.`,
    };
  }
  // A laboratory abnormality is named by what it is ("Low platelet count"), not by a generic "(cause not determined)" label.
  const titles = findings.map((f) => (f.classification === 'laboratory-abnormality' ? f.title : f.condition || f.title));
  return {
    summary: `${evaluated.length} values were read from this report; ${abnormal.length} ${abnormal.length === 1 ? 'is' : 'are'} outside the reference range.${titles.length ? ` Possible findings: ${titles.slice(0, 4).join('; ')}${titles.length > 4 ? `; and ${titles.length - 4} more` : ''}.` : ''}${urgent ? ' Some findings may need urgent medical attention.' : ''} These are possibilities based on the report values, not a diagnosis.${unclassifiedNote}`,
    doctorExplanation: findings.length
      ? findings.slice(0, 4).map((f) => `${f.title}: ${f.explanation}`).join(' ')
      : 'Some values are outside the reference range but do not form a recognised pattern on their own. Discuss them with a doctor, who can interpret them with your symptoms and history.',
  };
}

export async function analyzeReport({ buffer, mimeType, originalName, requestId = 'report', previousScores = [], mlOptions = {}, aiDeps = {}, preExtracted = null, externalDataConsent = false }) {
  // 1-2. Validate and extract text
  const extraction = preExtracted || await extractReportText(buffer, { mimeType, originalName });
  let text = extraction.text;
  let method = extraction.method;
  const warnings = [...extraction.warnings];

  // 3. Structured values
  const initiallyParsed = parseReportText(text);
  const routing = routeDocument({ fileType: extraction.fileType || mimeType, text, measurementCount: initiallyParsed.measurements.length });
  if (routing.category === 'pathology' && routing.supported) {
    return analyzePathologyReport({ text, extraction, routing, parsed: parsePathologyText(text), requestId, aiDeps, externalDataConsent, mlOptions });
  }
  let parsed = routing.supported ? initiallyParsed : parseReportText('');

  // Fallback: scanned PDF / unreadable photo -> Gemini transcription, then the same parser.
  if (routing.supported && parsed.measurements.length === 0 && (extraction.method !== 'pdf-text') && externalDataConsent === true && isGeminiEnabled()) {
    const transcript = await transcribeReportWithGemini(buffer, extraction.fileType || mimeType, requestId, { ...aiDeps, externalDataConsent: true });
    if (transcript) {
      const transcribed = parseReportText(transcript);
      if (transcribed.measurements.length) {
        parsed = transcribed;
        text = `${text}\n\n--- AI transcription (Gemini) ---\n${transcript}`;
        method = `${method}+gemini-transcription`;
        warnings.push('Values were transcribed from the image by AI. Check each value against your original report.');
      }
    }
  }

  // 4. Reference-range evaluation
  const { patient } = parsed;
  const evaluated = parsed.measurements.map((m) => evaluateMeasurement(m, patient));
  const implausible = evaluated.filter((e) => e.status === 'implausible');
  const judged = evaluated.filter((e) => ['normal', 'high', 'low', 'abnormal'].includes(e.status));
  const abnormal = judged.filter((e) => e.status !== 'normal');
  const insufficient = judged.length === 0;
  if (implausible.length) warnings.push(`Some values look implausible and were not interpreted (possible reading error): ${implausible.map((e) => `${e.name} ${e.valueText}${e.unit ? ` ${e.unit}` : ''}`).join(', ')}.`);
  if (evaluated.some((e) => e.rangeUsed?.source === 'default-adult')) warnings.push('Some values had no reference range printed on the report; typical adult ranges were used for those and are marked in the table.');
  const conflictKeys = new Set((parsed.conflicts || []).map((c) => c.key));
  if (String(method).includes('ocr')) warnings.push('These values were read from an image by text recognition, which can misread digits or decimal points. Please check each value against your original report.');
  for (const e of evaluated.filter((x) => x.ambiguousNumber)) warnings.push(`${e.name}: "${e.valueText}" could be read two ways (thousands separator or decimal comma). It was read as ${e.value}; please check the original.`);
  for (const e of evaluated.filter((x) => x.rangeIgnored)) warnings.push(`${e.name}: the printed reference range does not fit this value’s scale, so it was not used. Please check the original.`);
  if (parsed.unrecognised?.length) warnings.push(`${parsed.unrecognised.length} line${parsed.unrecognised.length === 1 ? '' : 's'} in the report look like test results but could not be matched to a known test, so ${parsed.unrecognised.length === 1 ? 'it was' : 'they were'} not interpreted (e.g. "${parsed.unrecognised[0].slice(0, 40)}"). Please check the original report.`);
  for (const c of parsed.conflicts || []) warnings.push(`${c.name} appears more than once with different results (${c.kept} and ${c.other}). The first was used; please check the original report.`);
  for (const e of evaluated.filter((x) => x.flagConflict)) warnings.push(`${e.name}: the report marks this value "${e.flagConflict.flagged === 'high' ? 'High' : 'Low'}" but it is ${e.flagConflict.computed === 'normal' ? 'within' : 'outside'} the printed reference range. The printed range was used; please check the original report.`);
  const paediatric = patient.age != null && patient.age < 18;
  const ageMissing = patient.age == null && evaluated.length > 0;
  if (ageMissing) warnings.push('No age was found on this report, so the adult-only rules and typical adult ranges were applied. Adult rules do not apply to a child: if the patient is under 18, these results have not been interpreted under age-specific rules.');
  const labAlerts = evaluated.filter((e) => e.labAlert).map((e) => ({ key: e.key, name: e.name, valueText: e.valueText, unit: e.unit || '', flags: e.flags || [], flagsPrinted: e.flagsPrinted || [], appStatus: e.status, appSeverity: e.severity, notRatedCritical: e.severity !== 'critical' }));
  const unrecognisedResults = parsed.unrecognisedResults || [];
  const unrecognisedFlagged = unrecognisedResults.filter((u) => u.flags.length);
  if (labAlerts.length) warnings.push(`${labAlerts.length} result${labAlerts.length === 1 ? ' carries' : 's carry'} a laboratory critical or extreme flag (${labAlerts.map((a) => `${a.name} ${a.valueText} ${a.flags.join(' ')}`).join('; ')}). The laboratory's flag is shown as printed; this software does not confirm, grade or downgrade it. Please have it reviewed by a doctor.`);
  for (const u of unrecognisedFlagged) warnings.push(`A result with a laboratory flag (${u.flags.join(' ')}) could not be matched to a known test and was not interpreted: "${u.text.slice(0, 80)}"${u.labAlert ? '. The flag is a critical / extreme flag, so please have it reviewed by a doctor' : '. Please check the original report'}.`);
  if (paediatric) warnings.push(`The patient is under 18 (age ${patient.age}). This report has not been interpreted under validated age-specific rules: the adult-only rules in this software were not applied, so no conditions, urgency or risk level are given. Values are compared only with the report's own printed reference ranges.`);
  if (evaluated.some((e) => e.minorWithoutRange)) warnings.push(`The patient is under 18 (age ${patient.age}). Adult reference ranges were not applied to values without a printed range, so those values are not classified. Paediatric ranges depend on exact age.`);
  if (evaluated.some((e) => e.unitAssumed)) warnings.push('Some values had no unit printed; the most likely unit was assumed and is marked in the table. A value whose test is reported on more than one scale is not classified against a built-in range, and no critical limit is applied to it.');
  for (const e of evaluated.filter((x) => x.unitMismatch)) warnings.push(`${e.name}: the printed unit "${e.unit}" does not belong to this test, so the value was not converted or classified. Please check the original report.`);
  for (const e of evaluated.filter((x) => x.rangeAmbiguous)) warnings.push(`${e.name}: the report prints more than one reference range (${e.rangeAmbiguous.candidates.map((c) => (c.applies ? `${c.applies}: ${c.text}` : c.text)).join('; ')}) and the patient's sex or age on the report does not identify which one applies, so ${e.status === 'unknown' ? 'this value was not classified' : "only the report's own High/Low mark was used"}. Please check the original report.`);

  // 5. Possible findings
  const findings = insufficient || paediatric ? [] : enrichFindings(deriveFindings(evaluated, patient), evaluated);
  const urgentFindings = findings.filter((f) => f.urgency === 'urgent');
  const categoryNames = { pathology: 'Pathology report', radiology: 'Radiology report', screening: 'Screening report', 'symptom-history': 'Symptom or clinical history', unknown: 'Unclassified document' };
  const reportType = routing.supported ? inferReportType(evaluated, extraction.fileType) : categoryNames[routing.category];

  // 6. AI educational explanation
  const notices = fixedNotices({ labAlerts, unrecognisedFlagged, paediatric });
  const ruleText = buildRuleSummary({ evaluated, judged, abnormal, findings, insufficient, urgent: urgentFindings.length > 0, labAlerts, unrecognisedFlagged, paediatric });
  // Experimental ML screening for supported (liver panel) reports. Never throws; failures become a status.
  const mlPrediction = !routing.supported ? { status: 'out-of-scope', message: routing.message }
    : insufficient ? { status: 'out-of-scope', message: 'No readable values, so no model estimate was attempted.' }
      : await predictLiver({ evaluated, patient, ...mlOptions });
  const ai = !routing.supported
    ? { used: false, outcome: 'unsupported-input', reason: routing.message }
    : insufficient
    ? { used: false, reason: 'Not requested: no values to explain' }
    : await generateReportExplanation({ patient, evaluated, findings, reportType, mlPrediction, unreadFlagged: unrecognisedFlagged.length > 0 }, requestId, { ...aiDeps, externalDataConsent });

  // Scores derived only from this report's values
  const score = judged.length ? Math.round(((judged.length - abnormal.length) / judged.length) * 100) : null;
  // An abnormality index from invented weights, not a validated risk score or a probability. Under 18 the adult weights are not applied at all.
  const riskScore = insufficient || paediatric ? null : Math.min(100, abnormal.reduce((sum, e) => sum + (SEVERITY_WEIGHT[e.severity] || 4), 0) + urgentFindings.length * 20);
  const flagBlocksLow = labAlerts.length > 0 || unrecognisedFlagged.length > 0;
  const riskLevel = insufficient || paediatric ? 'Unknown'
    : urgentFindings.length || abnormal.some((e) => e.severity === 'critical') ? 'High'
      : findings.some((f) => f.urgency === 'soon' || f.evidenceLevel !== 'limited') || abnormal.some((e) => ['marked', 'moderate'].includes(e.severity)) ? 'Medium'
        : flagBlocksLow ? 'Unknown' : 'Low'; // a "Low" level is never shown beside a laboratory flag
  const primaryCondition = selectPrimaryCondition({ findings, insufficient, paediatric, flagged: flagBlocksLow, measurements: evaluated.map((e) => ({ key: e.key, name: e.name, label: e.label, valueText: e.valueText, unit: e.unit || '', referenceRange: e.rangeUsed?.text || null, status: e.status, severity: e.severity })) });
  // The headline finding is the same one the Medical Summary leads with, so the stat card and the summary never disagree.
  const lead = primaryCondition.name || primaryCondition.headline;
  const prediction = insufficient ? 'Insufficient information'
    : lead ? `${lead}${findings.length > 1 && primaryCondition.status === 'determined' ? ` (+${findings.length - 1} more)` : ''}`
      : abnormal.length ? `${abnormal.length} value${abnormal.length > 1 ? 's' : ''} outside range`
        : paediatric ? 'Not interpreted (under 18)'
          : flagBlocksLow ? 'Laboratory-flagged result: not assessed by this software'
            : 'No major abnormality identified';

  const categories = new Set(abnormal.map((e) => e.category));
  const suggestions = suggestionsFor(categories, findings, insufficient);
  const nextSteps = unique(findings.flatMap((f) => f.nextSteps));
  const limitations = unique([
    'This analysis is a software estimate and is not clinically validated. Results within the listed reference ranges do not rule out disease or replace clinical assessment.',
    'Only the tests printed in this report were assessed; conditions that these tests do not measure cannot be ruled in or out.',
    'Reference ranges depend on the laboratory, age, sex, pregnancy, and testing method. The report’s own ranges were used wherever they were printed.',
    judged.length > 0 && judged.length < 4 ? 'Very few values were available, so the interpretation is limited.' : null,
    'Symptoms, medical history, and medicines are not known to this system and can change the meaning of results.',
    urgentFindings.length > 0 || abnormal.some((e) => e.severity === 'critical') ? UNVALIDATED_NOTICE : null,
    ageMissing ? 'No age was found on this report, so adult-only rules and ranges were applied. They do not apply to a child, and this software cannot tell whether the patient is under 18.' : null,
    paediatric ? 'The patient is under 18. The rules, severity limits and risk calculation in this software are adult-only and have not been validated for children, so none was applied. Paediatric results need age-specific ranges and a doctor.' : null,
    labAlerts.length || unrecognisedFlagged.some((u) => u.labAlert) ? 'A laboratory critical or extreme flag is a fact printed by the laboratory. This software does not decide what it means, and its own classification never overrides it.' : null,
  ]);

  const analysis = {
    engineVersion: ANALYSIS_ENGINE_VERSION,
    reportDate: new Date().toISOString(),
    reportType,
    routing,
    insufficientInformation: insufficient,
    summary: ai.used ? `${notices.prefix}${ai.summary}${notices.suffix}` : ruleText.summary,
    doctorExplanation: ai.used ? ai.doctorExplanation : ruleText.doctorExplanation,
    ruleBasedSummary: ruleText.summary,
    aiExplanation: ai.used
      ? { used: true, outcome: ai.outcome, provider: ai.provider, model: ai.model, keyPoints: ai.keyPoints, questionsForDoctor: ai.questionsForDoctor, recovered: Boolean(ai.recovered), finishReason: ai.finishReason, attempts: ai.attempts }
      : { used: false, outcome: ai.outcome, failure: ai.failure, reason: ai.reason, finishReason: ai.finishReason, attempts: ai.attempts },
    prediction,
    mlPrediction,
    riskLevel,
    riskScore,
    // The risk level and abnormality index come from fixed weights chosen by the developers. They are not validated, not a probability and not a diagnosis.
    riskBasis: 'unvalidated-software-calculation',
    riskNote: `The risk level and abnormality index are an unvalidated software calculation built from fixed weights on how far values are outside the reference range. They are not a validated clinical risk score, not a probability of disease and not a diagnosis.${flagBlocksLow && riskLevel === 'Unknown' && !insufficient && !paediatric ? ' A "Low" level is not shown because the laboratory flagged a result that this software did not assess.' : ''}`,
    paediatricNotInterpreted: paediatric,
    labAlerts,
    unrecognisedResults,
    score,
    patient,
    possibleConditions: findings,
    primaryCondition,
    urgentFindings: urgentFindings.map((f) => ({ title: f.title, nextSteps: f.nextSteps })),
    measurements: evaluated.map((e) => ({
      key: e.key, name: e.name, label: e.label, category: e.category,
      value: e.value, valueText: e.valueText, unit: e.unit || '', comparator: e.comparator || null,
      canonicalValue: e.canonicalValue != null ? Number(e.canonicalValue.toFixed(3)) : null, canonicalUnit: e.canonicalUnit || null, unitAssumed: Boolean(e.unitAssumed),
      referenceRange: e.rangeUsed?.text || null, referenceSource: e.rangeUsed?.source || null,
      status: e.status, severity: e.severity, flags: e.flags || [], flagsPrinted: e.flagsPrinted || [], labAlert: Boolean(e.labAlert), paediatric: Boolean(e.paediatric), comment: e.comment || null, rawLine: e.rawLine,
      reviewReasons: reviewReasonsFor(e, conflictKeys, extraction.method),
    })),
    reviewCount: evaluated.filter((e) => reviewReasonsFor(e, conflictKeys, extraction.method).length).length,
    keyFindings: insufficient ? [INSUFFICIENT_MESSAGE] : abnormal.length ? abnormal.slice(0, 8).map(describeMeasurement) : paediatric ? ['Not interpreted under validated age-specific rules (patient under 18).'] : flagBlocksLow ? ['A laboratory flag is present that this software has not assessed (see the notes).'] : [NORMAL_MESSAGE],
    observations: unique([
      `${evaluated.length} value${evaluated.length === 1 ? '' : 's'} extracted (${method})`,
      judged.length ? `${judged.length - abnormal.length} of ${judged.length} interpretable values within reference range` : null,
      urgentFindings.length ? `${urgentFindings.length} finding${urgentFindings.length > 1 ? 's' : ''} may need urgent care` : null,
      ...(ai.used ? ai.keyPoints : []),
    ]),
    abnormalValues: abnormal.map((e) => ({ name: e.name, value: `${e.valueText}${e.unit ? ` ${e.unit}` : ''}`, status: e.status === 'abnormal' ? 'Positive' : e.status === 'high' ? 'High' : 'Low', severity: e.severity === 'critical' ? 'critical' : e.severity === 'marked' ? 'high' : e.severity === 'moderate' ? 'medium' : 'low', referenceRange: e.rangeUsed?.text || null })),
    risks: insufficient ? [] : [
      { name: 'Normal', value: judged.filter((e) => e.status === 'normal').length, color: '#18a984' },
      { name: 'High', value: judged.filter((e) => e.status === 'high').length, color: '#e84b4b' },
      { name: 'Low', value: judged.filter((e) => e.status === 'low').length, color: '#f2a93b' },
    ].filter((r) => r.value > 0),
    recommendations: insufficient
      ? ['Upload the original laboratory PDF or a clear, well-lit photo of the full report.', 'Discuss the report directly with a qualified doctor.']
      : unique([...(urgentFindings.length ? ['Some findings may be urgent — seek prompt medical care.'] : []), ...nextSteps, 'Discuss all out-of-range values with a qualified doctor, who can interpret them with your symptoms and history.']),
    ...suggestions,
    medicalRecommendations: {
      consultation: insufficient ? 'A doctor can interpret this report directly.' : urgentFindings.length ? 'Seek urgent medical care for the findings marked urgent.' : labAlerts.length ? 'The laboratory printed a critical or extreme flag on this report. This software has not assessed how urgent it is: please have the flagged result reviewed by a doctor and follow the instructions on your report.' : unrecognisedFlagged.length ? 'A flagged result on this report could not be read by this software and was not interpreted. Please check it in the original report and review it with a doctor.' : paediatric ? 'This patient is under 18 and the report has not been interpreted under validated age-specific rules; a doctor needs to interpret it.' : findings.some((f) => f.urgency === 'soon') ? 'Arrange a doctor’s appointment soon to review these results.' : abnormal.length ? 'Routine review with a doctor is recommended.' : 'No specific follow-up is suggested by these values; continue routine check-ups.',
      additionalTests: unique(findings.flatMap((f) => f.nextSteps.filter((s) => /test|repeat|screen|ultrasound|culture|ferritin|tsh|t4|hba1c|rna|study|studies/i.test(s)))),
      monitoring: abnormal.length ? ['Repeat out-of-range tests at the interval your doctor advises.'] : [],
      prevention: ['Keep up routine screening and vaccinations', 'Avoid tobacco and limit alcohol', 'Balanced diet and regular physical activity'],
    },
    // Each value as a percentage of its reference limit (units differ, so raw values are not comparable on one axis).
    metrics: evaluated.filter((e) => e.value != null && e.rangeUsed && (e.rangeUsed.high || e.rangeUsed.low) && e.rangeUsed.source !== 'guideline').slice(0, 12).map((e) => {
      const ref = e.status === 'low' && e.rangeUsed.low ? e.rangeUsed.low : e.rangeUsed.high || e.rangeUsed.low;
      const value = e.rangeUsed.source === 'default-adult' ? e.canonicalValue : e.value;
      return { name: e.label || e.name, value: Math.round((value / ref) * 100), normal: 100 };
    }),
    vitals: evaluated.filter((e) => e.category === 'vitals').map((e) => ({ name: e.name, value: e.key === 'blood_pressure' ? e.systolic : Number((e.canonicalValue ?? e.value).toFixed(1)), label: `${e.valueText} ${e.unit || ''}`.trim() })),
    trend: [...previousScores, ...(score != null ? [{ name: 'This report', score }] : [])],
    extraction: { method, fileType: extraction.fileType, pages: extraction.pages, pagesProcessed: extraction.pagesProcessed ?? extraction.pages, partial: Boolean(extraction.partial), imageOrientation: extraction.imageOrientation ?? null, characters: text.length, ocrConfidence: extraction.ocrConfidence, valuesFound: evaluated.length, externalDataConsent: externalDataConsent === true },
    warnings: unique(warnings),
    limitations,
    disclaimer: DISCLAIMER,
  };

  return { analysis, extractedText: text, extraction: analysis.extraction, aiPrompt: ai.prompt || null };
}
