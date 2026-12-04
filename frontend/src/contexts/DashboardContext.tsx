/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, ReactNode, useEffect } from 'react';
import type {
  Task,
  TaskSource,
  TaskSourceSaveType,
  LogEntry,
  ScheduleItem,
  Settings,
  FailureRecord,
  InfoGatheringResult,
} from '@shared/types';
import { useDashboardLogs, type LogType } from './useDashboardLogs';
import { useDashboardSettings } from './useDashboardSettings';
import { useDashboardTasks } from './useDashboardTasks';
import { useDashboardScheduler } from './useDashboardScheduler';
import { useDashboardFailures } from './useDashboardFailures';
import { useDashboardInfoGathering } from './useDashboardInfoGathering';
import { setApiLogCallback } from '@/lib/apiClient';

export interface DashboardContextValue {
  tasks: Task[];
  schedule: ScheduleItem[];
  logs: LogEntry[];
  schedulerStatus: boolean;
  settings: Settings | null;
  failures: FailureRecord[];
  infoGatheringResults: InfoGatheringResult[];
  refreshingInfoGatheringTasks: string[];
  showLocationWarning: boolean;
  runningTasks: Set<string>;
  addLog: (message: string, type?: LogType) => void;
  clearLogs: () => void;
  startScheduler: () => Promise<void>;
  stopScheduler: () => Promise<void>;
  runTask: (taskName: string) => Promise<void>;
  recordTask: (taskName: string, type: 'private' | 'public') => Promise<void>;
  uploadTask: (taskName: string, type: 'private' | 'public', content: string) => Promise<void>;
  loadTaskSource: (taskName: string) => Promise<TaskSource>;
  saveTaskSource: (taskName: string, type: TaskSourceSaveType, content: string) => Promise<void>;
  addScheduleItem: (task: string, cron?: string, executeAt?: string) => Promise<void>;
  deleteScheduleItem: (index: number) => Promise<void>;
  clearFailures: () => Promise<void>;
  dismissFailure: (id: string) => Promise<void>;
  refreshInfoGatheringTask: (taskName: string) => Promise<void>;
  clearInfoGatheringResult: (taskName: string) => Promise<void>;
  clearAllInfoGatheringResults: () => Promise<void>;
  fetchSettings: () => Promise<void>;
  dismissLocationWarning: () => void;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

/** Throws when called outside DashboardProvider. */
export function useDashboard(): DashboardContextValue {
  const context = useContext(DashboardContext);
  if (!context) {
    throw new Error('useDashboard must be used within a DashboardProvider');
  }
  return context;
}

interface DashboardProviderProps {
  children: ReactNode;
}

export function DashboardProvider({ children }: DashboardProviderProps) {
  const { logs, addLog, clearLogs } = useDashboardLogs();

  useEffect(() => {
    setApiLogCallback(addLog);
    return () => {
      setApiLogCallback(null);
    };
  }, [addLog]);

  const {
    settings,
    showLocationWarning,
    fetchSettings,
    dismissLocationWarning,
  } = useDashboardSettings();

  const {
    tasks,
    runningTasks,
    runTask,
    recordTask,
    uploadTask,
    loadTaskSource,
    saveTaskSource,
  } = useDashboardTasks(addLog);

  const {
    schedule,
    schedulerStatus,
    startScheduler,
    stopScheduler,
    addScheduleItem,
    deleteScheduleItem,
  } = useDashboardScheduler(addLog);

  const {
    failures,
    clearFailures,
    dismissFailure,
  } = useDashboardFailures(addLog);

  const {
    infoGatheringResults,
    refreshingInfoGatheringTasks,
    refreshInfoGatheringTask,
    clearInfoGatheringResult,
    clearAllInfoGatheringResults,
  } = useDashboardInfoGathering(addLog);

  const value: DashboardContextValue = {
    tasks,
    schedule,
    logs,
    schedulerStatus,
    settings,
    failures,
    infoGatheringResults,
    refreshingInfoGatheringTasks,
    showLocationWarning,
    runningTasks,
    addLog,
    clearLogs,
    startScheduler,
    stopScheduler,
    runTask,
    recordTask,
    uploadTask,
    loadTaskSource,
    saveTaskSource,
    addScheduleItem,
    deleteScheduleItem,
    clearFailures,
    dismissFailure,
    refreshInfoGatheringTask,
    clearInfoGatheringResult,
    clearAllInfoGatheringResults,
    fetchSettings,
    dismissLocationWarning,
  };

  return (
    <DashboardContext.Provider value={value}>
      {children}
    </DashboardContext.Provider>
  );
}
