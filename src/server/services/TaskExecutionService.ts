import type { Server } from 'socket.io';
import type { ChildProcess } from 'child_process';
import { TaskRunner, taskRunner, TaskEventData } from './TaskRunner';
import { taskRepository } from '../repositories/TaskRepository';
import { failureRepository } from '../repositories/FailureRepository';
import { parseTaskStatus } from '../utils/taskParser';
import type { ParsedTaskStatus, TaskStatusData } from '../../types/task.types';
import * as infoGatheringController from '../controllers/infoGathering';
import { isInfoGatheringData } from '../../types/task.types';

// Failure records attach the recent output of the task that failed.
const RECENT_LOG_LIMIT = 80;

export interface TaskExecutionResult {
  success: boolean;
  message: string;
  /** Set only when success is true. */
  process?: ChildProcess;
}

export type TaskStatusCallback = (
  status: 'STARTED' | 'COMPLETED' | 'COMPLETED_WITH_DATA' | 'FAILED',
  data: TaskStatusData,
  taskName: string
) => void;

export type TaskLogCallback = (message: string, level?: 'info' | 'error') => void;

export interface TaskExecutionOptions {
  io?: Server;
  onStatus?: TaskStatusCallback;
  onLog?: TaskLogCallback;
}

export class TaskExecutionService {
  private readonly runner: TaskRunner;
  private readonly tasks: typeof taskRepository;
  private readonly failures: typeof failureRepository;
  private readonly recentLogsByTask = new Map<string, string[]>();

  constructor(
    runner: TaskRunner = taskRunner,
    tasks: typeof taskRepository = taskRepository,
    failures: typeof failureRepository = failureRepository
  ) {
    this.runner = runner;
    this.tasks = tasks;
    this.failures = failures;
  }

  async execute(taskName: string, options: TaskExecutionOptions = {}): Promise<TaskExecutionResult> {
    const { io, onStatus, onLog } = options;

    const taskExists = await this.tasks.exists(taskName);
    if (!taskExists) {
      const message = `Task '${taskName}' not found.`;
      this.emitLog(message, 'error', onLog, io);
      return { success: false, message };
    }

    const child = this.runner.run(taskName, {
      onEvent: (event: TaskEventData) => {
        this.handleTaskEvent(event, taskName, io, onStatus, onLog);
      }
    });

    return {
      success: true,
      message: `Task ${taskName} started.`,
      process: child
    };
  }

  record(taskName: string | undefined, taskType: string | undefined, options: TaskExecutionOptions = {}): TaskExecutionResult {
    const { io, onLog } = options;

    const child = this.runner.record(taskName, taskType, {
      onEvent: (event: TaskEventData) => {
        this.handleRecorderEvent(event, onLog, io);
      }
    });

    return {
      success: true,
      message: 'Recorder started.',
      process: child
    };
  }

  setupLogin(options: TaskExecutionOptions = {}): TaskExecutionResult {
    const { io, onLog } = options;

    const child = this.runner.setupLogin({
      onEvent: (event: TaskEventData) => {
        this.handleSetupLoginEvent(event, onLog, io);
      }
    });

    return {
      success: true,
      message: 'Setup login started. Browser should open soon.',
      process: child
    };
  }

  private handleTaskEvent(
    event: TaskEventData,
    taskName: string,
    io?: Server,
    onStatus?: TaskStatusCallback,
    onLog?: TaskLogCallback
  ): void {
    const { type, data, code, error } = event;

    switch (type) {
      case 'stdout':
        if (data) {
          this.handleTaskStdout(data, taskName, io, onStatus, onLog);
        }
        break;

      case 'stderr':
        if (data) {
          this.emitLog(`[Task: ${taskName} ERROR] ${data}`, 'error', onLog, io);
        }
        break;

      case 'close':
        this.emitLog(`[Task: ${taskName}] process exited with code ${code}`, 'info', onLog, io);
        break;

      case 'error':
        this.emitLog(`[Task: ${taskName} SYSTEM ERROR] Failed to spawn process: ${error?.message}`, 'error', onLog, io);
        break;
    }
  }

  private handleTaskStdout(
    data: string,
    taskName: string,
    io?: Server,
    onStatus?: TaskStatusCallback,
    onLog?: TaskLogCallback
  ): void {
    const lines = data.split('\n');

    for (const line of lines) {
      if (!line.trim()) continue;

      const parsed = parseTaskStatus(line);
      if (parsed) {
        this.handleTaskStatus(parsed, taskName, io, onStatus, onLog);
      } else {
        this.emitLog(`[Task: ${taskName}] ${line}`, 'info', onLog, io);
      }
    }
  }

