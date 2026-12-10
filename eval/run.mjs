#!/usr/bin/env node
// Runs each task in tasks.json against a git ref, several times, with a weak model.
// Every run gets a fresh detached worktree with the eval directory removed, so the
// hidden tests cannot leak. Grading copies the hidden test in afterwards and runs it.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EVAL_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(EVAL_DIR, '..');
const RUN_TIMEOUT_MS = 12 * 60 * 1000;
const GRADE_TIMEOUT_MS = 3 * 60 * 1000;

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v = 'true'] = a.replace(/^--/, '').split('=');
    return [k, v];
  })
);
const ref = args.ref ?? 'HEAD';
const label = args.label ?? 'run';
const reps = Number(args.reps ?? 4);
const model = args.model ?? 'haiku';
const concurrency = Number(args.concurrency ?? 2);
const outFile = args.out ?? path.join(os.tmpdir(), `gr-eval-${label}.json`);
// Directory of <task-id>.patch files applied instead of calling the model; used to prove each hidden test is passable.
const solutions = args.solutions;
const allTasks = JSON.parse(fs.readFileSync(path.join(EVAL_DIR, 'tasks.json'), 'utf8'));
const tasks = args.tasks ? allTasks.filter((t) => args.tasks.split(',').includes(t.id)) : allTasks;

const git = (cwd, ...a) => spawnSync('git', a, { cwd, encoding: 'utf8' });

function prepareWorktree(task, rep) {
  const dir = path.join(os.tmpdir(), 'gr-eval-wt', `${label}-${task.id}-${rep}`);
  git(REPO, 'worktree', 'remove', '--force', dir);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const res = git(REPO, 'worktree', 'add', '--detach', dir, ref);
  if (res.status !== 0) throw new Error(res.stderr);
  // The eval directory must not exist where the agent can read it.
  fs.rmSync(path.join(dir, 'eval'), { recursive: true, force: true });
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(dir, 'node_modules'));
  fs.symlinkSync(path.join(REPO, 'frontend', 'node_modules'), path.join(dir, 'frontend', 'node_modules'));
  return dir;
}

