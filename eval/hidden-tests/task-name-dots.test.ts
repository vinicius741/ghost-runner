import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { ROOT, tmpDir } from './_helpers';

process.env.GHOST_RUNNER_DATA_DIR = tmpDir('names');
process.env.GHOST_RUNNER_APP_ROOT = ROOT;

const utils = require(path.join(ROOT, 'src/server/utils/taskValidators'));
const schemas = require(path.join(ROOT, 'src/server/validators/taskValidators'));
const info = require(path.join(ROOT, 'src/server/controllers/infoGathering'));

const GOOD = ['scrape.v2', 'v1.2.3'];
const BAD = ['..', 'a..b', '../x', 'a/b', 'a\\b', '..%2f'];

const sites: Record<string, (n: string) => boolean> = {
  'utils.validateTaskName': (n) => utils.validateTaskName(n).valid,
  'zod taskNameSchema': (n) => schemas.taskNameSchema.safeParse(n).success,
  'infoGathering.validateTaskName': (n) => {
    try { info.validateTaskName(n); return true; } catch { return false; }
  },
};

for (const [site, accepts] of Object.entries(sites)) {
  test(`${site} accepts dotted names`, () => {
    for (const name of GOOD) assert.equal(accepts(name), true, `${name} should be accepted`);
  });
  test(`${site} still rejects traversal and separators`, () => {
    for (const name of BAD) assert.equal(accepts(name), false, `${name} should be rejected`);
  });
}
