import ResearchPredictionForm from './ResearchPredictionForm';
import { predictHeartDisease } from '../../services/researchPredictions';

const numeric = (name, label, min, max, description) => ({ name, label, min, max, description });
const categorical = (name, label, options, description, optional = false) => ({ name, label, options, description, optional });
const groups = [
  { title: 'Basic measurements', fields: [
    numeric('age', 'Age (years)', 1, 120, 'Recorded age in years.'),
    categorical('sex', 'Sex code', [['0', '0 — Female'], ['1', '1 — Male']], 'UCI source category code.'),
    numeric('trestbps', 'Resting blood pressure (mm Hg)', 50, 300, 'Resting blood pressure recorded at intake.'),
    numeric('chol', 'Serum cholesterol (mg/dL)', 50, 700, 'Serum cholesterol measurement.'),
  ] },
  { title: 'Cardiac test features', fields: [
    categorical('cp', 'Chest pain type code', [['1', '1 — Typical angina'], ['2', '2 — Atypical angina'], ['3', '3 — Non-anginal pain'], ['4', '4 — Asymptomatic']], 'Use the dataset category code.'),
    categorical('fbs', 'Fasting blood sugar > 120 mg/dL', [['0', '0 — No'], ['1', '1 — Yes']], 'UCI source binary category code.'),
    categorical('restecg', 'Resting ECG code', [['0', '0 — Normal'], ['1', '1 — ST-T abnormality'], ['2', '2 — Probable/definite LV hypertrophy']], 'UCI source category code.'),
    numeric('thalach', 'Maximum heart rate achieved', 40, 250, 'Maximum heart rate recorded in the test.'),
    categorical('exang', 'Exercise-induced angina', [['0', '0 — No'], ['1', '1 — Yes']], 'UCI source binary category code.'),
    numeric('oldpeak', 'ST depression (oldpeak)', 0, 10, 'ST depression induced by exercise relative to rest.'),
    categorical('slope', 'Peak exercise ST slope code', [['1', '1 — Upsloping'], ['2', '2 — Flat'], ['3', '3 — Downsloping']], 'UCI source category code.'),
    categorical('ca', 'Major vessels (ca)', [['0', '0'], ['1', '1'], ['2', '2'], ['3', '3']], 'Number of major vessels recorded; leave blank when unavailable.', true),
    categorical('thal', 'Thal code', [['3', '3 — Normal'], ['6', '6 — Fixed defect'], ['7', '7 — Reversible defect']], 'UCI source category code; leave blank when unavailable.', true),
  ] },
];
const initialValues = Object.fromEntries(groups.flatMap((group) => group.fields.map((field) => [field.name, ''])));

export default function HeartResearchPrediction() {
  return <ResearchPredictionForm dataset="heart" title="Heart Disease Research Prediction" subtitle="Enter the 13 structured UCI Cleveland features used by this research model." groups={groups} initialValues={initialValues} predict={predictHeartDisease} />;
}
