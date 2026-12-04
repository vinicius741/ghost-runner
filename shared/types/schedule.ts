/**
 * Either `cron` (recurring) or `executeAt` (one-time ISO datetime) must be set.
 */
export interface ScheduleItem {
  task: string;
  /** Cron expression, e.g. "0 9 * * *" for daily at 9am */
  cron?: string;
  /** ISO timestamp for one-time task execution */
  executeAt?: string;
  /** Optional; defaults to true */
  enabled?: boolean;
}

export interface NextTask {
  task: string;
  /** ISO timestamp */
  nextRun: string;
  /** Milliseconds from now until next execution */
  delayMs: number;
}

/** Payload of the `schedule-updated` socket event, emitted when schedule.json changes. */
export interface ScheduleUpdatePayload {
  schedule: ScheduleItem[];
}
