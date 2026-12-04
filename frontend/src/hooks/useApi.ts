import { useState, useCallback, useRef } from 'react';
import axios from 'axios';
import { apiClient } from '@/lib/apiClient';

export interface UseApiResult<TData> {
  fetch: (url: string, init?: RequestInit) => Promise<TData>;
  data: TData | null;
  loading: boolean;
  error: Error | null;
  abort: () => void;
  reset: () => void;
}

export interface UseApiOptions<TData = unknown> {
  timeout?: number;
  headers?: Record<string, string>;
  onSuccess?: (data: TData) => void;
  onError?: (error: Error) => void;
}

const DEFAULT_TIMEOUT = 30000;

export function useApi<TData = unknown>(options: UseApiOptions<TData> = {}): UseApiResult<TData> {
  const { timeout = DEFAULT_TIMEOUT, headers = {}, onSuccess, onError } = options;

  const [data, setData] = useState<TData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    setData(null);
    setLoading(false);
    setError(null);
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const fetch = useCallback(
    async (url: string, init: RequestInit = {}): Promise<TData> => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      setLoading(true);
      setError(null);

      try {
        const response = await apiClient({
          url,
          method: init.method || 'GET',
          headers: {
            ...headers,
            ...init.headers,
          } as Record<string, string>,
          data: init.body,
          timeout,
          signal: abortController.signal,
        });

        const responseData = response.data;

        if (
          typeof responseData === 'object' &&
          responseData !== null &&
          'error' in responseData
        ) {
          throw new Error((responseData as { error: string }).error);
        }

        const extractedData =
          typeof responseData === 'object' &&
          responseData !== null &&
          'data' in responseData
            ? (responseData as { data: TData }).data
            : (responseData as TData);

        setData(extractedData);
        setLoading(false);
        onSuccess?.(extractedData);
        return extractedData;
      } catch (err) {
        setLoading(false);

        if (axios.isCancel(err)) {
          const error = new Error('Request cancelled');
          setError(error);
          onError?.(error);
          throw error;
        }

        const error =
          err instanceof Error ? err : new Error('An unknown error occurred');
        setError(error);
        onError?.(error);
        throw error;
      } finally {
        abortControllerRef.current = null;
      }
    },
    [timeout, headers, onSuccess, onError]
  );

  const abort = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setLoading(false);
  }, []);

  return { fetch, data, loading, error, abort, reset };
}

export function useGet<TData = unknown>(
  url: string,
  options: UseApiOptions<TData> = {}
): UseApiResult<TData> & { refetch: () => Promise<TData> } {
  const api = useApi<TData>(options);

  const refetch = useCallback(async () => {
    return api.fetch(url, { method: 'GET' });
  }, [api, url]);

  return { ...api, fetch: refetch, refetch };
}

export function usePost<TData = unknown, TBody = unknown>(
  url: string,
  options: UseApiOptions<TData> = {}
): Omit<UseApiResult<TData>, 'fetch'> & {
  post: (body: TBody) => Promise<TData>;
} {
  const api = useApi<TData>(options);

  const post = useCallback(
    async (body: TBody): Promise<TData> => {
      return api.fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    },
    [api, url]
  );

  return { ...api, post };
}
