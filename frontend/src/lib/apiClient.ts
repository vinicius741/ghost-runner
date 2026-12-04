import axios from 'axios';

type LogCallback = (message: string, type: 'normal' | 'error' | 'system') => void;
let logCallback: LogCallback | null = null;

export const setApiLogCallback = (cb: LogCallback | null) => {
  logCallback = cb;
};

declare module 'axios' {
  export interface AxiosRequestConfig {
    // quiet: skip console output for the request. silentError: skip the dashboard log entry for a failure.
    quiet?: boolean;
    silentError?: boolean;
  }
}

export const apiClient = axios.create({
  baseURL: '',
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    if (!config.quiet) {
      console.log(`[API Request] ${config.method?.toUpperCase()} ${config.url}`);
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

apiClient.interceptors.response.use(
  (response) => {
    if (!response.config.quiet) {
      console.log(`[API Response] ${response.status} ${response.config.method?.toUpperCase()} ${response.config.url}`);
    }
    return response;
  },
  (error) => {
    const isQuiet = error.config?.quiet;
    const isSilentError = error.config?.silentError;
    const status = error.response?.status;
    const method = error.config?.method?.toUpperCase();
    const url = error.config?.url;

    const responseData = error.response?.data;
    const serverMessage = typeof responseData === 'object' && responseData !== null && 'error' in responseData
      ? responseData.error
      : null;

    const errorMessage = serverMessage || error.message;

    if (!isQuiet) {
      console.error(`[API Error] ${method} ${url} failed with status ${status || 'network'}: ${errorMessage}`);

      if (!isSilentError && logCallback) {
        logCallback(`API Error: ${errorMessage}`, 'error');
      }
    }

    return Promise.reject(error);
  }
);
