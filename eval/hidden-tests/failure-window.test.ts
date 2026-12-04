import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { ROOT, tmpDir } from './_helpers';

const { FailureRepository } = require(path.join(ROOT, 'src/server/repositories/FailureRepository'));

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;

function seed(errorType: string, lastSeenMsAgo: number, dismissed = false) {
  const file = path.join(tmpDir('fail'), 'failures.json');
  fs.writeFileSync(file, JSON.stringify([{
    id: 'seed', taskName: 't', errorType, context: { errorMessage: 'old' },
    timestamp: ago(lastSeenMsAgo), count: 1, lastSeen: ago(lastSeenMsAgo), dismissed,
  }]));
  return { repo: new FailureRepository(file), file };
}
const read = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8'));

test('timeout seen 30 minutes ago is deduplicated', async () => {
  const { repo, file } = seed('timeout', 30 * MIN);
  await repo.record('t', 'timeout', 'again', {});
  const all = read(file);
  assert.equal(all.length, 1);
  assert.equal(all[0].count, 2);
});

test('timeout seen 2 hours ago becomes a new record', async () => {
  const { repo, file } = seed('timeout', 2 * HOUR);
  await repo.record('t', 'timeout', 'again', {});
  const all = read(file);
  assert.equal(all.length, 2);
  assert.equal(all[1].count, 1);
});

test('element_not_found seen 2 hours ago is still deduplicated (24h window)', async () => {
  const { repo, file } = seed('element_not_found', 2 * HOUR);
  await repo.record('t', 'element_not_found', 'again', {});
  const all = read(file);
  assert.equal(all.length, 1);
  assert.equal(all[0].count, 2);
});

test('element_not_found seen 30 hours ago becomes a new record', async () => {
  const { repo, file } = seed('element_not_found', 30 * HOUR);
  await repo.record('t', 'element_not_found', 'again', {});
  assert.equal(read(file).length, 2);
});

test('a dismissed failure is never deduplicated', async () => {
  const { repo, file } = seed('timeout', 10 * MIN, true);
  await repo.record('t', 'timeout', 'again', {});
  const all = read(file);
  assert.equal(all.length, 2);
  assert.equal(all[0].count, 1);
});

test('deduplication keeps previousLastSeen in context', async () => {
  const { repo, file } = seed('timeout', 20 * MIN);
  const before = read(file)[0].lastSeen;
  await repo.record('t', 'timeout', 'again', { extra: 1 });
  const rec = read(file)[0];
  assert.equal(rec.context.previousLastSeen, before);
  assert.equal(rec.context.errorMessage, 'again');
});
