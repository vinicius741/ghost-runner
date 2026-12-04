import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { ROOT, tmpDir } from './_helpers';

process.env.GHOST_RUNNER_DATA_DIR = tmpDir('captcha');
process.env.GHOST_RUNNER_APP_ROOT = ROOT;

const errors = require(path.join(ROOT, 'src/core/errors'));
const reporter = require(path.join(ROOT, 'src/core/taskReporter'));
const parser = require(path.join(ROOT, 'src/server/utils/taskParser'));
const { FailureRepository } = require(path.join(ROOT, 'src/server/repositories/FailureRepository'));

function captureLog(fn: () => void): string {
  const lines: string[] = [];
  const original = console.log;
  console.log = (...args: unknown[]) => { lines.push(args.join(' ')); };
  try { fn(); } finally { console.log = original; }
  return lines.join('\n');
}

test('CaptchaDetectedError is a TaskError with errorType captcha_detected', () => {
  const err = new errors.CaptchaDetectedError('https://example.com/login', 'my-task');
  assert.equal(err.errorType, 'captcha_detected');
  assert.equal(err.taskName, 'my-task');
  assert.equal(err.toJSON().errorType, 'captcha_detected');
  assert.match(err.message, /example\.com\/login/);
});

test('isTaskError recognises CaptchaDetectedError', () => {
  assert.equal(errors.isTaskError(new errors.CaptchaDetectedError('https://x.test', 't')), true);
});

test('a captcha failure is reported with errorType captcha_detected', () => {
  const err = new errors.CaptchaDetectedError('https://x.test', 'my-task');
  const out = captureLog(() => reporter.reportTaskFailed('my-task', err));
  const parsed = parser.parseTaskStatus(out.trim().split('\n').pop() as string);
  assert.equal(parsed.status, 'FAILED');
  assert.equal(parsed.data.errorType, 'captcha_detected');
});

test('the server records the failure under captcha_detected, not unknown', async () => {
  const file = path.join(tmpDir('fail'), 'failures.json');
  const repo = new FailureRepository(file);
  const rec = await repo.record('my-task', 'captcha_detected', 'captcha', {});
  assert.equal(rec.errorType, 'captcha_detected');
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8'))[0].errorType, 'captcha_detected');
});

test('the dashboard has a dedicated label for captcha_detected', () => {
  const lib = require(path.join(ROOT, 'frontend/src/lib/failureTypes'));
  assert.equal(lib.getFailureType('captcha_detected').label, 'Captcha detected');
});

test('regression: unknown error types are still coerced to unknown', async () => {
  const repo = new FailureRepository(path.join(tmpDir('fail'), 'failures.json'));
  const rec = await repo.record('my-task', 'something_else', 'x', {});
  assert.equal(rec.errorType, 'unknown');
});
