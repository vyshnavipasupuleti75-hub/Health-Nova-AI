import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { cleanupUploads, resolveUploadPath, uploadCleanupConfig } from '../services/uploadCleanup.js';
import { parseCleanupMode } from '../scripts/cleanupUploads.js';

const NOW = new Date('2026-12-30T12:00:00.000Z');
const quiet = { info() {}, error() {} };
async function tempUploads(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'healthnova-uploads-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}
async function touch(dir, name, ageMs = 0) {
  const file = path.join(dir, name);
  await fs.writeFile(file, 'synthetic test content');
  const date = new Date(NOW.getTime() - ageMs);
  await fs.utimes(file, date, date);
  return file;
}
function modelWith(records) {
  return {
    records,
    find(filter) {
      return { select() { return this; }, lean: async () => records.filter((record) => {
        if (filter.status && record.status !== filter.status) return false;
        if (filter.createdAt?.$lt && !(record.createdAt < filter.createdAt.$lt)) return false;
        if (filter.savedAt?.$lt && !(record.savedAt < filter.savedAt.$lt)) return false;
        if (filter.$or && !filter.$or.some((condition) => (condition.savedAt?.$lt && record.savedAt < condition.savedAt.$lt) || (condition.savedAt === null && record.savedAt == null && record.createdAt < condition.createdAt.$lt))) return false;
        if (filter.fileDeleted?.$ne === true && record.fileDeleted === true) return false;
        if (filter.fileName?.$in && !filter.fileName.$in.includes(record.fileName)) return false;
        return true;
      }) };
    },
    async findOneAndDelete(filter) {
      const index = records.findIndex((record) => record._id === filter._id && record.status === filter.status && record.createdAt < filter.createdAt.$lt);
      return index < 0 ? null : records.splice(index, 1)[0];
    },
    async updateOne(filter, update) {
      const record = records.find((item) => item._id === filter._id && item.status === filter.status && item.fileDeleted !== true);
      if (record) Object.assign(record, update.$set);
      return { modifiedCount: Number(Boolean(record)) };
    },
  };
}

test('removes expired drafts and keeps fresh drafts and their files', async (t) => {
  const dir = await tempUploads(t);
  await touch(dir, 'expired.upload'); await touch(dir, 'fresh.upload');
  const records = [
    { _id: 'old', fileName: 'expired.upload', status: 'draft', createdAt: new Date(NOW.getTime() - 25 * 3600_000) },
    { _id: 'new', fileName: 'fresh.upload', status: 'draft', createdAt: new Date(NOW.getTime() - 2 * 3600_000) },
  ];
  const result = await cleanupUploads({ ReportModel: modelWith(records), uploadsDirectory: dir, now: NOW, logger: quiet });
  assert.equal(result.draftsRemoved, 1);
  assert.deepEqual(records.map((record) => record._id), ['new']);
  await assert.rejects(fs.access(path.join(dir, 'expired.upload')));
  await fs.access(path.join(dir, 'fresh.upload'));
});

test('ignores .gitkeep, subdirectories, and recent in-flight orphan files', async (t) => {
  const dir = await tempUploads(t);
  await touch(dir, '.gitkeep', 48 * 3600_000);
  await touch(dir, 'in-flight.upload', 10 * 60_000);
  await fs.mkdir(path.join(dir, 'nested'));
  await fs.writeFile(path.join(dir, 'nested', 'keep.upload'), 'synthetic');
  const result = await cleanupUploads({ ReportModel: modelWith([]), uploadsDirectory: dir, now: NOW, logger: quiet });
  assert.equal(result.orphansRemoved, 0);
  await fs.access(path.join(dir, '.gitkeep'));
  await fs.access(path.join(dir, 'in-flight.upload'));
  await fs.access(path.join(dir, 'nested', 'keep.upload'));
});

test('removes old orphaned regular files after the grace period', async (t) => {
  const dir = await tempUploads(t);
  await touch(dir, 'orphan.upload', 2 * 3600_000);
  const result = await cleanupUploads({ ReportModel: modelWith([]), uploadsDirectory: dir, now: NOW, logger: quiet });
  assert.equal(result.orphansRemoved, 1);
  await assert.rejects(fs.access(path.join(dir, 'orphan.upload')));
});

test('saved-file retention marks metadata and path traversal never reaches outside uploads', async (t) => {
  const dir = await tempUploads(t);
  const parent = path.dirname(dir);
  const outsideName = `${path.basename(dir)}-outside.upload`;
  const outside = await touch(parent, outsideName, 2 * 3600_000);
  t.after(() => fs.rm(outside, { force: true }));
  const records = [
    { _id: 'saved', fileName: 'saved.upload', status: 'saved', savedAt: new Date(NOW.getTime() - 10 * 86400_000), fileDeleted: false },
    { _id: 'traversal', fileName: `../${outsideName}`, status: 'draft', createdAt: new Date(NOW.getTime() - 25 * 3600_000) },
  ];
  await touch(dir, 'saved.upload');
  const result = await cleanupUploads({ ReportModel: modelWith(records), uploadsDirectory: dir, now: NOW, config: { draftRetentionHours: 24, savedRetentionDays: 7, orphanGraceHours: 1 }, logger: quiet });
  assert.equal(result.savedFilesExpired, 1);
  assert.equal(records.find((record) => record._id === 'saved').fileDeleted, true);
  assert.equal(records.find((record) => record._id === 'saved').fileExpiredAt.toISOString(), NOW.toISOString());
  await assert.rejects(fs.access(path.join(dir, 'saved.upload')));
  await fs.access(outside);
  assert.throws(() => resolveUploadPath(dir, `../${outsideName}`), /Unsafe upload filename/);
});

test('dry-run reports counts without deleting files or database records; CLI defaults to dry-run', async (t) => {
  const dir = await tempUploads(t);
  await touch(dir, 'expired.upload'); await touch(dir, 'orphan.upload', 2 * 3600_000);
  const records = [{ _id: 'old', fileName: 'expired.upload', status: 'draft', createdAt: new Date(NOW.getTime() - 25 * 3600_000) }];
  const result = await cleanupUploads({ ReportModel: modelWith(records), uploadsDirectory: dir, now: NOW, dryRun: true, logger: quiet });
  assert.deepEqual([result.draftsRemoved, result.orphansRemoved], [1, 1]);
  assert.equal(records.length, 1);
  await fs.access(path.join(dir, 'expired.upload'));
  await fs.access(path.join(dir, 'orphan.upload'));
  assert.deepEqual(parseCleanupMode([]), { dryRun: true });
  assert.deepEqual(parseCleanupMode(['--dry-run']), { dryRun: true });
  assert.deepEqual(parseCleanupMode(['--apply']), { dryRun: false });
  assert.throws(() => parseCleanupMode(['--apply', '--dry-run']), /either --dry-run.*--apply/);
});

test('retention configuration uses safe defaults and disables only on explicit false', () => {
  assert.deepEqual(uploadCleanupConfig({}), { draftRetentionHours: 24, savedRetentionDays: 0, intervalMinutes: 60, enabled: true, orphanGraceHours: 1 });
  assert.equal(uploadCleanupConfig({ ENABLE_UPLOAD_CLEANUP: 'false' }).enabled, false);
});
