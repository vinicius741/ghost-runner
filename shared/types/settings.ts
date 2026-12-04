export interface GeolocationSettings {
  latitude: number;
  longitude: number;
}

export interface Settings {
  /** Geolocation configuration for browser context */
  geolocation: GeolocationSettings;
  headless?: boolean;
  /** Custom browser profile directory */
  profileDir?: string;
  /** Browser channel, e.g. 'chrome', 'msedge' */
  browserChannel?: string;
  executablePath?: string;
}

/** São Paulo, Brazil. Compared against stored coordinates to detect a location the user never set. */
export const DEFAULT_LOCATION: GeolocationSettings = {
  latitude: -23.55052,
  longitude: -46.633308,
} as const;
