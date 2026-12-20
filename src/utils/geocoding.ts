import type { ObserverLocation } from '../app/types';
import { getUtcOffsetHours, resolveTimeZone } from './timeZone';

const STORAGE_KEY = 'obs_saved_location_v1';

export interface GeocodingResult {
  id: number;
  name: string;
  country: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone: string;
  elevation: number;
  population?: number;
}

/**
 * Worldwide location search via the free, keyless Open-Meteo Geocoding API.
 * Resolves cities, towns, villages, mountains, and administrative areas globally.
 */
export async function searchLocations(query: string, signal?: AbortSignal): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=10&language=en&format=json`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Geocoding service responded with status ${res.status}`);
  }
  const data = (await res.json()) as {
    results?: Array<{
      id: number;
      name: string;
      country?: string;
      country_code?: string;
      admin1?: string;
      latitude: number;
      longitude: number;
      timezone?: string;
      elevation?: number;
      population?: number;
    }>;
  };
  if (!data.results || data.results.length === 0) return [];

  return data.results.map((r) => ({
    id: r.id,
    name: r.name,
    country: r.country || r.country_code || 'Unknown',
    admin1: r.admin1,
    latitude: r.latitude,
    longitude: r.longitude,
    timezone: resolveTimeZone(r.timezone, r.longitude),
    elevation: typeof r.elevation === 'number' && Number.isFinite(r.elevation) ? Math.round(r.elevation) : 0,
    population: r.population,
  }));
}

/**
 * Resolves exact IANA timezone and elevation for any arbitrary latitude/longitude
 * via Open-Meteo's keyless forecast metadata, with graceful offline fallback.
 */
export async function resolveTimezoneAndElevation(
  latDeg: number,
  lonDeg: number,
  fallbackElevationM?: number
): Promise<{ ianaTimeZone: string; elevationM: number }> {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latDeg.toFixed(4)}&longitude=${lonDeg.toFixed(4)}&current=temperature_2m&timezone=auto`;
    const res = await fetch(url);
    if (res.ok) {
      const data = (await res.json()) as { timezone?: string; elevation?: number };
      const tz = resolveTimeZone(data.timezone, lonDeg);
      const elev =
        typeof fallbackElevationM === 'number' && Number.isFinite(fallbackElevationM)
          ? Math.round(fallbackElevationM)
          : typeof data.elevation === 'number' && Number.isFinite(data.elevation)
            ? Math.round(data.elevation)
            : 0;
      return { ianaTimeZone: tz, elevationM: elev };
    }
  } catch {
    // Offline fallback below
  }
  return {
    ianaTimeZone: resolveTimeZone(undefined, lonDeg),
    elevationM: typeof fallbackElevationM === 'number' ? Math.round(fallbackElevationM) : 0,
  };
}

export function geocodingResultToLocation(r: GeocodingResult): ObserverLocation {
  const now = new Date();
  return {
    name: r.name,
    admin1: r.admin1,
    country: r.country,
    latDeg: r.latitude,
    lonDeg: r.longitude,
    elevationM: r.elevation,
    ianaTimeZone: r.timezone,
    timeZoneOffsetHours: getUtcOffsetHours(now, r.timezone, Math.round(r.longitude / 15)),
  };
}

export function loadSavedLocation(): ObserverLocation | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ObserverLocation;
    if (
      typeof parsed?.latDeg === 'number' &&
      typeof parsed?.lonDeg === 'number' &&
      typeof parsed?.name === 'string'
    ) {
      const tz = resolveTimeZone(parsed.ianaTimeZone, parsed.lonDeg);
      return {
        ...parsed,
        ianaTimeZone: tz,
        timeZoneOffsetHours: getUtcOffsetHours(new Date(), tz, parsed.timeZoneOffsetHours ?? 0),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLocation(loc: ObserverLocation): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearSavedLocation(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
