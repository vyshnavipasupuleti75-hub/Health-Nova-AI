import ResearchPredictionForm from './ResearchPredictionForm';
import { predictBreastCancer, WDBC_MEASURE_FIELDS, WDBC_STATISTIC_FIELDS } from '../../services/researchPredictions';

const MEASURE_LABELS = {
  radius: 'Radius', texture: 'Texture', perimeter: 'Perimeter', area: 'Area', smoothness: 'Smoothness',
  compactness: 'Compactness', concavity: 'Concavity', concave_points: 'Concave points', symmetry: 'Symmetry', fractal_dimension: 'Fractal dimension',
};
const STAT_LABELS = { mean: 'Mean', se: 'Standard error', worst: 'Worst value' };
const groups = WDBC_MEASURE_FIELDS.map((measure) => ({
  title: MEASURE_LABELS[measure],
  description: `Enter the ${measure.replaceAll('_', ' ')} measurements from the structured WDBC feature set. These are numeric tabular features, not image inputs.`,
  fields: WDBC_STATISTIC_FIELDS.map((stat) => ({
    name: `${measure}_${stat}`,
    label: `${STAT_LABELS[stat]} (${MEASURE_LABELS[measure].toLowerCase()})`,
    min: 0,
    description: 'Required non-negative numeric measurement.',
  })),
}));
const initialValues = Object.fromEntries(groups.flatMap((group) => group.fields.map((field) => [field.name, ''])));

export default function BreastCancerResearchPrediction() {
  return <ResearchPredictionForm dataset="breast-cancer" title="Breast Cancer Research Prediction" subtitle="Enter all 30 numeric measurements from the Breast Cancer Wisconsin Diagnostic dataset." groups={groups} initialValues={initialValues} predict={predictBreastCancer} />;
}
