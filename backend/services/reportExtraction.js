// Reads the uploaded file and returns its text.
// - PDFs with a text layer: pdf-parse
// - JPG/PNG images: local OCR with tesseract.js (language data is downloaded once and cached)
// Scanned PDFs use pdf-parse's local renderer and the same Tesseract OCR worker as images.
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { gunzipSync } from 'zlib';
import { PDFParse } from 'pdf-parse';
import { parseReportText } from './labParser.js';

const cacheDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.cache/tesseract');
const MAX_TEXT_CHARS = 100000;
const MAX_SCANNED_PDF_PAGES = 20;
export const MAX_PDF_PAGES = 100;
export const MAX_REPORT_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_REPORT_IMAGE_WIDTH = 6000;
export const MAX_REPORT_IMAGE_HEIGHT = 6000;
export const MAX_REPORT_IMAGE_PIXELS = 8_000_000;
export const MAX_REPORT_IMAGE_ASPECT_RATIO = 20;
const PDF_OPERATION_TIMEOUT_MS = 30000;
const OCR_PAGE_TIMEOUT_MS = 20000;
const PDF_OCR_TOTAL_TIMEOUT_MS = 120000;

const MIME_BY_TYPE = Object.freeze({ 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' });

function fileError(message, status, code) {
  const error = new ReportFileError(message);
  error.status = status;
  error.code = code;
  return error;
}

function withTimeout(promise, timeoutMs, message) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(fileError(message, 422, 'REPORT_PROCESSING_TIMEOUT')), timeoutMs); }),
  ]).finally(() => clearTimeout(timer));
}

export function summarizeOcrPages(pages) {
  const unreadablePages = pages.filter((page) => !page.error && !String(page.text || '').trim()).map((page) => page.pageNumber);
  const ocrUnavailablePages = pages.filter((page) => page.error).map((page) => page.pageNumber);
  const lowConfidencePages = pages.filter((page) => Number.isFinite(page.confidence) && page.confidence < 60).map((page) => page.pageNumber);
  const confidenceValues = pages.filter((page) => Number.isFinite(page.confidence)).map((page) => page.confidence);
  const warnings = [];
  if (ocrUnavailablePages.length) warnings.push(`OCR could not run for scanned PDF page(s): ${ocrUnavailablePages.join(', ')}.`);
  if (unreadablePages.length) warnings.push(`No readable text was recognized on scanned PDF page(s): ${unreadablePages.join(', ')}.`);
  if (lowConfidencePages.length) warnings.push(`OCR confidence was below 60% on scanned PDF page(s): ${lowConfidencePages.join(', ')}.`);
  return {
    text: pages.filter((page) => String(page.text || '').trim()).map((page) => `\n-- page ${page.pageNumber} --\n${page.text}`).join('\n').trim(),
    ocrConfidence: confidenceValues.length ? confidenceValues.reduce((sum, value) => sum + value, 0) / confidenceValues.length : null,
    unreadablePages,
    ocrUnavailablePages,
    lowConfidencePages,
    warnings,
  };
}

export class ReportFileError extends Error {
  constructor(message, status = 422, code = 'INVALID_REPORT_FILE') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Check the real file signature instead of trusting the browser-supplied MIME type.
export function detectFileType(buffer) {
  if (!buffer || buffer.length < 8) return null;
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  return null;
}

function jpegDimensions(buffer) {
  let offset = 2;
  const sof = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  while (offset + 4 <= buffer.length) {
    if (buffer[offset] !== 0xff) { offset += 1; continue; }
    while (offset < buffer.length && buffer[offset] === 0xff) offset += 1;
    const marker = buffer[offset++];
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) continue;
    if (offset + 2 > buffer.length) return null;
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length) return null;
    if (sof.has(marker)) {
      if (length < 7) return null;
      return { height: buffer.readUInt16BE(offset + 3), width: buffer.readUInt16BE(offset + 5) };
    }
    if (marker === 0xda) return null;
    offset += length;
  }
  return null;
}

