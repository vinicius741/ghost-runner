import { z } from 'zod';
import { DEFAULT_LOCATION } from '../../../shared/types';

export const geolocationSchema = z.object({
  latitude: z
    .number()
    .min(-90, 'Latitude must be >= -90')
    .max(90, 'Latitude must be <= 90'),
  longitude: z
    .number()
    .min(-180, 'Longitude must be >= -180')
    .max(180, 'Longitude must be <= 180'),
});

export const settingsSchema = z.object({
  geolocation: geolocationSchema,
  headless: z.boolean().optional(),
  profileDir: z.string().max(500).optional(),
  browserChannel: z.string().max(100).optional(),
  executablePath: z.string().max(1000).optional(),
}).passthrough(); // Allow additional fields for future extensibility

// Request body for PUT /api/settings
export const saveSettingsSchema = z.object({
  settings: settingsSchema,
});

// Returns true when the coordinates equal DEFAULT_LOCATION, i.e. the user has not set their own location.
export function isDefaultGeolocation(latitude: number, longitude: number): boolean {
  return (
    latitude === DEFAULT_LOCATION.latitude &&
    longitude === DEFAULT_LOCATION.longitude
  );
}

export type SettingsInput = z.infer<typeof settingsSchema>;
export type SaveSettingsInput = z.infer<typeof saveSettingsSchema>;