  private handleTaskStatus(
    parsed: ParsedTaskStatus,
    taskName: string,
    io?: Server,
    onStatus?: TaskStatusCallback,
    onLog?: TaskLogCallback
  ): void {
    const { status, data } = parsed;

    const currentTaskName = data.taskName || taskName;

    switch (status) {
      case 'STARTED':
        this.emitStatus('STARTED', data, currentTaskName, onStatus, io);
        if (io) {
          io.emit('task-started', { taskName: currentTaskName, timestamp: data.timestamp });
        }
        break;

      case 'COMPLETED':
        this.emitStatus('COMPLETED', data, currentTaskName, onStatus, io);
        if (io) {
          io.emit('task-completed', { taskName: currentTaskName, timestamp: data.timestamp });
        }
        this.emitLog(`[Task: ${currentTaskName}] ✓ Completed successfully`, 'info', onLog, io);
        break;

      case 'COMPLETED_WITH_DATA':
        // Task stdout is untrusted, so an incomplete payload is logged instead of stored.
        if (isInfoGatheringData(data)) {
          infoGatheringController.storeInfoGatheringResult(
            currentTaskName,
            data.data,
            data.metadata || {},
            io
          );
        } else {
          console.warn(`[Task: ${currentTaskName}] COMPLETED_WITH_DATA status missing data or metadata`);
        }
        this.emitStatus('COMPLETED_WITH_DATA', data, currentTaskName, onStatus, io);
        if (io) {
          io.emit('task-completed', {
            taskName: currentTaskName,
            timestamp: data.timestamp,
            hasData: true
          });
        }
        this.emitLog(`[Task: ${currentTaskName}] ✓ Completed with data`, 'info', onLog, io);
        break;

      case 'FAILED':
        void this.recordFailure(currentTaskName, data, io, onStatus, onLog);
        break;
    }
  }

  private async recordFailure(
    taskName: string,
    data: TaskStatusData,
    io?: Server,
    onStatus?: TaskStatusCallback,
    onLog?: TaskLogCallback
  ): Promise<void> {
    const recentLogs = this.recentLogsByTask.get(taskName) || [];
    const failure = await this.failures.record(
      taskName,
      data.errorType || 'unknown',
      data.errorMessage || 'Unknown error',
      {
        ...(data.errorContext || {}),
        recentLogs,
      }
    );

    if (io) {
      io.emit('failure-recorded', failure);
    }

    this.emitStatus('FAILED', data, taskName, onStatus, io);
    if (io) {
      io.emit('task-failed', {
        taskName,
        errorType: data.errorType,
        errorMessage: data.errorMessage,
        timestamp: data.timestamp
      });
    }
    this.emitLog(`[Task: ${taskName}] ✗ Failed: ${data.errorMessage || 'Unknown error'}`, 'error', onLog, io);
  }

  private handleRecorderEvent(event: TaskEventData, onLog?: TaskLogCallback, io?: Server): void {
    this.handleProcessEvent(event, 'Recorder', { logCloseOnNonZero: true, onLog, io });
  }

  private handleSetupLoginEvent(event: TaskEventData, onLog?: TaskLogCallback, io?: Server): void {
    this.handleProcessEvent(event, 'Setup Login', { logCloseAlways: true, onLog, io });
  }

  private handleProcessEvent(
    event: TaskEventData,
    processLabel: string,
    options: {
      logCloseOnNonZero?: boolean;
      logCloseAlways?: boolean;
      onLog?: TaskLogCallback;
      io?: Server;
    }
  ): void {
    const { type, data, code, error } = event;
    const { logCloseOnNonZero, logCloseAlways, onLog, io } = options;

    switch (type) {
      case 'stdout':
        if (data) {
          this.emitLog(`[${processLabel}] ${data}`, 'info', onLog, io);
        }
        break;
      case 'stderr':
        if (data) {
          this.emitLog(`[${processLabel} ERROR] ${data}`, 'error', onLog, io);
        }
        break;
      case 'error':
        this.emitLog(`[${processLabel} SYSTEM ERROR] Failed to spawn process: ${error?.message}`, 'error', onLog, io);
        break;
      case 'close':
        if (logCloseAlways) {
          this.emitLog(`[${processLabel}] Process finished`, 'info', onLog, io);
        } else if (logCloseOnNonZero && code !== 0) {
          this.emitLog(`[${processLabel}] Process exited with code ${code}`, 'info', onLog, io);
        }
        break;
    }
  }

  private emitStatus(
    status: 'STARTED' | 'COMPLETED' | 'COMPLETED_WITH_DATA' | 'FAILED',
    data: TaskStatusData,
    taskName: string,
    onStatus?: TaskStatusCallback,
    io?: Server
  ): void {
    if (onStatus) {
      onStatus(status, data, taskName);
    }
  }

  private rememberTaskLog(message: string): void {
    const match = message.match(/^\[Task: ([^\]]+)/);
    if (!match) {
      return;
    }

    const taskName = match[1].replace(/ (?:SYSTEM ERROR|ERROR)$/, '');
    const logs = this.recentLogsByTask.get(taskName) || [];
    logs.push(message);
    this.recentLogsByTask.set(taskName, logs.slice(-RECENT_LOG_LIMIT));
  }

  private emitLog(message: string, level: 'info' | 'error', onLog?: TaskLogCallback, io?: Server): void {
    this.rememberTaskLog(message);
    if (onLog) {
      onLog(message, level);
    }
    if (io) {
      io.emit('log', message);
    }
  }
}

export const taskExecutionService = new TaskExecutionService();
