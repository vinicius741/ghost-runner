export interface Task {
  name: string;
  type: 'public' | 'private' | 'root'; // determines file location
  running?: boolean; // runtime status
  lastRun?: string;
}

export interface ScheduleItem {
  task: string;
  cron?: string; // recurring
  executeAt?: string; // one-time
}

export interface Failure {
  id: string;
  taskName: string;
  errorType: 'element_not_found' | 'navigation_failure' | 'timeout' | 'unknown';
  context: Record<string, unknown>;
  timestamp: string;
  count: number; // repeats within 24h are deduplicated into this count
  lastSeen: string;
  dismissed?: boolean;
}

export interface LogEntry {
  message: string;
  timestamp: string;
  type: 'normal' | 'error' | 'system';
}

export interface ApiResponse<T = unknown> {
  data?: T;
  error?: string;
  success?: boolean;
}

export interface ApiError {
  message: string;
  status?: number;
  type?: 'network' | 'server' | 'client' | 'timeout';
}

export interface TasksResponse {
  tasks: Task[];
}

export interface ScheduleResponse {
  schedule: ScheduleItem[];
}

export interface FailuresResponse {
  failures: Failure[];
}

export interface SchedulerStatusResponse {
  running: boolean;
}

export interface SettingsResponse {
  settings: {
    geolocation: {
      latitude: number;
      longitude: number;
    };
    headless?: boolean;
    profileDir?: string;
    browserChannel?: string;
    executablePath?: string;
  };
}
