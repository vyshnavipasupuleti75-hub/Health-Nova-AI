import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Report from '../models/Report.js';
import { cleanupUploads, uploadCleanupConfig } from '../services/uploadCleanup.js';

const backendDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const uploadsDirectory = path.resolve(backendDirectory, 'uploads');

export function parseCleanupMode(args = []) {
  const modes = args.filter((arg) => arg === '--dry-run' || arg === '--apply');
  if (args.some((arg) => !['--dry-run', '--apply'].includes(arg)) || new Set(modes).size > 1) {
    throw new Error('Use either --dry-run (default) or --apply.');
  }
  return { dryRun: !modes.includes('--apply') };
}

export async function runCleanupCli({ args = process.argv.slice(2), env = process.env, ReportModel = Report, logger = console } = {}) {
  const { dryRun } = parseCleanupMode(args);
  dotenv.config({ path: path.join(backendDirectory, '.env') });
  if (!env.MONGO_URI) throw new Error('MONGO_URI is required. Configure backend/.env before running upload cleanup.');
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    logger.info?.(`[uploads] manual cleanup mode=${dryRun ? 'dry-run' : 'apply'}`);
    return await cleanupUploads({ uploadsDirectory, ReportModel, config: uploadCleanupConfig(env), dryRun, logger });
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCleanupCli().catch((error) => {
    console.error(`[uploads] cleanup CLI failed: ${error?.name || 'Error'} (details omitted)`);
    process.exitCode = 1;
  });
}
