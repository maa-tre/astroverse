import {
  Body as AstroBody,
  Equator,
  Horizon,
  Observer,
  SearchAltitude,
  SearchRiseSet,
} from 'astronomy-engine';
import type { ObserverLocation, ObserverSkyData, TwilightStage } from '../app/types';
import { DEG2RAD, RAD2DEG } from '../app/constants';
import { computeSolarIllumination } from './SolarPosition';
import { getLocalDayStartUtc, getUtcOffsetHours, resolveTimeZone } from '../utils/timeZone';

/**
 * Classifies solar altitude (degrees) into standard astronomical twilight stages.
 */
export function classifyTwilight(altitudeDeg: number): TwilightStage {
  if (altitudeDeg > -0.833) return 'Daylight';
  if (altitudeDeg > -6) return 'Civil Twilight';
  if (altitudeDeg > -12) return 'Nautical Twilight';
  if (altitudeDeg > -18) return 'Astronomical Twilight';
  return 'Night';
}

/**
 * Analytic solar altitude from observer latitude, solar declination, and local hour angle (all degrees).
 * sin(h) = sin(φ)sin(δ) + cos(φ)cos(δ)cos(H)
 */
export function solarAltitudeAtHourAngle(
  latDeg: number,
  decDeg: number,
  hourAngleDeg: number
): number {
  const lat = latDeg * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const H = hourAngleDeg * DEG2RAD;
  const sinH = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  return Math.asin(Math.max(-1, Math.min(1, sinH))) * RAD2DEG;
}

/**
 * Analytic solar azimuth (0=N, 90=E, 180=S, 270=W) from lat, dec, hour angle, altitude (degrees).
 */
export function solarAzimuthAtHourAngle(
  latDeg: number,
  decDeg: number,
  hourAngleDeg: number,
  altDeg: number
): number {
  const lat = latDeg * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const H = hourAngleDeg * DEG2RAD;
  const alt = altDeg * DEG2RAD;
  const sinAz = -Math.cos(dec) * Math.sin(H) / Math.max(1e-6, Math.cos(alt));
  const cosAz =
    (Math.sin(dec) - Math.sin(lat) * Math.sin(alt)) /
    Math.max(1e-6, Math.cos(lat) * Math.cos(alt));
  const az = Math.atan2(sinAz, cosAz) * RAD2DEG;
  return (az + 360) % 360;
}

/**
 * Analytic daylight duration (hours) for any latitude and solar declination,
 * correctly clamping polar day (24h) and polar night (0h) at high latitudes.
 * Includes standard atmospheric refraction horizon offset (-0.833°).
 */
export function computeDaylightHoursAnalytic(
  latDeg: number,
  decDeg: number,
  horizonDeg = -0.833
): number {
  const lat = Math.max(-89.999, Math.min(89.999, latDeg)) * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const h0 = horizonDeg * DEG2RAD;
  const cosH0 = (Math.sin(h0) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec));
  if (cosH0 <= -1) return 24; // Polar Day (Midnight Sun)
  if (cosH0 >= 1) return 0; // Polar Night
  const H0Deg = Math.acos(cosH0) * RAD2DEG;
  return (2 * H0Deg) / 15;
}

/**
 * Full observer sky computation including:
 * - Current solar altitude & azimuth (via Astronomy Engine with refraction)
 * - Sunrise, sunset, solar noon, civil/nautical/astronomical twilight times
 * - Exact polar day / polar night detection
 * - 24-hour diurnal Sun sky path for the "Stand on Earth" 3D visualization
 */
