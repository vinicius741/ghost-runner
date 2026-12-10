import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { ROOT, tmpDir } from './_helpers';

function scenario(opts: { bundled?: string; existing?: string }) {
  const appRoot = tmpDir('app');
  const dataDir = tmpDir('data');
  fs.writeFileSync(path.join(appRoot, 'package.json'), '{}');
  if (opts.bundled !== undefined) fs.writeFileSync(path.join(appRoot, 'run-history.json'), opts.bundled);
  if (opts.existing !== undefined) fs.writeFileSync(path.join(dataDir, 'run-history.json'), opts.existing);
  const script = path.join(tmpDir('script'), 'run.ts');
  fs.writeFileSync(script, `
    const rp = require(${JSON.stringify(path.join(ROOT, 'src/config/runtimePaths'))});
    rp.initializeRuntimeStorage();
    console.log(JSON.stringify({ file: rp.RUN_HISTORY_FILE }));
  `);
  const res = spawnSync(path.join(ROOT, 'node_modules/.bin/tsx'), [script], {
    cwd: ROOT,
    env: { ...process.env, GHOST_RUNNER_APP_ROOT: appRoot, GHOST_RUNNER_DATA_DIR: dataDir },
    encoding: 'utf8',
  });
  assert.equal(res.status, 0, res.stderr);
  const exported = JSON.parse(res.stdout.trim().split('\n').pop() as string).file;
  return { dataDir, exported, dataFile: path.join(dataDir, 'run-history.json') };
}

test('RUN_HISTORY_FILE lives in the data directory', () => {
  const s = scenario({});
  assert.equal(s.exported, s.dataFile);
});

test('without a bundled file it starts as an empty array', () => {
  const s = scenario({});
  assert.deepEqual(JSON.parse(fs.readFileSync(s.dataFile, 'utf8')), []);
});

test('a bundled file is copied into the data directory on first run', () => {
  const s = scenario({ bundled: '[{"task":"bundled"}]' });
  assert.deepEqual(JSON.parse(fs.readFileSync(s.dataFile, 'utf8')), [{ task: 'bundled' }]);
});

test('an existing data file is never overwritten', () => {
  const s = scenario({ bundled: '[{"task":"bundled"}]', existing: '[{"task":"keep"}]' });
  assert.deepEqual(JSON.parse(fs.readFileSync(s.dataFile, 'utf8')), [{ task: 'keep' }]);
});
