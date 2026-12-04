export type TaskType = 'public' | 'private' | 'root';

export interface Task {
  /** Unique task name (filename without extension) */
  name: string;
  type: TaskType;
}

export type TaskSourceOrigin = 'writable' | 'bundled';

/** Root tasks are saved as public overrides. */
export type TaskSourceSaveType = Exclude<TaskType, 'root'>;

export interface TaskSource {
  /** Task name (filename without extension) */
  name: string;
  /** Current resolved task type */
  type: TaskType;
  /** Raw JavaScript source */
  content: string;
  sourceOrigin: TaskSourceOrigin;
  saveType: TaskSourceSaveType;
}

export interface LogEntry {
  message: string;
  /** ISO timestamp */
  timestamp: string;
  type: 'normal' | 'error' | 'system';
}

/** Emitted by tasks on stdout as [TASK_STATUS:STATUS]. */
export type TaskStatus = 'STARTED' | 'COMPLETED' | 'COMPLETED_WITH_DATA' | 'FAILED';

export type InfoGatheringDataType = 'key-value' | 'table' | 'custom';

export interface InfoGatheringMetadata {
  /** Category identifier for grouping similar tasks */
  category?: string;
  displayName?: string;
  dataType?: InfoGatheringDataType;
  /** Time-to-live in milliseconds; defaults to 7 days */
  ttl?: number;
}

export interface TaskStatusData {
  /** May be updated during execution */
  taskName?: string;
  /** ISO timestamp */
  timestamp?: string;
  /** Set for FAILED status */
  errorType?: string;
  errorMessage?: string;
  errorContext?: Record<string, unknown>;
  /** Set for COMPLETED_WITH_DATA status */
  data?: unknown;
  metadata?: InfoGatheringMetadata;
}

export interface ParsedTaskStatus {
  status: TaskStatus;
  data: TaskStatusData;
}

export interface TaskStartedPayload {
  taskName: string;
  timestamp: string;
}

export interface TaskCompletedPayload {
  taskName: string;
  timestamp: string;
}

export interface TaskFailedPayload {
  taskName: string;
  errorType: string;
  errorMessage: string;
  context: Record<string, unknown>;
  timestamp: string;
}

export function isValidTaskStatus(status: string): status is TaskStatus {
  return status === 'STARTED' || status === 'COMPLETED' || status === 'COMPLETED_WITH_DATA' || status === 'FAILED';
}

export function isInfoGatheringData(
  data: TaskStatusData
): data is TaskStatusData & { data: unknown; metadata: InfoGatheringMetadata } {
  return data.data !== undefined && data.metadata !== undefined;
}
