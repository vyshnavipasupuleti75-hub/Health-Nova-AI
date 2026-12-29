// Server-side validation for PUT /api/users/profile. Mirrors frontend/src/utils/profileValidation.js, because the
// browser checks are a convenience and must never be the only line of defence. Only fields that are present in the
// request are checked, so partial updates keep working and unrelated saved values are never touched.
const GENDERS = ['', 'Female', 'Male', 'Non-binary', 'Prefer not to say'];
const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const blank = (v) => v === undefined || v === null || String(v).trim() === '';

function numberIssue(label, v, min, max, { integer = false, unit = '' } = {}) {
  if (blank(v)) return null;
  if (typeof v === 'boolean' || (typeof v !== 'number' && typeof v !== 'string')) return `${label} must be a number.`;
  const n = Number(v);
  if (!Number.isFinite(n)) return `${label} must be a number.`;
  if (integer && !Number.isInteger(n)) return `${label} must be a whole number.`;
  return n < min || n > max ? `${label} must be between ${min} and ${max}${unit ? ` ${unit}` : ''}.` : null;
}
function phoneIssue(label, v) {
  if (blank(v)) return null;
  if (typeof v !== 'string') return `${label} must be text.`;
  if (!/^\+?[0-9\s().-]+$/.test(v.trim())) return `${label} can only contain digits, spaces and + ( ) - .`;
  const digits = v.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15 ? null : `${label} must have 7 to 15 digits.`;
}
function textIssue(label, v, max) {
  if (blank(v)) return null;
  if (typeof v !== 'string') return `${label} must be text.`;
  return v.length > max ? `${label} must be ${max} characters or fewer.` : null;
}

export function validateProfileInput(body = {}) {
  const errors = {};
  const set = (field, issue) => { if (issue) errors[field] = issue; };
  if (body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    set('name', !name ? 'Full name is required.' : name.length < 2 || name.length > 80 ? 'Full name must be 2 to 80 characters.' : null);
  }
  if (body.phone !== undefined) set('phone', phoneIssue('Phone number', body.phone));
  if (body.emergencyContact !== undefined) set('emergencyContact', phoneIssue('Emergency contact', body.emergencyContact));
  if (body.age !== undefined) set('age', numberIssue('Age', body.age, 1, 120, { integer: true, unit: 'years' }));
  if (body.height !== undefined) set('height', numberIssue('Height', body.height, 30, 250, { unit: 'cm' }));
  if (body.weight !== undefined) set('weight', numberIssue('Weight', body.weight, 2, 500, { unit: 'kg' }));
  if (body.gender !== undefined) set('gender', GENDERS.includes(body.gender) ? null : 'Choose one of the listed options.');
  if (body.bloodGroup !== undefined) set('bloodGroup', BLOOD_GROUPS.includes(body.bloodGroup) ? null : 'Choose one of the listed blood groups.');
  if (body.address !== undefined) set('address', textIssue('Address', body.address, 300));
  if (body.medicalConditions !== undefined) set('medicalConditions', textIssue('Medical conditions', body.medicalConditions, 1000));
  if (body.dateOfBirth !== undefined && !blank(body.dateOfBirth)) {
    const time = typeof body.dateOfBirth === 'string' ? Date.parse(body.dateOfBirth) : NaN;
    set('dateOfBirth', Number.isNaN(time) ? 'Enter a valid date.' : time > Date.now() ? 'Date of birth cannot be in the future.' : time < Date.parse('1900-01-01') ? 'Enter a date after 1900.' : null);
  }
  return errors;
}