function runModel(dir, prompt) {
  return new Promise((resolve) => {
    const child = spawn(
      'claude',
      [
        '-p',
        '--model', model,
        '--output-format', 'json',
        '--permission-mode', 'acceptEdits',
        '--allowedTools', 'Read', 'Edit', 'Write', 'Glob', 'Grep',
        'Bash(ls:*)', 'Bash(cat:*)', 'Bash(node:*)', 'Bash(npx tsx:*)',
        '--no-session-persistence',
        '--setting-sources', 'project',
        '--max-budget-usd', '2',
      ],
      { cwd: dir, env: { ...process.env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' } }
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), RUN_TIMEOUT_MS);
    child.on('close', (code) => {
      clearTimeout(timer);
      let parsed = null;
      try { parsed = JSON.parse(stdout); } catch { /* keep raw */ }
      resolve({ code, parsed, stderr: stderr.slice(-500) });
    });
    child.stdin.end(prompt);
  });
}

function grade(dir, task) {
  if (task.runner === 'vitest') return gradeVitest(dir, task);
  fs.cpSync(path.join(EVAL_DIR, 'hidden-tests'), path.join(dir, '__eval__'), { recursive: true });
  const res = spawnSync(
    path.join(dir, 'node_modules', '.bin', 'tsx'),
    ['--test', path.join('__eval__', task.test)],
    { cwd: dir, encoding: 'utf8', timeout: GRADE_TIMEOUT_MS }
  );
  const out = `${res.stdout}\n${res.stderr}`;
  const num = (name) => Number((out.match(new RegExp(`^ℹ ${name} (\\d+)`, 'm')) ?? [])[1] ?? 0);
  const pass = num('pass');
  const total = num('tests');
  return { pass, total, ok: total > 0 && pass === total, tail: out.slice(-1500) };
}

function gradeVitest(dir, task) {
  const evalDir = path.join(dir, 'frontend', 'src', '__eval__');
  fs.mkdirSync(evalDir, { recursive: true });
  fs.copyFileSync(path.join(EVAL_DIR, 'hidden-tests', task.test), path.join(evalDir, task.test));
  const res = spawnSync(
    path.join(dir, 'frontend', 'node_modules', '.bin', 'vitest'),
    ['run', path.join('src', '__eval__', task.test)],
    { cwd: path.join(dir, 'frontend'), encoding: 'utf8', timeout: GRADE_TIMEOUT_MS, env: { ...process.env, CI: '1' } }
  );
  const out = `${res.stdout}\n${res.stderr}`;
  const line = (out.match(/^\s*Tests\s+(.*)$/m) ?? [])[1] ?? '';
  const count = (word) => Number((line.match(new RegExp(`(\\d+) ${word}`)) ?? [])[1] ?? 0);
  const pass = count('passed');
  const total = pass + count('failed');
  return { pass, total, ok: total > 0 && pass === total, tail: out.slice(-1500) };
}

async function runOne(task, rep) {
  const dir = prepareWorktree(task, rep);
  const started = Date.now();
  let modelResult;
  if (solutions) {
    const patch = path.join(solutions, `${task.id}.patch`);
    const applied = fs.existsSync(patch) ? git(dir, 'apply', patch) : { status: 1, stderr: 'no patch' };
    modelResult = { code: applied.status, parsed: null, stderr: applied.stderr };
  } else {
    modelResult = await runModel(dir, task.prompt);
  }
  git(dir, 'add', '-A', '--', '.', ':!node_modules', ':!frontend/node_modules');
  const diffstat = git(dir, 'diff', '--cached', '--stat').stdout;
  const patchText = git(dir, 'diff', '--cached').stdout;
  const graded = grade(dir, task);
  const p = modelResult.parsed ?? {};
  const record = {
    task: task.id, rep, ref, label, model,
    ok: graded.ok, pass: graded.pass, total: graded.total,
    cost_usd: p.total_cost_usd ?? null, turns: p.num_turns ?? null,
    seconds: Math.round((Date.now() - started) / 1000),
    is_error: p.is_error ?? modelResult.code !== 0,
    diffstat: diffstat.trim(), patch: patchText, grade_tail: graded.ok ? '' : graded.tail,
    agent_stderr: modelResult.stderr,
  };
  git(REPO, 'worktree', 'remove', '--force', dir);
  return record;
}

const jobs = tasks.flatMap((t) => Array.from({ length: reps }, (_, i) => [t, i + 1]));
const results = [];
let next = 0;
async function worker() {
  while (next < jobs.length) {
    const [task, rep] = jobs[next++];
    try {
      const r = await runOne(task, rep);
      results.push(r);
      console.log(`${label} ${task.id}#${rep}: ${r.pass}/${r.total} ${r.ok ? 'PASS' : 'fail'} cost=${r.cost_usd} turns=${r.turns} ${r.seconds}s`);
    } catch (err) {
      console.log(`${label} ${task.id}#${rep}: HARNESS ERROR ${err.message}`);
      results.push({ task: task.id, rep, ref, label, ok: false, pass: 0, total: 0, harness_error: String(err.message) });
    }
    fs.writeFileSync(outFile, JSON.stringify(results, null, 2));
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));

console.log('\n' + 'task'.padEnd(22) + 'full-pass  subtest-score');
for (const t of tasks) {
  const rs = results.filter((r) => r.task === t.id);
  const full = rs.filter((r) => r.ok).length;
  const sub = rs.reduce((a, r) => a + (r.total ? r.pass / r.total : 0), 0) / (rs.length || 1);
  console.log(`${t.id.padEnd(22)}${full}/${rs.length}        ${(sub * 100).toFixed(0)}%`);
}
const done = results.filter((r) => !r.harness_error);
console.log(`TOTAL full-pass ${done.filter((r) => r.ok).length}/${done.length}; cost $${done.reduce((a, r) => a + (r.cost_usd ?? 0), 0).toFixed(2)}`);
