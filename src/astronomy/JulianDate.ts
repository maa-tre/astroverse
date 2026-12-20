import { AstroTime, DeltaT_EspenakMeeus } from 'astronomy-engine';
import { DAY_MS, J2000_JD } from '../app/constants';

export interface TimeScales {
  dateUTC: Date;
  astroTime: AstroTime;
  jdUTC: number;
  jdUT1: number;
  jdTT: number;
  jdTDB: number;
  mjdUTC: number;
  deltaTSeconds: number;
  ut1MinusUtcSeconds: number;
  centuriesSinceJ2000TT: number;
}

/**
 * Converts a JavaScript UTC Date to Julian Date.
 * Valid across the Gregorian calendar range used by Astronomy Engine.
 */
export function dateToJulianDate(date: Date): number {
  return date.getTime() / DAY_MS + 2440587.5;
}

/**
 * Converts a Julian Date back to a JavaScript UTC Date.
 */
export function julianDateToDate(jd: number): Date {
  return new Date((jd - 2440587.5) * DAY_MS);
}

/**
 * Computes full astronomical time scales (UTC, UT1 approx, TT, TDB approx)
 * for any Date.
 * Note: Without a live IERS Bulletin A EOP feed, UT1 is approximated as UTC
 * (|UT1 - UTC| < 0.9 s by definition via leap seconds).
 */
export function getTimeScales(date: Date): TimeScales {
  const astroTime = new AstroTime(date);
  const jdUTC = astroTime.ut + J2000_JD;
  const jdTT = astroTime.tt + J2000_JD;
  const deltaTSeconds = DeltaT_EspenakMeeus(astroTime.ut);
  const ut1MinusUtcSeconds = 0; // Approximation when live IERS EOP feed is offline
  const jdUT1 = jdUTC + ut1MinusUtcSeconds / 86400;

  // Periodic difference TDB - TT (Fairhead & Bretagnon dominant term, ~1.7 ms)
  const T = (jdTT - J2000_JD) / 36525.0;
  const gRad = ((357.53 + 35999.050 * T) * Math.PI) / 180;
  const tdbMinusTtSeconds = 0.001658 * Math.sin(gRad + 0.0167 * Math.sin(gRad));
  const jdTDB = jdTT + tdbMinusTtSeconds / 86400;

  return {
    dateUTC: date,
    astroTime,
    jdUTC,
    jdUT1,
    jdTT,
    jdTDB,
    mjdUTC: jdUTC - 2400000.5,
    deltaTSeconds,
    ut1MinusUtcSeconds,
    centuriesSinceJ2000TT: T,
  };
}

/**
 * Safely clamps dates to Astronomy Engine's high-accuracy ephemeris range (1800–2200 CE).
 */
export function clampSupportedDate(date: Date): Date {
  const minMs = Date.UTC(1800, 0, 1, 0, 0, 0);
  const maxMs = Date.UTC(2200, 11, 31, 23, 59, 59);
  const t = date.getTime();
  if (!Number.isFinite(t)) return new Date(Date.UTC(2026, 11, 21, 20, 50, 0));
  return new Date(Math.min(Math.max(t, minMs), maxMs));
}

export function formatUTC(date: Date): string {
  return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function formatLocalTime(date: Date, offsetHours: number): string {
  const shifted = new Date(date.getTime() + offsetHours * 3600_000);
  const sign = offsetHours >= 0 ? '+' : '-';
  const absH = Math.floor(Math.abs(offsetHours));
  const absM = Math.round((Math.abs(offsetHours) - absH) * 60);
  const tz = `UTC${sign}${absH}${absM > 0 ? `:${String(absM).padStart(2, '0')}` : ''}`;
  return shifted.toISOString().replace('T', ' ').slice(0, 19) + ` ${tz}`;
}

export function formatHMS(hours: number): string {
  const hNorm = ((hours % 24) + 24) % 24;
  const h = Math.floor(hNorm);
  const mFloat = (hNorm - h) * 60;
  const m = Math.floor(mFloat);
  const s = Math.floor((mFloat - m) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDurationHM(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0h 00m';
  if (hours >= 24) return '24h 00m';
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  if (m === 60) return `${h + 1}h 00m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}
