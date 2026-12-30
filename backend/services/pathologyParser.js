import { extractPatientName } from './patientName.js';
import { WDBC_FEATURES } from './researchPredictionClient.js';

const cleanText = (text) => String(text ?? '')
  .replace(/\$/g, '').replace(/\\times\s*/gi, 'x').replace(/\\wedge\s*/gi, '^')
  .replace(/[{}]/g, '').replace(/\t+/g, ' | ').replace(/[|]+/g, ' | ').replace(/[ ]+/g, ' ');
const statusOf = (value) => /\bpositive\b/i.test(value) ? 'positive'
  : /\bnegative\b/i.test(value) ? 'negative'
    : /\bequivocal\b/i.test(value) ? 'equivocal' : 'reported';
const uniqueByKey = (items) => [...new Map(items.map((item) => [item.key, item])).values()];

function namedLine(lines, label) {
  const line = lines.find((candidate) => label.test(candidate));
  if (!line) return null;
  const m = line.match(label);
  return line.slice(m.index + m[0].length).replace(/^\s*[:=|\-]\s*/, '').trim() || null;
}

// Pathology exports commonly put the label and value in separate pipe-delimited,
// tab-delimited, or newline-delimited cells. Match labels as complete cell prefixes
// so e.g. "ER" never matches "HER2" or prose in the surrounding clinical notes.
function labeledValue(text, label) {
  const cells = text.split(/\r?\n|\|/).map((cell) => cell.trim()).filter(Boolean);
  const expression = new RegExp(`^(?:${label})(?:\\s+(?:status|expression|score|index|result))?\\s*(?::|=)?\\s*(.*)$`, 'i');
  for (let index = 0; index < cells.length; index += 1) {
    const match = expression.exec(cells[index]);
    if (!match) continue;
    const inline = match[1].replace(/^\s*[:=|\-]\s*/, '').trim();
    if (inline) return inline;
    for (let next = index + 1; next < cells.length; next += 1) {
      if (cells[next]) return cells[next].replace(/^\s*[:=|\-]\s*/, '').trim();
    }
  }
  return null;
}

function field(key, name, valueText, { unit = '', status = 'reported', numeric = null } = {}) {
  return { key, name, label: name, value: numeric, valueText, unit, canonicalValue: null, canonicalUnit: null, referenceRange: null, referenceSource: null, status, severity: 'info', category: 'pathology', comment: 'Reported qualitative pathology finding. Confirm the result and its significance with a qualified clinician or pathologist.', rawLine: valueText };
}

function parseWdbcFeatures(lines) {
  const found = {};
  const measures = ['radius', 'texture', 'perimeter', 'area', 'smoothness', 'compactness', 'concavity', 'concave_points', 'symmetry', 'fractal_dimension'];
  const stats = ['mean', 'se', 'worst'];
  for (const feature of WDBC_FEATURES) {
    const [measure, stat] = [measures.find((m) => feature.startsWith(`${m}_`)), stats.find((s) => feature.endsWith(`_${s}`))];
    const prettyMeasure = measure.replaceAll('_', '[ _-]?');
    const names = [`${measure}[ _-]?${stat}`, `${stat}[ _-]?${prettyMeasure}`];
    const re = new RegExp(`(?:^|\\b)(?:${names.join('|')})\\b\\s*[:=|]?\\s*(-?\\d+(?:\\.\\d+)?)`, 'i');
    for (const line of lines) {
      const match = re.exec(line);
      if (match) { found[feature] = Number(match[1]); break; }
    }
  }
  return Object.keys(found).length === WDBC_FEATURES.length ? found : null;
}

export function parsePathologyText(text = '') {
  const normalized = cleanText(text);
  const lines = normalized.split(/\r?\n/).map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const fields = [];
  const addLine = (key, name, matcher, options = {}) => {
    const valueText = namedLine(lines, matcher);
    if (valueText) fields.push(field(key, name, valueText, { ...options, status: options.status || statusOf(valueText) }));
  };

  for (const [key, name, aliases] of [
    ['er', 'ER (Estrogen receptor)', '(?:estrogen\\s+receptor|ER\\b)'],
    ['pr', 'PR (Progesterone receptor)', '(?:progesterone\\s+receptor|PR\\b)'],
    ['her2', 'HER2', '(?:HER\\s*-?\\s*2(?:\\s*\\/\\s*neu)?|ERBB2)'],
  ]) {
    const valueText = labeledValue(normalized, aliases);
    if (valueText) {
      const percent = valueText.match(/(\d+(?:\.\d+)?)\s*%/);
      fields.push(field(key, name, valueText, { status: statusOf(valueText), unit: percent ? '%' : '', numeric: percent ? Number(percent[1]) : null }));
    }
  }

  const ki67Value = labeledValue(normalized, '(?:Ki\\s*[- ]?\\s*67|MIB\\s*[- ]?\\s*1|proliferation\\s+index)');
  if (ki67Value) {
    const valueText = ki67Value;
    const percent = valueText.match(/(\d+(?:\.\d+)?)\s*%/);
    if (valueText) fields.push(field('ki67', 'Ki-67 proliferation index', valueText, { unit: percent ? '%' : '', numeric: percent ? Number(percent[1]) : null, status: percent && Number(percent[1]) > 20 ? 'elevated' : 'reported' }));
  }

  const sizeValue = labeledValue(normalized, '(?:tumou?r|lesion|mass)\\s*(?:size|dimensions?)');
  const size = sizeValue?.match(/\d+(?:\.\d+)?(?:\s*[x×]\s*\d+(?:\.\d+)?)*\s*(?:cm|mm)\b/i);
  if (size) fields.push(field('tumor_size', 'Tumor / lesion size', size[0].trim(), { unit: size[0].match(/cm|mm/i)[0], numeric: Number.parseFloat(size[0]), status: 'reported' }));
  addLine('grade', 'Histologic grade', /(?:histologic(?:al)?\s+grade|tumou?r\s+grade|\bgrade\b)/i);
  addLine('mitotic_count', 'Mitotic count / score', /(?:mitotic\s+(?:count|score|index)|mitoses?)/i);
  addLine('margins', 'Margins', /\bmargins?\b/i);
  const lymphNodeStatus = labeledValue(normalized, '(?:lymph\\s+nodes?|nodal\\s+status)');
  if (lymphNodeStatus) fields.push(field('lymph_nodes', 'Lymph node status', lymphNodeStatus, { status: statusOf(lymphNodeStatus) }));
  addLine('histologic_type', 'Histologic type / morphology', /(?:histologic(?:al)?\s+type|morphology|tumou?r\s+type)/i);

  const wdbcFeatures = parseWdbcFeatures(lines);
  if (wdbcFeatures) for (const [key, value] of Object.entries(wdbcFeatures)) fields.push(field(`wdbc_${key}`, key.replaceAll('_', ' '), String(value), { numeric: value }));
  return { patient: { name: extractPatientName(normalized), age: null, sex: null }, fields: uniqueByKey(fields), wdbcFeatures, normalizedText: normalized };
}
