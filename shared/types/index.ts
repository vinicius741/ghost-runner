export type { UpdateState, DesktopBridge } from './desktop';
export type { ScheduleItem, NextTask, ScheduleUpdatePayload } from './schedule';

export type {
  Task,
  TaskType,
  TaskSource,
  TaskSourceOrigin,
  TaskSourceSaveType,
  LogEntry,
  TaskStatus,
  TaskStatusData,
  ParsedTaskStatus,
  InfoGatheringDataType,
  InfoGatheringMetadata,
  TaskStartedPayload,
  TaskCompletedPayload,
  TaskFailedPayload,
} from './task';
export { isValidTaskStatus, isInfoGatheringData } from './task';

export type { FailureRecord, FailureErrorType, FailureRecordedPayload } from './failure';
export { FAILURE_ERROR_TYPES } from './failure';

export type { Settings, GeolocationSettings } from './settings';
export { DEFAULT_LOCATION } from './settings';

export type { InfoGatheringResult, InfoDataUpdatedPayload } from './infoGathering';

export type {
  ServerToClientEvents,
  ClientToServerEvents,
  InterServerEvents,
  SocketData,
} from './socket';
