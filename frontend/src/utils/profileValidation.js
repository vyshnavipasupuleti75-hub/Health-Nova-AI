// Field rules for the Profile form. Each validator returns true when the value is acceptable (or empty, because
// every field except the name is optional) or a short message to show under the field.
// The backend enforces the same limits (backend/services/profileValidation.js) so API clients cannot bypass them.
export const LIMITS = { name: [2, 80], age: [1, 120], height: [30, 250], weight: [2, 500], address: 300, medicalConditions: 1000, phoneDigits: [7, 15] };
export const GENDERS = ['Female', 'Male', 'Non-binary', 'Prefer not to say'];
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const blank = (v) => v === undefined || v === null || String(v).trim() === '';
const MIN_DOB = '1900-01-01';
export const todayIso = () => new Date().toISOString().slice(0, 10);

const number = (label, [min, max], unit = '', integer = false) => (v) => {
  if (blank(v)) return true;
  const n = Number(v);
  if (!Number.isFinite(n)) return `${label} must be a number.`;
  if (integer && !Number.isInteger(n)) return `${label} must be a whole number.`;
  if (n < min || n > max) return `${label} must be between ${min} and ${max}${unit ? ` ${unit}` : ''}.`;
  return true;
};
const phone = (label) => (v) => {
  if (blank(v)) return true;
  const s = String(v).trim();
  if (!/^\+?[0-9\s().-]+$/.test(s)) return `${label} can only contain digits, spaces and + ( ) - .`;
  const digits = s.replace(/\D/g, '').length;
  return digits >= LIMITS.phoneDigits[0] && digits <= LIMITS.phoneDigits[1] ? true : `${label} must have ${LIMITS.phoneDigits[0]} to ${LIMITS.phoneDigits[1]} digits.`;
};
const maxLength = (label, max) => (v) => (blank(v) || String(v).length <= max ? true : `${label} must be ${max} characters or fewer.`);

export const validators = {
  name: (v) => {
    const s = String(v ?? '').trim();
    if (!s) return 'Full name is required.';
    return s.length >= LIMITS.name[0] && s.length <= LIMITS.name[1] ? true : `Full name must be ${LIMITS.name[0]} to ${LIMITS.name[1]} characters.`;
  },
  phone: phone('Phone number'),
  emergencyContact: phone('Emergency contact'),
  age: number('Age', LIMITS.age, 'years', true),
  height: number('Height', LIMITS.height, 'cm'),
  weight: number('Weight', LIMITS.weight, 'kg'),
  dateOfBirth: (v) => {
    if (blank(v)) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) return 'Enter a valid date.';
    if (v > todayIso()) return 'Date of birth cannot be in the future.';
    return v < MIN_DOB ? 'Enter a date after 1900.' : true;
  },
  gender: (v) => (blank(v) || GENDERS.includes(v) ? true : 'Choose one of the listed options.'),
  bloodGroup: (v) => (blank(v) || BLOOD_GROUPS.includes(v) ? true : 'Choose one of the listed blood groups.'),
  address: maxLength('Address', LIMITS.address),
  medicalConditions: maxLength('Medical conditions', LIMITS.medicalConditions),
};

/** Validate a whole form object; returns { field: message } for every invalid field (empty object when valid). */
export function validateAll(values) {
  const errors = {};
  for (const [field, check] of Object.entries(validators)) {
    const result = check(values[field]);
    if (result !== true) errors[field] = result;
  }
  return errors;
}
