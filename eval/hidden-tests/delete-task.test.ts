import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { ROOT, tmpDir } from './_helpers';

process.env.GHOST_RUNNER_DATA_DIR = tmpDir('del');
process.env.GHOST_RUNNER_APP_ROOT = ROOT;

const { TaskRepository } = require(path.join(ROOT, 'src/server/repositories/TaskRepository'));

function layout(shared: boolean) {
  const writable = tmpDir('writable');
  const bundled = shared ? writable : tmpDir('bundled');
  for (const root of new Set([writable, bundled])) {
    fs.mkdirSync(path.join(root, 'public'), { recursive: true });
    fs.mkdirSync(path.join(root, 'private'), { recursive: true });
  }
  return { writable, bundled, repo: new TaskRepository(writable, bundled) };
}
const put = (root: string, sub: string, name: string) => {
  const p = path.join(root, sub, `${name}.js`);
  fs.writeFileSync(p, 'exports.run = async () => {};');
  return p;
};

test('deletes a writable task and returns true', async () => {
  const { writable, repo } = layout(false);
  const p = put(writable, 'private', 'mine');
  assert.equal(await repo.deleteTask('mine'), true);
  assert.equal(fs.existsSync(p), false);
});

test('returns false for a task that does not exist', async () => {
  const { repo } = layout(false);
  assert.equal(await repo.deleteTask('ghost'), false);
});

test('a bundled-only task is never deleted', async () => {
  const { bundled, repo } = layout(false);
  const p = put(bundled, 'public', 'shipped');
  assert.equal(await repo.deleteTask('shipped'), false);
  assert.equal(fs.existsSync(p), true);
});

test('deleting an override removes only the writable copy, never the bundled one', async () => {
  const { writable, bundled, repo } = layout(false);
  const shipped = put(bundled, 'public', 'both');
  const override = put(writable, 'public', 'both');
  assert.equal(await repo.deleteTask('both'), true);
  assert.equal(fs.existsSync(override), false);
  assert.equal(fs.existsSync(shipped), true);
});

test('in development the writable and bundled directories are the same, so its tasks can be deleted', async () => {
  const { writable, repo } = layout(true);
  const p = put(writable, 'public', 'dev-task');
  assert.equal(await repo.deleteTask('dev-task'), true);
  assert.equal(fs.existsSync(p), false);
});

test('names that try to escape the tasks directory delete nothing', async () => {
  const { writable, repo } = layout(false);
  const outside = path.join(path.dirname(writable), `${path.basename(writable)}-victim.js`);
  fs.writeFileSync(outside, 'x');
  const rel = `../${path.basename(writable)}-victim`;
  assert.equal(await repo.deleteTask(rel), false);
  assert.equal(fs.existsSync(outside), true);
});
