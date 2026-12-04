import { useState, useCallback, useEffect, useRef } from 'react';
import { useSocket } from './useSocket';
import { apiClient } from '@/lib/apiClient';
import axios from 'axios';

export type SchedulerStatus = 'running' | 'stopped' | 'unknown';

export interface UseSchedulerResult {
  status: SchedulerStatus;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  refresh: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

export interface UseSchedulerOptions {
  onStart?: () => void;
  onStop?: () => void;
  onStatusChange?: (status: SchedulerStatus) => void;
  onError?: (error: string) => void;
  optimisticUpdates?: boolean;
}

interface SchedulerStatusResponse {
  running: boolean;
}

interface SchedulerActionResponse {
  message: string;
  error?: string;
}

function runningToStatus(running: boolean | null): SchedulerStatus {
  if (running === null) return 'unknown';
  return running ? 'running' : 'stopped';
}

export function useScheduler(options: UseSchedulerOptions = {}): UseSchedulerResult {
  const {
    onStart,
    onStop,
    onStatusChange,
    onError,
    optimisticUpdates = true,
  } = options;

  const { socket, connected } = useSocket();
  const [status, setStatus] = useState<SchedulerStatus>('unknown');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pendingOperationRef = useRef<'start' | 'stop' | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = new AbortController();

    try {
      const response = await apiClient.get<SchedulerStatusResponse>('/api/scheduler/status', {
        signal: abortControllerRef.current.signal,
      });
      const newStatus = runningToStatus(response.data.running);
      setStatus(newStatus);
      onStatusChange?.(newStatus);
      setError(null);
    } catch (err) {
      // Ignore abort errors - they occur when component unmounts
      if (axios.isCancel(err)) {
        return;
      }
      const errorMessage =
        err instanceof Error ? err.message : 'Failed to fetch scheduler status';
      setError(errorMessage);
      onError?.(errorMessage);
    }
  }, [onStatusChange, onError]);

  const start = useCallback(async (): Promise<void> => {
    // Prevent duplicate start calls
    if (pendingOperationRef.current === 'start') {
      return;
    }

    setLoading(true);
    setError(null);

    if (optimisticUpdates) {
      setStatus('running');
      onStatusChange?.('running');
    }

    pendingOperationRef.current = 'start';

    abortControllerRef.current?.abort();
    abortControllerRef.current = new AbortController();

    try {
      const response = await apiClient.post<SchedulerActionResponse>('/api/scheduler/start', null, {
        signal: abortControllerRef.current.signal,
      });

      if (response.data.error) {
        throw new Error(response.data.error);
      }

      setStatus('running');
      onStatusChange?.('running');
      onStart?.();
      setError(null);
    } catch (err) {
      // Ignore abort errors - they occur when component unmounts
      if (axios.isCancel(err)) {
        return;
      }
      // Revert optimistic update on error
      if (optimisticUpdates) {
        await refresh();
      }

      const errorMessage =
        err instanceof Error ? err.message : 'Failed to start scheduler';
      setError(errorMessage);
      onError?.(errorMessage);
    } finally {
      setLoading(false);
      pendingOperationRef.current = null;
    }
  }, [optimisticUpdates, refresh, onStart, onStatusChange, onError]);

  const stop = useCallback(async (): Promise<void> => {
    // Prevent duplicate stop calls
    if (pendingOperationRef.current === 'stop') {
      return;
    }

    setLoading(true);
    setError(null);

    if (optimisticUpdates) {
      setStatus('stopped');
      onStatusChange?.('stopped');
    }

    pendingOperationRef.current = 'stop';

    abortControllerRef.current?.abort();
    abortControllerRef.current = new AbortController();

    try {
      const response = await apiClient.post<SchedulerActionResponse>('/api/scheduler/stop', null, {
        signal: abortControllerRef.current.signal,
      });

      if (response.data.error) {
        throw new Error(response.data.error);
      }

      setStatus('stopped');
      onStatusChange?.('stopped');
      onStop?.();
      setError(null);
    } catch (err) {
      // Ignore abort errors - they occur when component unmounts
      if (axios.isCancel(err)) {
        return;
      }
      // Revert optimistic update on error
      if (optimisticUpdates) {
        await refresh();
      }

      const errorMessage =
        err instanceof Error ? err.message : 'Failed to stop scheduler';
      setError(errorMessage);
      onError?.(errorMessage);
    } finally {
      setLoading(false);
      pendingOperationRef.current = null;
    }
  }, [optimisticUpdates, refresh, onStop, onStatusChange, onError]);

  useEffect(() => {
    if (!socket || !connected) return;

    const handleSchedulerStatus = (payload: boolean | { running: boolean }) => {
      const running = typeof payload === 'boolean' ? payload : payload.running;
      const newStatus = runningToStatus(running);
      setStatus(newStatus);
      onStatusChange?.(newStatus);
      setError(null);
    };

    socket.on('scheduler-status', handleSchedulerStatus);

    return () => {
      socket.off('scheduler-status', handleSchedulerStatus);
    };
  }, [socket, connected, onStatusChange]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    status,
    start,
    stop,
    refresh,
    loading,
    error,
  };
}
