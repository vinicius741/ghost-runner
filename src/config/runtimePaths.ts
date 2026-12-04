import fs from 'fs';
import path from 'path';

const DEFAULT_SETTINGS = {
  geolocation: { latitude: -23.55052, longitude: -46.633308 },
  headless: false,
  browserChannel: 'chrome',
};

const DEFAULT_INFO_GATHERING = {
  version: 1,
  tasks: {},
};

function resolveProjectRoot(): string {
  if (process.env.GHOST_RUNNER_APP_ROOT) {
    return path.resolve(process.env.GHOST_RUNNER_APP_ROOT);
  }

  let currentDir = __dirname;
  for (let i = 0; i < 8; i += 1) {
    const candidate = currentDir;
    if (fs.existsSync(path.join(candidate, 'package.json'))) {
      return candidate;
    }
    currentDir = path.resolve(currentDir, '..');
  }

  if (fs.existsSync(path.join(process.cwd(), 'package.json'))) {
    return process.cwd();
  }

  return process.cwd();
}

function copyMissingFiles(sourceDir: string, targetDir: string): void {
  if (!fs.existsSync(sourceDir)) {
    return;
  }

  const entries = fs.readdirSync(sourceDir, { withFileTypes: true });
  for (const entry of entries) {
    const sourcePath = path.join(sourceDir, entry.name);
    const targetPath = path.join(targetDir, entry.name);

    if (entry.isDirectory()) {
      if (!fs.existsSync(targetPath)) {
        fs.mkdirSync(targetPath, { recursive: true });
      }
      copyMissingFiles(sourcePath, targetPath);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    if (!fs.existsSync(targetPath)) {
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.copyFileSync(sourcePath, targetPath);
    }
  }
}

function ensureJsonFile(filePath: string, fallbackValue: unknown): void {
  if (fs.existsSync(filePath)) {
    return;
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(fallbackValue, null, 2));
}

/** First run: starts from the bundled state file when there is one, otherwise from `fallbackValue`. Never overwrites an existing file. */
function seedStateFile(targetPath: string, bundledPath: string, fallbackValue: unknown): void {
  if (!fs.existsSync(targetPath) && fs.existsSync(bundledPath)) {
    fs.copyFileSync(bundledPath, targetPath);
  } else {
    ensureJsonFile(targetPath, fallbackValue);
  }
}

function ensureTextFile(filePath: string, fallbackContent: string): void {
  if (fs.existsSync(filePath)) {
    return;
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, fallbackContent, 'utf8');
}

export const APP_ROOT = resolveProjectRoot();
export const DATA_ROOT = process.env.GHOST_RUNNER_DATA_DIR
  ? path.resolve(process.env.GHOST_RUNNER_DATA_DIR)
  : APP_ROOT;

export const TASKS_DIR = path.join(DATA_ROOT, 'tasks');
export const USER_DATA_DIR = path.join(DATA_ROOT, 'user_data');
export const SETTINGS_FILE = path.join(DATA_ROOT, 'settings.json');
export const SCHEDULE_FILE = path.join(DATA_ROOT, 'schedule.json');
export const FAILURES_FILE = path.join(DATA_ROOT, 'failures.json');
export const INFO_GATHERING_FILE = path.join(DATA_ROOT, 'info-gathering.json');
export const LOG_FILE = path.join(DATA_ROOT, 'scheduler.log');
export const FAILURE_ARTIFACTS_DIR = path.join(DATA_ROOT, 'failure-artifacts');

export const FRONTEND_DIST_DIR = path.join(APP_ROOT, 'frontend', 'dist');
export const SERVER_PUBLIC_DIR = path.join(APP_ROOT, 'src', 'server', 'public');

/**
 * Express.static cannot serve from the virtual ASAR filesystem, so production
 * Electron builds must point at the asarUnpack copy of the frontend.
 */
export function getFrontendDistDir(appRoot: string = APP_ROOT): string {
  if (!process.versions.electron) {
    return path.join(appRoot, 'frontend', 'dist');
  }

  const unpackedRoot = appRoot.replace('app.asar', 'app.asar.unpacked');
  const unpackedFrontend = path.join(unpackedRoot, 'frontend', 'dist');

  if (fs.existsSync(path.join(unpackedFrontend, 'index.html'))) {
    return unpackedFrontend;
  }

  return path.join(appRoot, 'frontend', 'dist');
}

export const BUNDLED_TASKS_DIR = path.join(APP_ROOT, 'tasks');
export const BUNDLED_SETTINGS_FILE = path.join(APP_ROOT, 'settings.json');
export const BUNDLED_SCHEDULE_FILE = path.join(APP_ROOT, 'schedule.json');
export const BUNDLED_FAILURES_FILE = path.join(APP_ROOT, 'failures.json');
export const BUNDLED_INFO_GATHERING_FILE = path.join(APP_ROOT, 'info-gathering.json');

export type TaskRootSearchOrder = 'writable-first' | 'bundled-first';

/** Unique task roots in precedence order. In development the writable and bundled directories are the same, so there is a single root. */
export function getTaskRoots(
  writableTasksDir: string = TASKS_DIR,
  bundledTasksDir: string = BUNDLED_TASKS_DIR,
  order: TaskRootSearchOrder = 'writable-first'
): string[] {
  const writableResolved = path.resolve(writableTasksDir);
  const bundledResolved = path.resolve(bundledTasksDir);

  if (writableResolved === bundledResolved) {
    return [writableTasksDir];
  }

  return order === 'bundled-first'
    ? [bundledTasksDir, writableTasksDir]
    : [writableTasksDir, bundledTasksDir];
}

let initialized = false;

export function shouldUseCompiledEntry(compiledPath: string): boolean {
  if (!fs.existsSync(compiledPath)) {
    return false;
  }

  if (process.env.GHOST_RUNNER_USE_COMPILED === '1') {
    return true;
  }

  if (process.env.NODE_ENV === 'production') {
    return true;
  }

  return Boolean(process.versions.electron);
}

export function initializeRuntimeStorage(): void {
  if (initialized) {
    return;
  }

  fs.mkdirSync(TASKS_DIR, { recursive: true });
  fs.mkdirSync(path.join(TASKS_DIR, 'public'), { recursive: true });
  fs.mkdirSync(path.join(TASKS_DIR, 'private'), { recursive: true });
  fs.mkdirSync(USER_DATA_DIR, { recursive: true });
  fs.mkdirSync(FAILURE_ARTIFACTS_DIR, { recursive: true });

  copyMissingFiles(path.join(BUNDLED_TASKS_DIR, 'public'), path.join(TASKS_DIR, 'public'));
  copyMissingFiles(path.join(BUNDLED_TASKS_DIR, 'private'), path.join(TASKS_DIR, 'private'));

  seedStateFile(SETTINGS_FILE, BUNDLED_SETTINGS_FILE, DEFAULT_SETTINGS);
  seedStateFile(SCHEDULE_FILE, BUNDLED_SCHEDULE_FILE, []);
  seedStateFile(FAILURES_FILE, BUNDLED_FAILURES_FILE, []);
  seedStateFile(INFO_GATHERING_FILE, BUNDLED_INFO_GATHERING_FILE, DEFAULT_INFO_GATHERING);

  ensureTextFile(LOG_FILE, '');

  initialized = true;
}