export function computeObserverSky(
  date: Date,
  loc: ObserverLocation,
  axialTiltOverrideDeg: number | null = null,
  useRefraction = true
): ObserverSkyData {
  const obs = new Observer(loc.latDeg, loc.lonDeg, loc.elevationM);
  const solar = computeSolarIllumination(date, { axialTiltDeg: axialTiltOverrideDeg });
  const tz = resolveTimeZone(loc.ianaTimeZone, loc.lonDeg);
  const tzOffsetHours = getUtcOffsetHours(date, tz, loc.timeZoneOffsetHours);

  // Current solar horizontal coordinates (apparent refraction or geometric)
  const eq = Equator(AstroBody.Sun, date, obs, true, true);
  const hor = Horizon(date, obs, eq.ra, eq.dec, useRefraction ? 'normal' : undefined);

  // Local solar time = UTC + lon/15 + EoT/60
  const utcHours =
    date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const localSolarTimeHours =
    ((utcHours + loc.lonDeg / 15 + solar.equationOfTimeMinutes / 60) % 24 + 24) % 24;
  const currentHourAngleDeg = (localSolarTimeHours - 12) * 15;

  const altitudeDeg =
    axialTiltOverrideDeg !== null
      ? solarAltitudeAtHourAngle(loc.latDeg, solar.solarDeclinationDeg, currentHourAngleDeg)
      : hor.altitude;
  const azimuthDeg =
    axialTiltOverrideDeg !== null
      ? solarAzimuthAtHourAngle(
          loc.latDeg,
          solar.solarDeclinationDeg,
          currentHourAngleDeg,
          altitudeDeg
        )
      : hor.azimuth;

  // Solar noon altitude: 90 - |lat - dec|
  const solarNoonAltitudeDeg = 90 - Math.abs(loc.latDeg - solar.solarDeclinationDeg);

  // Exact start of observer's local calendar day in UTC (DST-aware when IANA timezone present)
  const dayStartUTC = getLocalDayStartUtc(date, tz);
  void tzOffsetHours;

  let sunriseUTC: Date | null = null;
  let sunsetUTC: Date | null = null;
  let civilDawnUTC: Date | null = null;
  let civilDuskUTC: Date | null = null;
  let nauticalDawnUTC: Date | null = null;
  let nauticalDuskUTC: Date | null = null;
  let astroDawnUTC: Date | null = null;
  let astroDuskUTC: Date | null = null;
  let solarNoonUTC: Date | null = null;
  let sunriseAzimuthDeg: number | null = null;
  let sunsetAzimuthDeg: number | null = null;

  let polarState: 'normal' | 'polar-day' | 'polar-night' = 'normal';
  let daylightHours = computeDaylightHoursAnalytic(loc.latDeg, solar.solarDeclinationDeg);

  if (axialTiltOverrideDeg === null) {
    try {
      const sr = SearchRiseSet(AstroBody.Sun, obs, +1, dayStartUTC, 1, loc.elevationM);
      const ss = SearchRiseSet(AstroBody.Sun, obs, -1, dayStartUTC, 1, loc.elevationM);
      sunriseUTC = sr ? sr.date : null;
      sunsetUTC = ss ? ss.date : null;

      if (sr) {
        const srEq = Equator(AstroBody.Sun, sr.date, obs, true, true);
        sunriseAzimuthDeg = Horizon(sr.date, obs, srEq.ra, srEq.dec, 'normal').azimuth;
      }
      if (ss) {
        const ssEq = Equator(AstroBody.Sun, ss.date, obs, true, true);
        sunsetAzimuthDeg = Horizon(ss.date, obs, ssEq.ra, ssEq.dec, 'normal').azimuth;
      }

      if (sr && ss) {
        let diffH = (ss.date.getTime() - sr.date.getTime()) / 3600_000;
        if (diffH < 0) diffH += 24;
        daylightHours = diffH;
        const midMs = sr.date.getTime() + ((ss.date.getTime() - sr.date.getTime() + (ss.date < sr.date ? 86400_000 : 0)) / 2);
        solarNoonUTC = new Date(midMs);
      } else {
        // Check altitude at approximate local solar noon
        const approxNoonMs =
          dayStartUTC.getTime() +
          ((12 - loc.lonDeg / 15 + loc.timeZoneOffsetHours) % 24) * 3600_000;
        const noonEq = Equator(AstroBody.Sun, new Date(approxNoonMs), obs, true, true);
        const noonAlt = Horizon(new Date(approxNoonMs), obs, noonEq.ra, noonEq.dec, 'normal').altitude;
        if (noonAlt >= -0.833) {
          polarState = 'polar-day';
          daylightHours = 24;
        } else {
          polarState = 'polar-night';
          daylightHours = 0;
        }
        solarNoonUTC = new Date(approxNoonMs);
      }

      const cd = SearchAltitude(AstroBody.Sun, obs, +1, dayStartUTC, 1, -6);
      const ck = SearchAltitude(AstroBody.Sun, obs, -1, dayStartUTC, 1, -6);
      civilDawnUTC = cd ? cd.date : null;
      civilDuskUTC = ck ? ck.date : null;

      const nd = SearchAltitude(AstroBody.Sun, obs, +1, dayStartUTC, 1, -12);
      const nk = SearchAltitude(AstroBody.Sun, obs, -1, dayStartUTC, 1, -12);
      nauticalDawnUTC = nd ? nd.date : null;
      nauticalDuskUTC = nk ? nk.date : null;

      const ad = SearchAltitude(AstroBody.Sun, obs, +1, dayStartUTC, 1, -18);
      const ak = SearchAltitude(AstroBody.Sun, obs, -1, dayStartUTC, 1, -18);
      astroDawnUTC = ad ? ad.date : null;
      astroDuskUTC = ak ? ak.date : null;
    } catch {
      if (daylightHours >= 24) polarState = 'polar-day';
      else if (daylightHours <= 0) polarState = 'polar-night';
    }
  } else {
    if (daylightHours >= 24) polarState = 'polar-day';
    else if (daylightHours <= 0) polarState = 'polar-night';
  }

  // Build diurnal sky path sampled every 30 minutes of local solar time
  const diurnalPath: ObserverSkyData['diurnalPath'] = [];
  for (let h = 0; h <= 24; h += 0.5) {
    const H = (h - 12) * 15;
    const alt = solarAltitudeAtHourAngle(loc.latDeg, solar.solarDeclinationDeg, H);
    const az = solarAzimuthAtHourAngle(loc.latDeg, solar.solarDeclinationDeg, H, alt);
    diurnalPath.push({ solarHour: h, altitudeDeg: alt, azimuthDeg: az });
  }

  return {
    altitudeDeg,
    azimuthDeg,
    solarNoonAltitudeDeg,
    localSolarTimeHours,
    sunriseUTC,
    sunsetUTC,
    solarNoonUTC,
    civilDawnUTC,
    civilDuskUTC,
    nauticalDawnUTC,
    nauticalDuskUTC,
    astroDawnUTC,
    astroDuskUTC,
    daylightHours,
    nightHours: Math.max(0, 24 - daylightHours),
    sunriseAzimuthDeg,
    sunsetAzimuthDeg,
    polarState,
    twilightStage: classifyTwilight(altitudeDeg),
    diurnalPath,
  };
}