function pngDimensions(buffer) {
  if (buffer.length < 24 || buffer.readUInt32BE(8) !== 13 || buffer.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function jpegExifOrientation(buffer) {
  let offset = 2;
  while (offset + 4 <= buffer.length && buffer[offset] === 0xff) {
    while (offset < buffer.length && buffer[offset] === 0xff) offset += 1;
    const marker = buffer[offset++];
    if (marker === 0xda || marker === 0xd9) return 1;
    if (offset + 2 > buffer.length) return 1;
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length) return 1;
    const start = offset + 2;
    if (marker === 0xe1 && buffer.toString('ascii', start, start + 6) === 'Exif\0\0') {
      const tiff = start + 6;
      if (tiff + 8 > buffer.length) return 1;
      const order = buffer.toString('ascii', tiff, tiff + 2);
      const little = order === 'II';
      if (!little && order !== 'MM') return 1;
      const u16 = (at) => little ? buffer.readUInt16LE(at) : buffer.readUInt16BE(at);
      const u32 = (at) => little ? buffer.readUInt32LE(at) : buffer.readUInt32BE(at);
      if (u16(tiff + 2) !== 42) return 1;
      const ifd = tiff + u32(tiff + 4);
      if (ifd + 2 > buffer.length) return 1;
      const count = u16(ifd);
      for (let i = 0; i < count; i += 1) {
        const entry = ifd + 2 + i * 12;
        if (entry + 12 > buffer.length) return 1;
        if (u16(entry) === 0x0112 && u16(entry + 2) === 3 && u32(entry + 4) >= 1) {
          const orientation = u16(entry + 8);
          return orientation >= 1 && orientation <= 8 ? orientation : 1;
        }
      }
      return 1;
    }
    offset += length;
  }
  return 1;
}

function applyExifOrientation(image, orientation) {
  // Jimp rotation is counter-clockwise; flips are applied after rotations for mirrored EXIF variants.
  if (orientation === 2) image.flip(true, false);
  else if (orientation === 3) image.rotate(180);
  else if (orientation === 4) image.flip(false, true);
  else if (orientation === 5) image.rotate(90).flip(true, false);
  else if (orientation === 6) image.rotate(270);
  else if (orientation === 7) image.rotate(270).flip(true, false);
  else if (orientation === 8) image.rotate(90);
  return image;
}

function validateImageDimensions(dimensions) {
  const { width, height } = dimensions || {};
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 16 || height < 16) {
    throw fileError('This image has invalid or unsupported dimensions.', 422, 'INVALID_IMAGE_DIMENSIONS');
  }
  if (width > MAX_REPORT_IMAGE_WIDTH || height > MAX_REPORT_IMAGE_HEIGHT || width * height > MAX_REPORT_IMAGE_PIXELS) {
    throw fileError('This image is too large to process safely. Choose an image with no more than 8 megapixels and dimensions no larger than 6000 by 6000.', 413, 'IMAGE_DIMENSIONS_TOO_LARGE');
  }
  const ratio = Math.max(width / height, height / width);
  if (ratio > MAX_REPORT_IMAGE_ASPECT_RATIO) {
    throw fileError('This image has an unsupported aspect ratio.', 422, 'INVALID_IMAGE_ASPECT_RATIO');
  }
}

async function normalizeReportImage(buffer, fileType) {
  const dimensions = fileType === 'image/png' ? pngDimensions(buffer) : jpegDimensions(buffer);
  validateImageDimensions(dimensions);
  try {
    const { Jimp } = await import('jimp');
    let image = await Jimp.read(buffer);
    if (image.bitmap.width !== dimensions.width || image.bitmap.height !== dimensions.height) {
      throw new Error('Decoded dimensions do not match the image header.');
    }
    const orientation = fileType === 'image/jpeg' ? jpegExifOrientation(buffer) : 1;
    image = applyExifOrientation(image, orientation);
    if (fileType === 'image/png' && image.bitmap.data.some((_, index) => index % 4 === 3 && image.bitmap.data[index] < 255)) {
      const background = new Jimp({ width: image.bitmap.width, height: image.bitmap.height, color: 0xffffffff });
      image = background.composite(image, 0, 0);
    }
    return { buffer: await image.getBuffer('image/png'), width: image.bitmap.width, height: image.bitmap.height, orientation };
  } catch (error) {
    if (error instanceof ReportFileError) throw error;
    throw fileError('This image could not be decoded safely. It may be damaged or incomplete.', 422, 'CORRUPT_IMAGE');
  }
}

