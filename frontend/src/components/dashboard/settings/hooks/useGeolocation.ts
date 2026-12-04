import { useState, useCallback } from 'react';
import type { GeolocationSettings, Settings } from '@/types';
import { DEFAULT_LOCATION } from '@/types';
import axios from 'axios';

const CACHED_POSITION_MAX_AGE_MS = 60 * 1000;

export interface UseGeolocationResult {
  geolocation: GeolocationSettings;
  isDetecting: boolean;
  isSaving: boolean;
  updateGeo: (field: keyof GeolocationSettings, value: string | number) => void;
  setGeolocation: (geo: GeolocationSettings) => void;
  detectLocation: () => Promise<void>;
  setIsDetecting: (detecting: boolean) => void;
  setIsSaving: (saving: boolean) => void;
}

export interface UseGeolocationOptions {
  onSave?: (settings: Settings) => Promise<boolean>;
  onSaved?: () => void;
  /**
   * Fires for both precise and IP-based fallback locations. The caller must
   * propagate the value to the UI state; the hook's own state is not rendered.
   */
  onDetected?: (geolocation: GeolocationSettings) => void;
  onLog?: (message: string, type: 'normal' | 'error' | 'system') => void;
}

export function useGeolocation(options: UseGeolocationOptions = {}): UseGeolocationResult {
  const { onSave, onSaved, onDetected, onLog } = options;

  const [geolocation, setGeolocationState] = useState<GeolocationSettings>({ ...DEFAULT_LOCATION });
  const [isDetecting, setIsDetecting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const updateGeo = useCallback((field: keyof GeolocationSettings, value: string | number): void => {
    const numValue = typeof value === 'string' ? parseFloat(value) : value;
    setGeolocationState((prev) => ({
      ...prev,
      [field]: isNaN(numValue) ? 0 : numValue,
    }));
  }, []);

  const setGeolocation = useCallback((geo: GeolocationSettings): void => {
    setGeolocationState(geo);
  }, []);

  const isElectronRuntime = (): boolean => {
    return navigator.userAgent.toLowerCase().includes('electron');
  };

  const detectApproximateLocation = async (): Promise<GeolocationSettings | null> => {
    try {
      const response = await axios.get('https://ipapi.co/json/');
      const data = response.data as { latitude?: unknown; longitude?: unknown };
      if (typeof data.latitude !== 'number' || typeof data.longitude !== 'number') {
        return null;
      }

      return {
        latitude: data.latitude,
        longitude: data.longitude,
      };
    } catch {
      return null;
    }
  };

  const getGeolocationErrorMessage = (error: GeolocationPositionError): string => {
    switch (error.code) {
      case error.PERMISSION_DENIED:
        return 'Location permission denied. Please grant location access in System Preferences > Privacy & Security > Location Services.';
      case error.POSITION_UNAVAILABLE:
        return 'Location information is unavailable. Please check your network connection.';
      case error.TIMEOUT:
        return 'Location request timed out. This can happen in desktop apps. Try entering coordinates manually.';
      default:
        return error.message || 'Unknown location error';
    }
  };

  // Order: high accuracy, then low accuracy after a timeout, then IP-based location
  // (Electron only). The IP fallback is never tried in a regular browser.
  const detectLocation = useCallback(async (): Promise<void> => {
    if (!navigator.geolocation) {
      onLog?.('Geolocation is not supported by your browser', 'error');
      return;
    }

    setIsDetecting(true);

    const handleSuccess = async (position: GeolocationPosition) => {
      const newGeo: GeolocationSettings = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };

      setGeolocation(newGeo);
      onDetected?.(newGeo);
      setIsDetecting(false);

      if (onSave) {
        setIsSaving(true);
        try {
          const success = await onSave({ geolocation: newGeo });
          if (success) {
            onSaved?.();
          }
        } finally {
          setIsSaving(false);
        }
      }
    };

    const tryApproximateLocationFallback = async (
      error?: GeolocationPositionError
    ): Promise<boolean> => {
      if (!isElectronRuntime()) {
        return false;
      }

      const fallbackMessage =
        error?.code === error?.TIMEOUT
          ? 'Precise location timed out, trying approximate IP-based location...'
          : 'Browser location is unavailable, trying approximate IP-based location...';
      onLog?.(fallbackMessage, 'system');
      const approximate = await detectApproximateLocation();
      if (!approximate) {
        return false;
      }

      setGeolocation(approximate);
      onDetected?.(approximate);
      setIsDetecting(false);
      onLog?.(
        'Using approximate location from IP. You can fine-tune coordinates manually if needed.',
        'system'
      );

      if (onSave) {
        setIsSaving(true);
        try {
          const success = await onSave({ geolocation: approximate });
          if (success) {
            onSaved?.();
          }
        } finally {
          setIsSaving(false);
        }
      }

      return true;
    };

    const handleError = (error: GeolocationPositionError, isFallback: boolean) => {
      console.error('Error getting location:', error);
      const errorMessage = getGeolocationErrorMessage(error);

      if (!isFallback && error.code === error.TIMEOUT) {
        onLog?.('High accuracy location timed out, trying faster method...', 'system');
        navigator.geolocation.getCurrentPosition(
          handleSuccess,
          (fallbackError) => {
            void (async () => {
              const usedApproximate = await tryApproximateLocationFallback(fallbackError);
              if (!usedApproximate) {
                onLog?.(getGeolocationErrorMessage(fallbackError), 'error');
                setIsDetecting(false);
              }
            })();
          },
          {
            enableHighAccuracy: false,
            timeout: 20000,
            maximumAge: CACHED_POSITION_MAX_AGE_MS,
          }
        );
      } else {
        void (async () => {
          const usedApproximate = await tryApproximateLocationFallback(error);
          if (!usedApproximate) {
            onLog?.(`Error getting location: ${errorMessage}`, 'error');
            setIsDetecting(false);
          }
        })();
      }
    };

    navigator.geolocation.getCurrentPosition(
      handleSuccess,
      (error) => handleError(error, false),
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }, [onSave, onSaved, onDetected, onLog, setGeolocation]);

  return {
    geolocation,
    isDetecting,
    isSaving,
    updateGeo,
    setGeolocation,
    detectLocation,
    setIsDetecting,
    setIsSaving,
  };
}
