export interface Task {
  name: string;
  type: 'public' | 'private' | 'root';
}

export interface ScheduleItem {
  task: string;
  cron?: string;
  executeAt?: string;
}

export type CronTab = 'once' | 'minutes' | 'hourly' | 'daily';

export interface ScheduleConfigState {
  minutes: number;
  hourlyMinute: number;
  dailyTime: string;
  delayHours: number;
  delayMinutes: number;
}