export async function validateReportBuffer(buffer, { mimeType, originalName } = {}) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw fileError('The uploaded file is empty.', 400, 'EMPTY_UPLOAD');
  if (buffer.length > MAX_REPORT_IMAGE_BYTES) throw fileError('File must be no larger than 10 MiB.', 413, 'UPLOAD_TOO_LARGE');
  const fileType = detectFileType(buffer);
  if (!fileType) throw fileError('Only valid PDF, JPEG, and PNG reports are supported.', 415, 'UNSUPPORTED_REPORT_TYPE');
  const expectedExtension = MIME_BY_TYPE[fileType];
  const actualExtension = path.extname(String(originalName || '')).toLowerCase();
  if ((mimeType && mimeType !== fileType) || (originalName && (!actualExtension || (actualExtension !== expectedExtension && !(fileType === 'image/jpeg' && actualExtension === '.jpeg'))))) {
    throw fileError('The file type, MIME type, and filename extension do not match. Choose the original PDF, JPEG, or PNG file.', 415, 'REPORT_TYPE_MISMATCH');
  }
  if (fileType === 'application/pdf') return { fileType, normalizedImage: null };
  return { fileType, normalizedImage: await normalizeReportImage(buffer, fileType) };
}

async function extractPdfText(buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    const info = await withTimeout(parser.getInfo(), PDF_OPERATION_TIMEOUT_MS, 'This PDF took too long to inspect. Try a simpler or shorter PDF.');
    const pages = Number(info.total) || 0;
    if (pages < 1) throw fileError('This PDF has no readable pages.', 422, 'PDF_HAS_NO_PAGES');
    if (pages > MAX_PDF_PAGES) throw fileError(`This PDF has ${pages} pages. The supported maximum is ${MAX_PDF_PAGES} pages.`, 413, 'PDF_PAGE_LIMIT');
    const result = await withTimeout(parser.getText({ first: pages }), PDF_OPERATION_TIMEOUT_MS, 'This PDF took too long to read. Try a simpler or shorter PDF.');
    const text = (result.text || '').replace(/\n-- \d+ of \d+ --\n/g, '\n');
    return { text, pages, pageCount: pages, pagesProcessed: result.pages?.length ?? pages };
  } catch (error) {
    if (error instanceof ReportFileError) throw error;
    if (error?.name === 'PasswordException' || error?.code === 'PasswordException') throw fileError('This PDF is password-protected. Please upload an unlocked copy.', 422, 'ENCRYPTED_PDF');
    throw fileError('This PDF could not be read. It may be damaged or malformed.', 422, 'MALFORMED_PDF');
  } finally {
    await parser.destroy().catch(() => {});
  }
}

