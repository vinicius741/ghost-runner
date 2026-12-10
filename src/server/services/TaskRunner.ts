import { spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';
import { ROOT_DIR } from '../config';
import { shouldUseCompiledEntry } from '../../config/runtimePaths';
import { resolveSpawnCwd } from '../utils/spawnUtils';

export type TaskEventType = 'stdout' | 'stderr' | 'close' | 'error';

export interface TaskEventData {
  type: TaskEventType;
  data?: string;
  code?: number | null;
  error?: Error;
}

export interface TaskRunOptions {
  /** Defaults to ROOT_DIR. */
  cwd?: string;
  /** Defaults to true. */
  shell?: boolean;
  onEvent?: (event: TaskEventData) => void;
}

export class TaskRunner {
  private readonly defaultCwd: string;

  constructor(cwd: string = ROOT_DIR) {
    this.defaultCwd = cwd;
  }

  run(taskName: string, options: TaskRunOptions = {}): ChildProcess {
    const { cwd = this.defaultCwd, onEvent } = options;
    const spawnConfig = this.resolveSpawnConfig(cwd, {
      compiledEntry: path.join('dist', 'src', 'core', 'index.js'),
      sourceEntry: path.join('src', 'core', 'index.ts'),
      entryArgs: [`--task=${taskName}`],
      pnpmArgs: ['run', 'bot', '--', `--task=${taskName}`],
    });

    const child: ChildProcess = spawn(spawnConfig.command, spawnConfig.args, {
      cwd: resolveSpawnCwd(cwd),
      shell: options.shell ?? spawnConfig.shell,
      env: this.resolveSpawnEnv(spawnConfig.command),
    });

    if (onEvent) {
      this.setupEventHandlers(child, taskName, onEvent);
    }

    return child;
  }

  record(taskName: string | undefined, taskType: string | undefined, options: TaskRunOptions = {}): ChildProcess {
    const { cwd = this.defaultCwd, onEvent } = options;

    const args: string[] = ['run', 'record'];
    const entryArgs: string[] = [];

    if (taskName && taskType) {
      args.push('--');
      args.push(`--name=${taskName}`);
      args.push(`--type=${taskType}`);

      entryArgs.push(`--name=${taskName}`);
      entryArgs.push(`--type=${taskType}`);
    }

    const spawnConfig = this.resolveSpawnConfig(cwd, {
      compiledEntry: path.join('dist', 'src', 'core', 'record-new-task.js'),
      sourceEntry: path.join('src', 'core', 'record-new-task.ts'),
      entryArgs,
      pnpmArgs: args,
    });
    const child: ChildProcess = spawn(spawnConfig.command, spawnConfig.args, {
      cwd: resolveSpawnCwd(cwd),
      shell: options.shell ?? spawnConfig.shell,
      env: this.resolveSpawnEnv(spawnConfig.command),
    });

    if (onEvent) {
      this.setupEventHandlers(child, 'Recorder', onEvent);
    }

    return child;
  }

  setupLogin(options: TaskRunOptions = {}): ChildProcess {
    const { cwd = this.defaultCwd, onEvent } = options;
    const spawnConfig = this.resolveSpawnConfig(cwd, {
      compiledEntry: path.join('dist', 'src', 'utils', 'run-setup-login.js'),
      sourceEntry: path.join('src', 'utils', 'run-setup-login.ts'),
      entryArgs: [],
      pnpmArgs: ['run', 'setup-login'],
    });

    const child: ChildProcess = spawn(spawnConfig.command, spawnConfig.args, {
      cwd: resolveSpawnCwd(cwd),
      shell: options.shell ?? spawnConfig.shell,
      env: this.resolveSpawnEnv(spawnConfig.command),
    });

    if (onEvent) {
      this.setupEventHandlers(child, 'Setup Login', onEvent);
    }

    return child;
  }

  private setupEventHandlers(child: ChildProcess, taskName: string, onEvent: (event: TaskEventData) => void): void {
    child.stdout?.on('data', (data: Buffer) => {
      onEvent({ type: 'stdout', data: data.toString() });
    });

    child.stderr?.on('data', (data: Buffer) => {
      onEvent({ type: 'stderr', data: data.toString() });
    });

    child.on('error', (err: Error) => {
      console.error(`[${taskName}] Spawn error:`, err);
      onEvent({ type: 'error', error: err });
    });

    child.on('close', (code: number | null) => {
      onEvent({ type: 'close', code });
    });
  }

  /**
   * Sends `signal`. With a timeout, escalates to SIGKILL if the process has not exited in time.
   * Resolves false only when the signal could not be sent.
   */
  async terminate(child: ChildProcess, signal: NodeJS.Signals = 'SIGTERM', timeout?: number): Promise<boolean> {
    return new Promise((resolve) => {
      const forceKillTimeout = timeout
        ? setTimeout(() => {
            if (child.pid) {
              child.kill('SIGKILL');
            }
          }, timeout)
        : undefined;

      child.once('exit', () => {
        if (forceKillTimeout) {
          clearTimeout(forceKillTimeout);
        }
        resolve(true);
      });

      const killed = child.kill(signal);
      if (!killed) {
        if (forceKillTimeout) {
          clearTimeout(forceKillTimeout);
        }
        resolve(false);
      }
    });
  }

  isRunning(child: ChildProcess): boolean {
    return child.exitCode === null && !child.killed;
  }

  private resolveSpawnConfig(
    cwd: string,
    config: {
      compiledEntry: string;
      sourceEntry: string;
      entryArgs: string[];
      pnpmArgs: string[];
    }
  ): { command: string; args: string[]; shell: boolean } {
    const compiledPath = path.join(cwd, config.compiledEntry);
    if (shouldUseCompiledEntry(compiledPath)) {
      return {
        command: process.execPath,
        args: [compiledPath, ...config.entryArgs],
        shell: false,
      };
    }

    const sourcePath = path.join(cwd, config.sourceEntry);
    const tsxBin = path.join(cwd, 'node_modules', '.bin', 'tsx');
    if (fs.existsSync(sourcePath) && fs.existsSync(tsxBin)) {
      return {
        command: tsxBin,
        args: [sourcePath, ...config.entryArgs],
        shell: false,
      };
    }

    return {
      command: 'pnpm',
      args: config.pnpmArgs,
      shell: true,
    };
  }

  // In the Electron binary, ELECTRON_RUN_AS_NODE makes process.execPath behave as plain Node.
  private resolveSpawnEnv(command: string): NodeJS.ProcessEnv {
    if (command === process.execPath && process.versions.electron) {
      return { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
    }

    return process.env;
  }
}

export const taskRunner = new TaskRunner();
