import type { InfoGatheringDataType } from './task';

/** Cached info-gathering result. */
export interface InfoGatheringResult {
  /** Name of the task that produced this result */
  taskName: string;
  /** Category for grouping results */
  category: string;
  displayName: string;
  data: unknown;
  /** ISO timestamp */
  lastUpdated: string;
  /** ISO timestamp; absent when the result never expires */
  expiresAt?: string;
  metadata: {
    dataType: InfoGatheringDataType;
    /** Optional renderer component name */
    renderedBy?: string;
  };
}

/** Payload of the `info-data-updated` socket event. */
export interface InfoDataUpdatedPayload {
  result: InfoGatheringResult;
}