/**
 * Finds the next upcoming sunrise and sunset strictly after `now` (searches up to 180 days for polar sites).
 */
export function getNextSunRiseSet(
  now: Date,
  loc: ObserverLocation
): { nextSunriseUTC: Date | null; nextSunsetUTC: Date | null } {
  const obs = new Observer(loc.latDeg, loc.lonDeg, loc.elevationM);
  try {
    const sr = SearchRiseSet(AstroBody.Sun, obs, +1, now, 180, loc.elevationM);
    const ss = SearchRiseSet(AstroBody.Sun, obs, -1, now, 180, loc.elevationM);
    return {
      nextSunriseUTC: sr ? sr.date : null,
      nextSunsetUTC: ss ? ss.date : null,
    };
  } catch {
    return { nextSunriseUTC: null, nextSunsetUTC: null };
  }
}

/**
 * Computes a diurnal solar path for any latitude & declination (e.g. June & December solstices).
 */
export function computeSolarPathForDeclination(
  latDeg: number,
  decDeg: number
): Array<{ solarHour: number; altitudeDeg: number; azimuthDeg: number }> {
  const pts: Array<{ solarHour: number; altitudeDeg: number; azimuthDeg: number }> = [];
  for (let h = 0; h <= 24; h += 0.5) {
    const H = (h - 12) * 15;
    const alt = solarAltitudeAtHourAngle(latDeg, decDeg, H);
    const az = solarAzimuthAtHourAngle(latDeg, decDeg, H, alt);
    pts.push({ solarHour: h, altitudeDeg: alt, azimuthDeg: az });
  }
  return pts;
}
