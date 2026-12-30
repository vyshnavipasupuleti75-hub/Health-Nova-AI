import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { validateE2eMongoConfig } from './e2e/safetyGuard.js';
import { fileURLToPath } from 'url';
import path from 'path';
import express from 'express';
import cors from 'cors';
import connectDB from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import researchPredictionRoutes from './routes/researchPredictionRoutes.js';
import readinessRoutes from './routes/readinessRoutes.js';
import { startNotificationScheduler, stopNotificationScheduler } from './services/notificationScheduler.js';
import { startUploadCleanup, stopUploadCleanup } from './services/uploadCleanup.js';
import errorHandler from './middleware/errorHandler.js';
import { createRateLimiter } from './middleware/rateLimit.js';

const backendDirectory = path.dirname(fileURLToPath(import.meta.url));
// E2E mode is isolated from backend/.env entirely. Its Atlas URI and other settings must be
// supplied explicitly by the launching process; never let production configuration fill gaps.
const e2eRequested = process.env.E2E_TEST_MODE !== undefined;
if (e2eRequested) {
  try {
    validateE2eMongoConfig({ mode: process.env.E2E_TEST_MODE, uri: process.env.MONGO_URI, atlasHost: process.env.E2E_ATLAS_HOST, username: process.env.E2E_MONGO_USERNAME });
  }
  catch (error) { console.error(`E2E startup refused: ${error.message}`); process.exit(1); }
} else {
  dotenv.config({ path: path.join(backendDirectory, '.env') });
}

if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
  console.error(e2eRequested ? 'E2E startup refused: explicit E2E environment is incomplete.' : 'Missing MONGO_URI or JWT_SECRET in backend/.env');
  process.exit(1);
}

const app = express();
const clientUrl = process.env.CLIENT_URL || 'http://localhost:5175';
const allowedOrigins = new Set([clientUrl]);
try {
  const clientOrigin = new URL(clientUrl);
  if (clientOrigin.hostname === 'localhost') allowedOrigins.add(`${clientOrigin.protocol}//127.0.0.1${clientOrigin.port ? `:${clientOrigin.port}` : ''}`);
  if (clientOrigin.hostname === '127.0.0.1') allowedOrigins.add(`${clientOrigin.protocol}//localhost${clientOrigin.port ? `:${clientOrigin.port}` : ''}`);
} catch {
  console.error('CLIENT_URL must be a valid origin, for example http://localhost:5175');
  process.exit(1);
}
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
// Sensitive uploads are served only by authenticated, ownership-checked API routes.
app.use('/api/auth/login', createRateLimiter({ windowMs: 15 * 60_000, max: 10, code: 'LOGIN_RATE_LIMIT' }));
app.use('/api/auth/register', createRateLimiter({ windowMs: 60 * 60_000, max: 8, code: 'REGISTER_RATE_LIMIT' }));
app.use('/api/auth/google', createRateLimiter({ windowMs: 15 * 60_000, max: 10, code: 'GOOGLE_AUTH_RATE_LIMIT' }));
app.use('/api/chat', createRateLimiter({ windowMs: 60_000, max: 30, code: 'CHAT_RATE_LIMIT' }));
app.use('/api/reports/upload', createRateLimiter({ windowMs: 60_000, max: 10, code: 'UPLOAD_RATE_LIMIT' }));
app.get('/api/health', (req, res) => res.json({ status: 'ok', name: 'Health-Nova-AI API', ...(e2eRequested ? { e2eTestMode: true, e2eDatabase: 'healthnova_e2e_disposable' } : {}) }));
app.use('/api', readinessRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/research-predictions', researchPredictionRoutes);
app.use(errorHandler);

const port = process.env.PORT || 5000;
const server = app.listen(port, () => console.log(`Health-Nova-AI API running on port ${port}`));
connectDB();
startNotificationScheduler();
startUploadCleanup({ uploadsDirectory: path.join(backendDirectory, 'uploads') });

let shuttingDown = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  if (shuttingDown) return;
  shuttingDown = true;
  stopUploadCleanup();
  stopNotificationScheduler();
  server.close(() => mongoose.disconnect().catch(() => {}).finally(() => process.exit(0)));
});
