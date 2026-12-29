import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { randomUUID } from 'crypto';
import { fileURLToPath } from 'url';
import auth from '../middleware/auth.js';
import { deleteReport, downloadReportFile, getReport, modelPerformance, evaluationSummary, listReports, reportSummary, saveReport, uploadReport } from '../controllers/reportController.js';

const uploadsDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads');
const storage = multer.diskStorage({
  destination: uploadsDirectory,
  // The client filename is never used in the storage path. The canonical type is
  // checked against the bytes and original extension before analysis or DB access.
  filename: (req, file, cb) => cb(null, `${randomUUID()}.upload`),
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => ['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype)
    ? cb(null, true)
    : cb(Object.assign(new Error('Only PDF, JPEG, and PNG reports are supported.'), { status: 415, code: 'UNSUPPORTED_REPORT_TYPE' })),
});

const router = Router();
router.use(auth);
router.get('/', listReports);
router.get('/summary', reportSummary);
router.get('/ml/model-performance', modelPerformance);
router.get('/evaluation-summary', evaluationSummary);
router.get('/:id/file', downloadReportFile);
router.get('/:id', getReport);
router.post('/upload', upload.single('report'), uploadReport);
router.patch('/:id/save', saveReport);
router.delete('/:id', deleteReport);
export default router;
