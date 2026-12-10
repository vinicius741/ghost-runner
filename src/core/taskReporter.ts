import { isTaskError, type TaskError } from './errors';

const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type TaskStatus = 'STARTED' | 'COMPLETED' | 'COMPLETED_WITH_DATA' | 'FAILED';

export interface TaskResult {
  success: boolean;
  taskName: string;
  timestamp: string;
  errorType?: string;
  errorContext?: Record<string, unknown>;
  errorMessage?: string;
}

// Wire format: src/server/utils/taskParser.ts matches this exact prefix on stdout.
const STATUS_PREFIX = '[TASK_STATUS:';

function emitStatus(status: TaskStatus, taskName: string, extraData?: Record<string, unknown>): void {
  if (status === 'FAILED' && extraData) {
    console.log(`${STATUS_PREFIX}${status}]${JSON.stringify({ taskName, ...extraData })}`);
  } else if (status === 'STARTED') {
    console.log(`${STATUS_PREFIX}${status}]${JSON.stringify({ taskName })}`);
  } else {
    console.log(`${STATUS_PREFIX}${status}]${JSON.stringify({ taskName, timestamp: new Date().toISOString() })}`);
  }
}

export function reportTaskStarted(taskName: string): void {
  emitStatus('STARTED', taskName);
}

export function reportTaskCompleted(taskName: string): void {
  emitStatus('COMPLETED', taskName);
}

export function reportTaskFailed(taskName: string, error: unknown): void {
  const timestamp = new Date().toISOString();

  if (isTaskError(error)) {
    emitStatus('FAILED', taskName, {
      errorType: error.errorType,
      errorMessage: error.message,
      errorContext: error.toJSON(),
      timestamp,
    });
  } else if (error instanceof Error) {
    const failureContext = (error as Error & { ghostRunnerFailureContext?: Record<string, unknown> }).ghostRunnerFailureContext || {};
    emitStatus('FAILED', taskName, {
      errorType: 'unknown',
      errorMessage: error.message,
      errorContext: {
        name: error.name,
        stack: error.stack,
        ...failureContext,
      },
      timestamp,
    });
  } else {
    emitStatus('FAILED', taskName, {
      errorType: 'unknown',
      errorMessage: String(error),
      errorContext: {},
      timestamp,
    });
  }
}

/**
 * Emits COMPLETED or FAILED as a side effect. Pass the caught error, or nothing on success.
 */
export function reportTaskResult(taskName: string, error?: unknown): TaskResult {
  const timestamp = new Date().toISOString();

  if (error === undefined) {
    reportTaskCompleted(taskName);
    return {
      success: true,
      taskName,
      timestamp,
    };
  }

  reportTaskFailed(taskName, error);

  if (isTaskError(error)) {
    return {
      success: false,
      taskName,
      timestamp,
      errorType: error.errorType,
      errorContext: error.toJSON(),
      errorMessage: error.message,
    };
  }

  if (error instanceof Error) {
    return {
      success: false,
      taskName,
      timestamp,
      errorType: 'unknown',
      errorContext: {
        name: error.name,
        message: error.message,
        stack: error.stack,
        ...((error as Error & { ghostRunnerFailureContext?: Record<string, unknown> }).ghostRunnerFailureContext || {}),
      },
      errorMessage: error.message,
    };
  }

  return {
    success: false,
    taskName,
    timestamp,
    errorType: 'unknown',
    errorMessage: String(error),
    errorContext: {},
  };
}

export function getExitCode(result: TaskResult): number {
  return result.success ? 0 : 1;
}

export type { TaskMetadata } from './index';

export function reportTaskResultWithData(
  taskName: string,
  data: unknown,
  metadata: { type?: string; category?: string; displayName?: string; dataType?: string; ttl?: number }
): void {
  const timestamp = new Date().toISOString();
  const payload = {
    taskName,
    timestamp,
    data,
    metadata: {
      category: metadata.category || 'Uncategorized',
      displayName: metadata.displayName || taskName,
      dataType: metadata.dataType || 'key-value',
      ttl: metadata.ttl ?? DEFAULT_TTL_MS
    }
  };
  console.log(`${STATUS_PREFIX}COMPLETED_WITH_DATA]${JSON.stringify(payload)}`);
}
