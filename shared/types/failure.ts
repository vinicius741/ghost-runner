/** The one list of error types a failure record may carry; anything else is stored as 'unknown'. */
export const FAILURE_ERROR_TYPES = ['element_not_found', 'navigation_failure', 'timeout', 'unknown'] as const;

export type FailureErrorType = (typeof FAILURE_ERROR_TYPES)[number];

export interface FailureRecord {
  /** Format: taskName-errorType-timestamp */
  id: string;
  taskName: string;
  errorType: FailureErrorType;
  context: Record<string, unknown>;
  /** ISO timestamp of first occurrence */
  timestamp: string;
  /** Deduplication counter: occurrences of the same error folded into this record */
  count: number;
  /** ISO timestamp of most recent occurrence */
  lastSeen: string;
  dismissed?: boolean;
}

/** Payload of the `failure-recorded` socket event. */
export interface FailureRecordedPayload {
  failure: FailureRecord;
}
