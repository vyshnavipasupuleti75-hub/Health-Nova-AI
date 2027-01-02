/** Explicit modality routing and file-type guard for research uploads. */
export const MODALITIES = Object.freeze(['cbc', 'pathology', 'skin_lesion', 'breast_ultrasound', 'retinal_fundus', 'chest_xray', 'liver_ct_ultrasound', 'thyroid_ultrasound', 'brain_mri']);
const reportTypes = new Set(['cbc', 'pathology']);
const imageTypes = new Set(['skin_lesion', 'breast_ultrasound', 'retinal_fundus', 'chest_xray', 'liver_ct_ultrasound', 'thyroid_ultrasound', 'brain_mri']);

export function validateModalityUpload(modality, file) {
  if (!MODALITIES.includes(modality)) return { ok: false, status: 400, message: 'Select a supported research modality.' };
  if (!file || !Buffer.isBuffer(file.buffer) || !file.buffer.length) return { ok: false, status: 400, message: 'Provide one file in the file field.' };
  const type = String(file.mimetype || '').toLowerCase();
  const pdfSignature = file.buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  const pngSignature = file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpegSignature = file.buffer.length > 3 && file.buffer[0] === 0xff && file.buffer[1] === 0xd8;
  if (reportTypes.has(modality) && (type !== 'application/pdf' || !pdfSignature)) return { ok: false, status: 415, message: 'Blood and pathology reports require a valid PDF file.' };
  if (imageTypes.has(modality) && !((type === 'image/jpeg' && jpegSignature) || (type === 'image/png' && pngSignature))) return { ok: false, status: 415, message: 'The image signature must match a JPEG or PNG upload.' };
  return { ok: true, modality, file };
}

export function resolveModalityRoute(modality, file) {
  const validation = validateModalityUpload(modality, file);
  if (!validation.ok) return validation;
  if (reportTypes.has(modality)) return { ...validation, destination: '/api/reports' };
  return { ...validation, destination: `/api/research-predictions/${IMAGING_MODALITIES[modality].route}` };
}

export const IMAGING_MODALITIES = Object.freeze({
  skin_lesion: { route: 'skin-lesion', flag: 'ENABLE_SKIN_LESION_PREDICTION', mlFlag: 'ENABLE_SKIN_LESION_MODEL' },
  breast_ultrasound: { route: 'breast-ultrasound', flag: 'ENABLE_BREAST_ULTRASOUND_PREDICTION', mlFlag: 'ENABLE_BREAST_ULTRASOUND_MODEL' },
  retinal_fundus: { route: 'retinal-fundus', flag: 'ENABLE_RETINAL_FUNDUS_PREDICTION', mlFlag: 'ENABLE_RETINAL_FUNDUS_MODEL' },
  chest_xray: { route: 'chest-xray', flag: 'ENABLE_CHEST_XRAY_PREDICTION', mlFlag: 'ENABLE_CHEST_XRAY_MODEL' },
  liver_ct_ultrasound: { route: 'liver-ct-ultrasound', flag: 'ENABLE_LIVER_CT_ULTRASOUND_PREDICTION', mlFlag: 'ENABLE_LIVER_CT_ULTRASOUND_MODEL' },
  thyroid_ultrasound: { route: 'thyroid-ultrasound', flag: 'ENABLE_THYROID_ULTRASOUND_PREDICTION', mlFlag: 'ENABLE_THYROID_ULTRASOUND_MODEL' },
  brain_mri: { route: 'brain-mri', flag: 'ENABLE_BRAIN_MRI_PREDICTION', mlFlag: 'ENABLE_BRAIN_MRI_MODEL' },
});
