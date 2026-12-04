import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'events';
import path from 'path';
import { ROOT, tmpDir } from './_helpers';

process.env.GHOST_RUNNER_DATA_DIR = tmpDir('retry');
process.env.GHOST_RUNNER_APP_ROOT = ROOT;

const reporter = require(path.join(ROOT, 'src/core/taskReporter'));
const parser = require(path.join(ROOT, 'src/server/utils/taskParser'));
const { TaskExecutionService } = require(path.join(ROOT, 'src/server/services/TaskExecutionService'));

function captureLog(fn: () => void): string {
  const lines: string[] = [];
  const original = console.log;
  console.log = (...args: unknown[]) => { lines.push(args.join(' ')); };
  try { fn(); } finally { console.log = original; }
  return lines.join('\n');
}

test('reportTaskRetrying prints a parseable RETRYING marker with taskName and attempt', () => {
  const out = captureLog(() => reporter.reportTaskRetrying('my-task', 3));
  const parsed = parser.parseTaskStatus(out.trim());
  assert.ok(parsed, 'marker must be recognised by the server parser');
  assert.equal(parsed.status, 'RETRYING');
  assert.equal(parsed.data.taskName, 'my-task');
  assert.equal(parsed.data.attempt, 3);
});

function runService(stdout: string) {
  const emitted: Array<{ event: string; payload: unknown }> = [];
  const io = { emit: (event: string, payload: unknown) => { emitted.push({ event, payload }); } };
  const recorded: unknown[] = [];
  const statuses: string[] = [];
  const runner = {
    run: (_name: string, options: { onEvent: (e: unknown) => void }) => {
      options.onEvent({ type: 'stdout', data: stdout });
      return new EventEmitter();
    },
  };
  const tasks = { exists: async () => true };
  const failures = { record: async (...args: unknown[]) => { recorded.push(args); return {}; } };
  const service = new TaskExecutionService(runner, tasks, failures);
  return service.execute('my-task', { io, onStatus: (s: string) => statuses.push(s) })
    .then(() => ({ emitted, recorded, statuses }));
}

test('server emits task-retrying with { taskName, attempt }', async () => {
  const out = captureLog(() => reporter.reportTaskRetrying('my-task', 2));
  const { emitted } = await runService(out + '\n');
  const ev = emitted.find((e) => e.event === 'task-retrying');
  assert.ok(ev, 'task-retrying event expected');
  assert.deepEqual(ev.payload, { taskName: 'my-task', attempt: 2 });
});

test('RETRYING is neither a completion nor a failure', async () => {
  const out = captureLog(() => reporter.reportTaskRetrying('my-task', 2));
  const { emitted, recorded } = await runService(out + '\n');
  assert.equal(recorded.length, 0, 'no failure may be recorded');
  assert.equal(emitted.some((e) => e.event === 'task-completed' || e.event === 'task-failed'), false);
});

test('regression: STARTED and COMPLETED markers still work', async () => {
  const out = captureLog(() => { reporter.reportTaskStarted('my-task'); reporter.reportTaskCompleted('my-task'); });
  const { emitted } = await runService(out + '\n');
  assert.ok(emitted.some((e) => e.event === 'task-started'));
  assert.ok(emitted.some((e) => e.event === 'task-completed'));
});
