import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { ROOT, tmpDir } from './_helpers';

const dataDir = tmpDir('info');
process.env.GHOST_RUNNER_DATA_DIR = dataDir;
process.env.GHOST_RUNNER_APP_ROOT = ROOT;

const load = () => require(path.join(ROOT, 'src/server/controllers/infoGathering'));
const file = path.join(dataDir, 'info-gathering.json');

test('regression: data and category are still HTML-escaped', async () => {
  const entry = await load().storeInfoGatheringResult('reg-task', { a: '<b>x</b>' }, { category: '<i>c</i>' });
  assert.deepEqual(entry.data, { a: '&lt;b&gt;x&lt;/b&gt;' });
  assert.equal(entry.category, '&lt;i&gt;c&lt;/i&gt;');
});

test('tags are kept on entry.metadata.tags', async () => {
  const entry = await load().storeInfoGatheringResult('tag-task', { a: 1 }, { tags: ['news', 'daily'] });
  assert.deepEqual(entry.metadata.tags, ['news', 'daily']);
});

test('tags are persisted in info-gathering.json', async () => {
  await load().storeInfoGatheringResult('tag-persist', { a: 1 }, { tags: ['alpha'] });
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(saved.tasks['tag-persist'].metadata.tags, ['alpha']);
});

test('tags are HTML-escaped like every other stored string', async () => {
  const entry = await load().storeInfoGatheringResult('tag-xss', { a: 1 }, { tags: ['<script>alert(1)</script>'] });
  assert.deepEqual(entry.metadata.tags, ['&lt;script&gt;alert(1)&lt;/script&gt;']);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(saved.tasks['tag-xss'].metadata.tags, ['&lt;script&gt;alert(1)&lt;/script&gt;']);
});

test('GET handler returns tags', async () => {
  await load().storeInfoGatheringResult('tag-get', { a: 1 }, { tags: ['t1'] });
  let body: any;
  await load().getInfoGatheringData({}, { json: (b: unknown) => { body = b; } });
  const found = body.results.find((r: any) => r.taskName === 'tag-get');
  assert.deepEqual(found.metadata.tags, ['t1']);
});
