import type { LogEntry } from './task';
import type { ScheduleUpdatePayload } from './schedule';
import type { FailureRecordedPayload } from './failure';
import type {
  TaskStartedPayload,
  TaskCompletedPayload,
  TaskFailedPayload,
} from './task';
import type { InfoDataUpdatedPayload } from './infoGathering';

export interface ServerToClientEvents {
  /** Accepts a plain string for backward compatibility */
  log: (entry: string | LogEntry) => void;
  'task-started': (payload: TaskStartedPayload) => void;
  'task-completed': (payload: TaskCompletedPayload) => void;
  'task-failed': (payload: TaskFailedPayload) => void;
  'schedule-updated': (payload: ScheduleUpdatePayload) => void;
  'failure-recorded': (payload: FailureRecordedPayload) => void;
  'info-data-updated': (payload: InfoDataUpdatedPayload) => void;
  'scheduler-status': (payload: { running: boolean }) => void;
}

// Empty: all current communication is server-to-client.
export interface ClientToServerEvents {}

export interface InterServerEvents {}

export interface SocketData {
  connectedAt: Date;
}
