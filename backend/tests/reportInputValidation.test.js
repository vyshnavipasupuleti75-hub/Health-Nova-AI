import test from 'node:test';
import assert from 'node:assert/strict';
import { Jimp } from 'jimp';
import { extractReportText, validateReportBuffer } from '../services/reportExtraction.js';
import errorHandler from '../middleware/errorHandler.js';

function makePdfPages(count, lines = []) {
  const escape = (value) => value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const pageRefs = Array.from({ length: count }, (_, index) => `${4 + index * 2} 0 R`).join(' ');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageRefs}] /Count ${count} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  for (let index = 0; index < count; index += 1) {
    const content = ['BT', '/F1 10 Tf', '40 800 Td', ...(lines.length ? lines.map((line) => `(${escape(line)}) Tj T*`) : []), 'ET'].join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`);
  }
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, index) => { offsets.push(Buffer.byteLength(pdf, 'latin1')); pdf += `${index + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

const imageBuffer = async (format, configure = () => {}) => {
  const image = new Jimp({ width: 32, height: 24, color: 0x12345680 });
  configure(image);
  return image.getBuffer(format);
};

function addExifOrientation(jpeg, orientation) {
  const tiff = Buffer.alloc(26);
  tiff.write('Exif\0\0', 0, 'binary');
  tiff.write('II', 6, 'ascii');
  tiff.writeUInt16LE(42, 8);
  tiff.writeUInt32LE(8, 10);
  tiff.writeUInt16LE(1, 14);
  tiff.writeUInt16LE(0x0112, 16);
  tiff.writeUInt16LE(3, 18);
  tiff.writeUInt32LE(1, 20);
  tiff.writeUInt16LE(orientation, 24);
  const segment = Buffer.alloc(4 + tiff.length);
  segment[0] = 0xff; segment[1] = 0xe1; segment.writeUInt16BE(tiff.length + 2, 2); tiff.copy(segment, 4);
  return Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]);
}

test('accepts valid synthetic PDF, JPEG, and PNG when MIME and extension agree', async () => {
  const pdf = makePdfPages(1, ['CITY LAB', 'Hemoglobin 14 g/dL 12 - 16']);
  const pdfResult = await extractReportText(pdf, { mimeType: 'application/pdf', originalName: 'report.pdf' });
  assert.equal(pdfResult.fileType, 'application/pdf');
  assert.match(pdfResult.text, /Hemoglobin 14/);
  for (const [format, mimeType, name] of [['image/jpeg', 'image/jpeg', 'report.jpg'], ['image/png', 'image/png', 'report.png']]) {
    const result = await validateReportBuffer(await imageBuffer(format), { mimeType, originalName: name });
    assert.equal(result.fileType, mimeType);
    assert.ok(result.normalizedImage.buffer.length > 0);
  }
});

test('rejects MIME and filename extension mismatches before image processing', async () => {
  const jpeg = await imageBuffer('image/jpeg');
  await assert.rejects(validateReportBuffer(jpeg, { mimeType: 'image/png', originalName: 'report.jpg' }), { code: 'REPORT_TYPE_MISMATCH', status: 415 });
  await assert.rejects(validateReportBuffer(jpeg, { mimeType: 'image/jpeg', originalName: 'report.png' }), { code: 'REPORT_TYPE_MISMATCH', status: 415 });
  await assert.rejects(validateReportBuffer(Buffer.from('not a report'), { mimeType: 'application/pdf', originalName: 'report.pdf' }), { code: 'UNSUPPORTED_REPORT_TYPE', status: 415 });
});

test('rejects empty and oversized uploads with client-safe status codes', async () => {
  await assert.rejects(validateReportBuffer(Buffer.alloc(0), { mimeType: 'image/png', originalName: 'empty.png' }), { code: 'EMPTY_UPLOAD', status: 400 });
  await assert.rejects(validateReportBuffer(Buffer.alloc(10 * 1024 * 1024 + 1), { mimeType: 'image/png', originalName: 'large.png' }), { code: 'UPLOAD_TOO_LARGE', status: 413 });
});

test('rejects excessive decoded dimensions before asking the image decoder to allocate pixels', async () => {
  const png = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
  png.writeUInt32BE(13, 8); png.write('IHDR', 12, 'ascii'); png.writeUInt32BE(6001, 16); png.writeUInt32BE(6001, 20);
  await assert.rejects(validateReportBuffer(png, { mimeType: 'image/png', originalName: 'huge.png' }), { code: 'IMAGE_DIMENSIONS_TOO_LARGE', status: 413 });
});

test('rejects excessive aspect ratio and corrupt image bytes without passing either to OCR', async () => {
  const wide = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(wide, 0);
  wide.writeUInt32BE(13, 8); wide.write('IHDR', 12, 'ascii'); wide.writeUInt32BE(4000, 16); wide.writeUInt32BE(100, 20);
  await assert.rejects(validateReportBuffer(wide, { mimeType: 'image/png', originalName: 'wide.png' }), { code: 'INVALID_IMAGE_ASPECT_RATIO', status: 422 });
  const corrupt = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 24, 0, 32, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0, 0xff, 0xd9]);
  await assert.rejects(validateReportBuffer(corrupt, { mimeType: 'image/jpeg', originalName: 'corrupt.jpg' }), { code: 'CORRUPT_IMAGE', status: 422 });
});

test('Multer upload errors have consistent safe 413 and single-file response shapes', () => {
  const respond = (error) => {
    const response = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    errorHandler(error, { method: 'POST', originalUrl: '/api/reports/upload' }, response, () => assert.fail('error should be handled'));
    return response;
  };
  const oversized = respond(Object.assign(new Error('limit'), { code: 'LIMIT_FILE_SIZE' }));
  assert.equal(oversized.statusCode, 413);
  assert.deepEqual(oversized.body, { code: 'UPLOAD_TOO_LARGE', message: 'File must be no larger than 10 MiB.' });
  const multiple = respond(Object.assign(new Error('multiple'), { code: 'LIMIT_UNEXPECTED_FILE' }));
  assert.equal(multiple.statusCode, 400);
  assert.deepEqual(multiple.body, { code: 'ONE_FILE_ONLY', message: 'Upload one report file per request.' });
});

test('normalizes EXIF-rotated JPEG and flattens transparent PNG against white', async () => {
  const jpeg = addExifOrientation(await imageBuffer('image/jpeg'), 6);
  const oriented = await validateReportBuffer(jpeg, { mimeType: 'image/jpeg', originalName: 'rotated.jpg' });
  assert.equal(oriented.normalizedImage.orientation, 6);
  assert.deepEqual([oriented.normalizedImage.width, oriented.normalizedImage.height], [24, 32]);
  const png = await imageBuffer('image/png');
  const flattened = await validateReportBuffer(png, { mimeType: 'image/png', originalName: 'transparent.png' });
  assert.match(flattened.normalizedImage.buffer.toString('hex'), /^89504e470d0a1a0a/);
});

test('rejects malformed PDFs and PDFs beyond the bounded 100-page processing limit', async () => {
  await assert.rejects(extractReportText(Buffer.from('%PDF-1.4\ntruncated'), { mimeType: 'application/pdf', originalName: 'broken.pdf' }), { code: 'MALFORMED_PDF', status: 422 });
  await assert.rejects(extractReportText(makePdfPages(101), { mimeType: 'application/pdf', originalName: 'too-many-pages.pdf' }), { code: 'PDF_PAGE_LIMIT', status: 413 });
});