let workerPromise = null;
async function ensureEnglishLanguageData({ directory = cacheDirectory, fetchImpl = fetch } = {}) {
  const target = path.join(directory, 'eng.traineddata');
  try { await fs.access(target); return target; } catch { /* first use */ }
  await fs.mkdir(directory, { recursive: true });
  const url = process.env.TESSERACT_ENG_DATA_URL || 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz';
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Tesseract English language data download returned HTTP ${response.status}`);
  const downloaded = Buffer.from(await response.arrayBuffer());
  const data = downloaded[0] === 0x1f && downloaded[1] === 0x8b ? gunzipSync(downloaded) : downloaded;
  if (data.length < 1_000_000) throw new Error('Tesseract English language data download was incomplete');
  const temporary = `${target}.${process.pid}.tmp`;
  await fs.writeFile(temporary, data, { flag: 'wx' });
  try { await fs.rename(temporary, target); }
  catch (error) { await fs.unlink(temporary).catch(() => {}); if (error.code !== 'EEXIST') throw error; }
  return target;
}

async function getOcrWorker({ directory = cacheDirectory, fetchImpl = fetch } = {}) {
  if (!workerPromise) {
    workerPromise = ensureEnglishLanguageData({ directory, fetchImpl }).then(() => import('tesseract.js'))
      // Tesseract also rejects the worker-level creation promise. Without its
      // errorHandler, Tesseract.js re-throws the same worker message on the
      // Node event loop, which can terminate the entire API process.
      .then(({ createWorker }) => createWorker('eng', 1, { cachePath: directory, langPath: directory, gzip: false, errorHandler: () => {} }))
      .catch((error) => { workerPromise = null; throw error; });
  }
  return workerPromise;
}

async function terminateOcrWorker() {
  const pending = workerPromise;
  workerPromise = null;
  if (!pending) return;
  try { await (await pending).terminate(); } catch { /* worker may not have finished starting */ }
}

async function runOcrBounded(buffer, options, timeoutMs = OCR_PAGE_TIMEOUT_MS) {
  try {
    return await withTimeout(extractImageText(buffer, options), timeoutMs, 'Local OCR took too long to process this image.');
  } catch (error) {
    if (error.code === 'REPORT_PROCESSING_TIMEOUT') await terminateOcrWorker();
    return { text: '', confidence: null, error: 'Local OCR could not complete within the processing limit.', timedOut: error.code === 'REPORT_PROCESSING_TIMEOUT' };
  }
}

// Rebuild table rows from word positions so "Label | Value | Unit" cells end up on one line.
function wordsToRows(blocks = []) {
  const words = [];
  for (const block of blocks) for (const paragraph of block.paragraphs || []) for (const line of paragraph.lines || []) for (const word of line.words || []) words.push({ text: word.text, ...word.bbox });
  words.sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2);
  const rows = [];
  for (const word of words) {
    const centre = (word.y0 + word.y1) / 2;
    const height = word.y1 - word.y0;
    const row = rows.find((r) => Math.abs(r.centre - centre) < Math.max(height, r.height) * 0.6);
    if (row) row.words.push(word); else rows.push({ centre, height, words: [word] });
  }
  return rows.map((row) => row.words.sort((a, b) => a.x0 - b.x0).map((w) => w.text).join(' ')).join('\n');
}

async function extractImageText(buffer, ocrOptions) {
  try {
    const worker = await getOcrWorker(ocrOptions);
    // Pass 1: Tesseract defaults on the original image (works well for clean scans).
    await worker.setParameters({ tessedit_pageseg_mode: '3' });
    const plain = await worker.recognize(buffer);
    const candidates = [{ text: plain.data.text || '', confidence: plain.data.confidence ?? null }];
    // Pass 2: upscaled + binarised, sparse-text mode, rows rebuilt from word positions.
    // Handles phone photos/screenshots of tables, where labels sit on shaded cells.
    try {
      const { Jimp } = await import('jimp');
      const image = await Jimp.read(buffer);
      if (image.bitmap.width < 2500 && image.bitmap.height < 2500 && image.bitmap.width * image.bitmap.height * 4 <= 8_000_000) image.scale(2);
      image.greyscale().threshold({ max: 170 });
      await worker.setParameters({ tessedit_pageseg_mode: '11' });
      const table = await worker.recognize(await image.getBuffer('image/png'), {}, { blocks: true, text: true });
      candidates.push({ text: wordsToRows(table.data.blocks), confidence: table.data.confidence ?? null });
    } catch (error) {
      console.warn('[report] OCR table pass skipped.');
    }
    // Keep the pass that yields the most recognisable measurements.
    const scored = candidates.map((c) => ({ ...c, values: parseReportText(c.text).measurements.length }));
    scored.sort((a, b) => b.values - a.values || (b.confidence ?? 0) - (a.confidence ?? 0));
    return scored[0];
  } catch (error) {
    console.warn('[report] OCR failed.');
    return { text: '', confidence: null, error: 'Local OCR is unavailable (the OCR language data may need an internet connection on first use).' };
  }
}

export async function extractReportText(buffer, { ocrCacheDirectory = cacheDirectory, fetchImpl = fetch, mimeType, originalName } = {}) {
  const validation = await validateReportBuffer(buffer, { mimeType, originalName });
  const { fileType } = validation;

  if (fileType === 'application/pdf') {
    const parsed = await extractPdfText(buffer);
    let text = parsed.text;
    if (originalName && process.env.NODE_ENV !== 'production') console.log(`[report] raw extracted PDF text (${originalName}):\n${text}`);
    let method = 'pdf-text';
    let ocrConfidence = null;
    const warnings = [];
    let unreadablePages = [];
    let ocrUnavailablePages = [];
    let lowConfidencePages = [];
    let pagesProcessed = parsed.pagesProcessed;
    let partial = false;
    if (text.replace(/\s+/g, '').length < 10) {
      method = 'pdf-ocr';
      const pageCount = parsed.pages || 1;
      const pagesToRead = Math.min(pageCount, MAX_SCANNED_PDF_PAGES);
      try {
        const parser = new PDFParse({ data: buffer });
        try {
          const rendered = await withTimeout(parser.getScreenshot({ first: pagesToRead, desiredWidth: 1400, imageDataUrl: false }), PDF_OPERATION_TIMEOUT_MS, 'This PDF took too long to render. Try a simpler or shorter PDF.');
          const pageResults = [];
          const ocrDeadline = Date.now() + PDF_OCR_TOTAL_TIMEOUT_MS;
          for (const page of rendered.pages) {
            const normalized = await normalizeReportImage(Buffer.from(page.data), 'image/png');
            const remaining = ocrDeadline - Date.now();
            if (remaining <= 0) {
              pageResults.push({ pageNumber: page.pageNumber, text: '', confidence: null, error: 'OCR processing budget reached.' });
              continue;
            }
            const result = await runOcrBounded(normalized.buffer, { directory: ocrCacheDirectory, fetchImpl }, Math.min(OCR_PAGE_TIMEOUT_MS, remaining));
            pageResults.push({ ...result, pageNumber: page.pageNumber });
            if (result.timedOut) {
              for (const pendingPage of rendered.pages.filter((candidate) => candidate.pageNumber > page.pageNumber)) {
                pageResults.push({ pageNumber: pendingPage.pageNumber, text: '', confidence: null, error: 'OCR processing budget reached.' });
              }
              break;
            }
          }
          const summary = summarizeOcrPages(pageResults);
          text = summary.text;
          ocrConfidence = summary.ocrConfidence;
          unreadablePages = summary.unreadablePages;
          ocrUnavailablePages = summary.ocrUnavailablePages;
          lowConfidencePages = summary.lowConfidencePages;
          warnings.push(...summary.warnings);
          pagesProcessed = rendered.pages.length;
          const renderedNumbers = new Set(rendered.pages.map((page) => page.pageNumber));
          const missingRenderedPages = Array.from({ length: pagesToRead }, (_, index) => index + 1).filter((pageNumber) => !renderedNumbers.has(pageNumber));
          if (missingRenderedPages.length) warnings.push(`Scanned PDF page(s) ${missingRenderedPages.join(', ')} could not be rendered and were not checked.`);
          if (missingRenderedPages.length || summary.ocrUnavailablePages.length || summary.unreadablePages.length) partial = true;
        } finally {
          await parser.destroy().catch(() => {});
        }
      } catch (error) {
        warnings.push('Local scanned-PDF rendering or OCR was unavailable; extraction is incomplete and no values were inferred from unavailable pages.');
        partial = true;
        console.warn(`[report] scanned PDF OCR unavailable (${error.name || 'Error'})`);
      }
      if (pageCount > pagesToRead) {
        warnings.push(`Only the first ${pagesToRead} of ${pageCount} scanned PDF pages were checked. Review the remaining pages manually.`);
        partial = true;
      }
      if (!text && !warnings.length) warnings.push('No readable text was extracted from this scanned PDF. Check the original report.');
    }
    const meaningful = text.replace(/\s+/g, '').length;
    return {
      fileType,
      method: meaningful >= 10 ? method : 'pdf-no-text-layer',
      text: text.slice(0, MAX_TEXT_CHARS),
      pages: parsed.pages,
      pagesProcessed,
      partial,
      ocrConfidence,
      unreadablePages,
      ocrUnavailablePages,
      lowConfidencePages,
      warnings: meaningful >= 10 && method === 'pdf-text' ? [] : warnings.length ? warnings : ['This PDF has no readable text layer (it is probably a scanned image).'],
    };
  }

  const { text, confidence, error } = await runOcrBounded(validation.normalizedImage.buffer, { directory: ocrCacheDirectory, fetchImpl });
  const warnings = [];
  if (error) warnings.push(error);
  if (confidence != null && confidence < 60) warnings.push(`OCR confidence is low (${Math.round(confidence)}%). Values should be checked against the original report.`);
  return { fileType, method: 'ocr', text: text.slice(0, MAX_TEXT_CHARS), pages: 1, pagesProcessed: 1, partial: Boolean(error), ocrConfidence: confidence, imageOrientation: validation.normalizedImage.orientation, warnings };
}
