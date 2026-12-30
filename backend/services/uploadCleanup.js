import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import Report from '../models/Report.js';

const DEFAULTS = Object.freeze({ draftRetentionHours: 24, savedRetentionDays: 0, intervalMinutes: 60, enabled: true, orphanGraceHours: 1 });
const positiveOrZero = (value, fallback) => Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : fallback;

export function uploadCleanupConfig(env = process.env) {
  return {
    draftRetentionHours: positiveOrZero(env.UPLOAD_DRAFT_RETENTION_HOURS, DEFAULTS.draftRetentionHours),
    savedRetentionDays: positiveOrZero(env.UPLOAD_SAVED_RETENTION_DAYS, DEFAULTS.savedRetentionDays),
    intervalMinutes: positiveOrZero(env.UPLOAD_CLEANUP_INTERVAL_MINUTES, DEFAULTS.intervalMinutes) || DEFAULTS.intervalMinutes,
    enabled: String(env.ENABLE_UPLOAD_CLEANUP ?? 'true').toLowerCase() !== 'false',
    orphanGraceHours: DEFAULTS.orphanGraceHours,
  };
}

/** Resolve a database filename only if it is a single file directly inside the upload directory. */
export function resolveUploadPath(uploadsDirectory, fileName) {
  if (typeof fileName !== 'string' || !fileName || fileName === '.gitkeep' || path.basename(fileName) !== fileName) {
    throw new Error('Unsafe upload filename');
  }
  const root = path.resolve(uploadsDirectory);
  const target = path.resolve(root, fileName);
  if (target === root || !target.startsWith(`${root}${path.sep}`)) throw new Error('Unsafe upload path');
  return target;
}

async function readQuery(Model, filter, select) {
  let query = Model.find(filter);
  if (select && query.select) query = query.select(select);
  return query.lean ? query.lean() : query;
}

const cutoff = (now, amount, unit) => new Date(now.getTime() - amount * unit);
const isMissing = (error) => error?.code === 'ENOENT';

async function unlinkUpload(uploadsDirectory, fileName) {
  const target = resolveUploadPath(uploadsDirectory, fileName);
  try { await fs.unlink(target); return true; }
  catch (error) { if (isMissing(error)) return false; throw error; }
}

/** Remove expired drafts, expire saved backing files, and purge old unreferenced files. */
export async function cleanupUploads({
  ReportModel = Report, uploadsDirectory, now = new Date(), config = uploadCleanupConfig(), dryRun = false,
  logger = console,
} = {}) {
  if (!uploadsDirectory) throw new TypeError('uploadsDirectory is required');
  const current = now instanceof Date ? now : new Date(now);
  const summary = { draftsRemoved: 0, savedFilesExpired: 0, orphansRemoved: 0, errors: 0, dryRun: Boolean(dryRun) };
  const draftCutoff = cutoff(current, config.draftRetentionHours, 60 * 60 * 1000);
  const savedCutoff = cutoff(current, config.savedRetentionDays, 24 * 60 * 60 * 1000);
  let drafts = [];
  let saved = [];
  try { drafts = await readQuery(ReportModel, { status: 'draft', createdAt: { $lt: draftCutoff } }, '_id fileName createdAt'); }
  catch { summary.errors += 1; }
  if (!dryRun) {
    for (const report of drafts) {
      try {
        // The conditional delete prevents a concurrently saved draft from losing its backing file.
        const removed = await ReportModel.findOneAndDelete({ _id: report._id, status: 'draft', createdAt: { $lt: draftCutoff } });
        if (!removed) continue;
        summary.draftsRemoved += 1;
        if (removed.fileName) await unlinkUpload(uploadsDirectory, removed.fileName);
      } catch { summary.errors += 1; }
    }
  } else summary.draftsRemoved = drafts.length;

  if (config.savedRetentionDays > 0) {
    try { saved = await readQuery(ReportModel, { status: 'saved', fileDeleted: { $ne: true }, $or: [{ savedAt: { $lt: savedCutoff } }, { savedAt: null, createdAt: { $lt: savedCutoff } }] }, '_id fileName savedAt'); }
    catch { summary.errors += 1; }
    if (dryRun) summary.savedFilesExpired = saved.length;
    else for (const report of saved) {
      try {
        if (report.fileName) await unlinkUpload(uploadsDirectory, report.fileName);
        await ReportModel.updateOne(
          { _id: report._id, status: 'saved', fileDeleted: { $ne: true } },
          { $set: { fileDeleted: true, fileExpiredAt: current } },
        );
        summary.savedFilesExpired += 1;
      } catch { summary.errors += 1; }
    }
  }

  let entries = [];
  try { entries = await fs.readdir(uploadsDirectory, { withFileTypes: true }); }
  catch (error) { if (!isMissing(error)) summary.errors += 1; }
  const files = [];
  const orphanCutoff = cutoff(current, config.orphanGraceHours ?? DEFAULTS.orphanGraceHours, 60 * 60 * 1000);
  for (const entry of entries) {
    if (entry.name === '.gitkeep' || !entry.isFile()) continue;
    try {
      const target = resolveUploadPath(uploadsDirectory, entry.name);
      const stat = await fs.stat(target);
      if (stat.mtime < orphanCutoff) files.push(entry.name);
    } catch { summary.errors += 1; }
  }
  if (files.length) {
    let referenced = new Set();
    let referenceScanSucceeded = false;
    try {
      const records = await readQuery(ReportModel, { fileName: { $in: files } }, 'fileName');
      referenced = new Set(records.map((record) => record.fileName));
      referenceScanSucceeded = true;
    } catch { summary.errors += 1; }
    if (referenceScanSucceeded) {
      const orphans = files.filter((fileName) => !referenced.has(fileName));
      if (dryRun) summary.orphansRemoved = orphans.length;
      else for (const fileName of orphans) {
        try { await unlinkUpload(uploadsDirectory, fileName); summary.orphansRemoved += 1; }
        catch { summary.errors += 1; }
      }
    }
  }

  logger.info?.(`[uploads] cleanup draftsRemoved=${summary.draftsRemoved} savedFilesExpired=${summary.savedFilesExpired} orphansRemoved=${summary.orphansRemoved} errors=${summary.errors} dryRun=${summary.dryRun}`);
  return summary;
}

let timer = null;
let running = false;
export function startUploadCleanup({ env = process.env, uploadsDirectory, ReportModel = Report, logger = console } = {}) {
  if (timer) return timer;
  const config = uploadCleanupConfig(env);
  if (!config.enabled) {
    logger.info?.('[uploads] automated cleanup disabled');
    return null;
  }
  timer = setInterval(async () => {
    if (running || mongoose.connection.readyState !== 1) return;
    running = true;
    try { await cleanupUploads({ ReportModel, uploadsDirectory, config, logger }); }
    catch { logger.error?.('[uploads] cleanup failed errors=1'); }
    finally { running = false; }
  }, config.intervalMinutes * 60 * 1000);
  timer.unref?.();
  logger.info?.(`[uploads] cleanup scheduled intervalMinutes=${config.intervalMinutes}`);
  return timer;
}

export function stopUploadCleanup() {
  if (timer) clearInterval(timer);
  timer = null;
  running = false;
}
