import {
  Atmosphere,
  Body as AstroBody,
  Equator,
  Horizon,
  Observer,
  SearchAltitude,
  SearchHourAngle,
  SearchRiseSet,
} from 'astronomy-engine';
import type {
  AnnualDaylightPoint,
  DaylightNightSummary,
  HemisphereTrend,
  HemisphericDaylightStats,
  LatitudeDaylightPoint,
  ObserverLocation,
  ObserverSkyData,
  TwilightStage,
} from '../app/types';
import { DEG2RAD, RAD2DEG } from '../app/constants';
import { computeEarthOrientation } from './EarthOrientation';
import { computeSolarIllumination } from './SolarPosition';
import {
  formatLocalDateShort,
  formatUtcOffsetString,
  getLocalDayBoundsUtc,
  getLocalDayStartUtc,
  getTimeZoneShortName,
  getUtcOffsetHours,
  resolveTimeZone,
} from '../utils/timeZone';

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

/**
 * Computes exact daylight & nighttime durations, sunrise, sunset, solar noon,
 * solar declination, and maximum solar elevation for a geographical location
 * over the entire local calendar date (correctly handling 23h/25h DST transitions,
 * polar day / midnight sun, polar night with twilight classification, and elevation).
 */
export function computeDaylightNightSummary(
  date: Date,
  loc: ObserverLocation,
  axialTiltOverrideDeg: number | null = null
): DaylightNightSummary {
  const tz = resolveTimeZone(loc.ianaTimeZone, loc.lonDeg);
  const { localDateStr, dayStartUTC, dayEndUTC, totalDayMs } = getLocalDayBoundsUtc(date, tz);

  const observerHeightM = Math.max(
    -450,
    Math.min(90_000, Number.isFinite(loc.elevationM) ? loc.elevationM : 0)
  );
  const obs = new Observer(loc.latDeg, loc.lonDeg, observerHeightM);

  const diffFrom24Ms = Math.abs(totalDayMs - 86_400_000);
  const isDstTransitionDay = diffFrom24Ms > 60_000;
  const dstDayKind: DaylightNightSummary['dstDayKind'] =
    totalDayMs < 86_000_000
      ? 'short-23h'
      : totalDayMs > 86_800_000
        ? 'long-25h'
        : isDstTransitionDay
          ? 'dst-shifted'
          : 'normal';

  const dayMidUTC = new Date((dayStartUTC.getTime() + dayEndUTC.getTime()) / 2);
  let solarNoonUTC: Date = dayMidUTC;
  let maxElevationDeg = 0;
  let noonGeomAltDeg = 0;
  let noonDistAU = 1;

  try {
    let noonEv = SearchHourAngle(AstroBody.Sun, obs, 0, dayStartUTC, +1);
    if (noonEv.time.date.getTime() > dayEndUTC.getTime()) {
      const backEv = SearchHourAngle(AstroBody.Sun, obs, 0, dayEndUTC, -1);
      if (
        backEv.time.date.getTime() >= dayStartUTC.getTime() &&
        backEv.time.date.getTime() <= dayEndUTC.getTime()
      ) {
        noonEv = backEv;
      }
    }
    solarNoonUTC = noonEv.time.date;
    const noonEq = Equator(AstroBody.Sun, solarNoonUTC, obs, true, true);
    noonDistAU = noonEq.dist;
    noonGeomAltDeg = Horizon(solarNoonUTC, obs, noonEq.ra, noonEq.dec).altitude;
    maxElevationDeg = Horizon(solarNoonUTC, obs, noonEq.ra, noonEq.dec, 'normal').altitude;
  } catch {
    const solarMid = computeSolarIllumination(dayMidUTC, { axialTiltDeg: axialTiltOverrideDeg });
    maxElevationDeg = 90 - Math.abs(loc.latDeg - solarMid.solarDeclinationDeg);
    noonGeomAltDeg = maxElevationDeg;
  }

  const solarAtNoon = computeSolarIllumination(solarNoonUTC, {
    axialTiltDeg: axialTiltOverrideDeg,
  });
  const solarDeclinationDeg = solarAtNoon.solarDeclinationDeg;

  if (axialTiltOverrideDeg !== null) {
    maxElevationDeg = 90 - Math.abs(loc.latDeg - solarDeclinationDeg);
  }

  let sunriseUTC: Date | null = null;
  let sunsetUTC: Date | null = null;
  let polarState: DaylightNightSummary['polarState'] = 'normal';
  let twilightNote: string | null = null;
  let daylightMs = 0;

  if (axialTiltOverrideDeg === null) {
    const collectEvents = (direction: 1 | -1) => {
      const list: Array<{ ms: number; type: 'rise' | 'set'; date: Date }> = [];
      let cursorMs = dayStartUTC.getTime();
      const endMs = dayEndUTC.getTime();
      for (let i = 0; i < 4 && cursorMs < endMs; i++) {
        const remDays = (endMs - cursorMs) / 86_400_000;
        const ev = SearchRiseSet(AstroBody.Sun, obs, direction, new Date(cursorMs), remDays, 0);
        if (!ev) break;
        const evMs = ev.date.getTime();
        if (evMs > endMs) break;
        list.push({ ms: evMs, type: direction === 1 ? 'rise' : 'set', date: ev.date });
        cursorMs = evMs + 60_000;
      }
      return list;
    };

    try {
      const rises = collectEvents(1);
      const sets = collectEvents(-1);
      const events = [...rises, ...sets].sort((a, b) => a.ms - b.ms);

      if (events.length > 0) {
        let isDay = events[0].type === 'set';
        let prevMs = dayStartUTC.getTime();
        for (const ev of events) {
          if (isDay) {
            daylightMs += Math.max(0, ev.ms - prevMs);
          }
          isDay = ev.type === 'rise';
          prevMs = ev.ms;
        }
        if (isDay) {
          daylightMs += Math.max(0, dayEndUTC.getTime() - prevMs);
        }

        sunriseUTC = rises[0]?.date ?? null;
        sunsetUTC = sets[0]?.date ?? null;
        polarState = 'normal';
      } else {
        // Zero horizon crossings on this local calendar date -> Polar Day or Polar Night
        const atmosDensity = Atmosphere(observerHeightM).density;
        const solarSemiDiamDeg = Math.asin(0.00465047 / Math.max(0.5, noonDistAU)) * RAD2DEG;
        const upperLimbCorrected =
          noonGeomAltDeg + solarSemiDiamDeg + (34 / 60) * atmosDensity;

        if (upperLimbCorrected >= 0) {
          polarState = 'polar-day';
          daylightMs = totalDayMs;
        } else {
          polarState = 'polar-night';
          daylightMs = 0;
          if (noonGeomAltDeg > -6) {
            twilightNote = `Civil twilight peak (max sun ${maxElevationDeg.toFixed(1)}°)`;
          } else if (noonGeomAltDeg > -12) {
            twilightNote = `Nautical twilight peak (max sun ${maxElevationDeg.toFixed(1)}°)`;
          } else if (noonGeomAltDeg > -18) {
            twilightNote = `Astronomical twilight peak (max sun ${maxElevationDeg.toFixed(1)}°)`;
          } else {
            twilightNote = 'Continuous darkness (no twilight)';
          }
        }
      }
    } catch {
      const analyticHrs = computeDaylightHoursAnalytic(loc.latDeg, solarDeclinationDeg, -0.833);
      daylightMs = (analyticHrs / 24) * totalDayMs;
      if (analyticHrs >= 24) polarState = 'polar-day';
      else if (analyticHrs <= 0) polarState = 'polar-night';
    }
  } else {
    const analyticHrs = computeDaylightHoursAnalytic(loc.latDeg, solarDeclinationDeg, -0.833);
    daylightMs = (analyticHrs / 24) * totalDayMs;
    if (analyticHrs >= 24) polarState = 'polar-day';
    else if (analyticHrs <= 0) polarState = 'polar-night';
  }

  daylightMs = Math.max(0, Math.min(totalDayMs, daylightMs));
  const nightMs = Math.max(0, totalDayMs - daylightMs);

  const totalDaySeconds = Math.max(1, Math.round(totalDayMs / 1000));
  const daylightSeconds = Math.max(0, Math.min(totalDaySeconds, Math.round(daylightMs / 1000)));
  const nightSeconds = totalDaySeconds - daylightSeconds;

  const daylightPercent = (daylightSeconds / totalDaySeconds) * 100;
  const nightPercent = 100 - daylightPercent;

  return {
    localDateStr,
    localDateDisplay: formatLocalDateShort(solarNoonUTC, tz),
    timeZone: tz,
    timeZoneShort: getTimeZoneShortName(solarNoonUTC, tz),
    utcOffsetLabel: formatUtcOffsetString(solarNoonUTC, tz),
    dayStartUTC,
    dayEndUTC,
    totalDayMs,
    daylightMs,
    nightMs,
    daylightSeconds,
    nightSeconds,
    totalDaySeconds,
    daylightPercent,
    nightPercent,
    isDstTransitionDay,
    dstDayKind,
    polarState,
    twilightNote,
    sunriseUTC,
    sunsetUTC,
    solarNoonUTC,
    solarDeclinationDeg,
    maxElevationDeg,
    isHypotheticalTilt: axialTiltOverrideDeg !== null,
  };
}

function integrateHemisphereAverages(decDeg: number): {
  northAvgHours: number;
  southAvgHours: number;
  northSunlitPctGeom: number;
  southSunlitPctGeom: number;
  northSunlitPctRefracted: number;
  southSunlitPctRefracted: number;
} {
  // Spherical area element dA = cos(φ) dφ -> 180 midpoint strips per hemisphere (0.5° step)
  const steps = 180;
  const dLat = 90 / steps;
  let weightSum = 0;
  let nHrsSum = 0;
  let sHrsSum = 0;
  let nGeomSum = 0;
  let sGeomSum = 0;
  let nRefrSum = 0;
  let sRefrSum = 0;

  for (let i = 0; i < steps; i++) {
    const lat = (i + 0.5) * dLat;
    const w = Math.cos(lat * DEG2RAD);
    weightSum += w;

    const nRefrHrs = computeDaylightHoursAnalytic(lat, decDeg, -0.833);
    const sRefrHrs = computeDaylightHoursAnalytic(-lat, decDeg, -0.833);
    nHrsSum += nRefrHrs * w;
    sHrsSum += sRefrHrs * w;

    nRefrSum += (nRefrHrs / 24) * w;
    sRefrSum += (sRefrHrs / 24) * w;

    nGeomSum += (computeDaylightHoursAnalytic(lat, decDeg, 0.0) / 24) * w;
    sGeomSum += (computeDaylightHoursAnalytic(-lat, decDeg, 0.0) / 24) * w;
  }

  return {
    northAvgHours: nHrsSum / weightSum,
    southAvgHours: sHrsSum / weightSum,
    northSunlitPctGeom: (nGeomSum / weightSum) * 100,
    southSunlitPctGeom: (sGeomSum / weightSum) * 100,
    northSunlitPctRefracted: (nRefrSum / weightSum) * 100,
    southSunlitPctRefracted: (sRefrSum / weightSum) * 100,
  };
}

function classifyTrend(rateMinPerDay: number): HemisphereTrend {
  if (Math.abs(rateMinPerDay) < 0.08) return 'turning-point';
  return rateMinPerDay > 0 ? 'increasing' : 'decreasing';
}

/**
 * Computes area-weighted Northern & Southern Hemisphere daily average daylight hours,
 * seasonal rate of change (±12h central difference), and instantaneous illuminated
 * hemisphere surface fractions driven by the astronomical solar declination.
 */
export function computeHemisphericDaylightStats(
  date: Date,
  axialTiltOverrideDeg: number | null = null
): HemisphericDaylightStats {
  const solarNow = computeSolarIllumination(date, { axialTiltDeg: axialTiltOverrideDeg });
  const orientNow = computeEarthOrientation(date, axialTiltOverrideDeg);
  const effectiveObliquityDeg =
    axialTiltOverrideDeg !== null ? axialTiltOverrideDeg : orientNow.trueObliquityDeg;

  const nowAvg = integrateHemisphereAverages(solarNow.solarDeclinationDeg);

  const halfDayMs = 12 * 3600_000;
  const solarMinus = computeSolarIllumination(new Date(date.getTime() - halfDayMs), {
    axialTiltDeg: axialTiltOverrideDeg,
  });
  const solarPlus = computeSolarIllumination(new Date(date.getTime() + halfDayMs), {
    axialTiltDeg: axialTiltOverrideDeg,
  });
  const minusAvg = integrateHemisphereAverages(solarMinus.solarDeclinationDeg);
  const plusAvg = integrateHemisphereAverages(solarPlus.solarDeclinationDeg);

  const northRateMinPerDay = (plusAvg.northAvgHours - minusAvg.northAvgHours) * 60;
  const southRateMinPerDay = (plusAvg.southAvgHours - minusAvg.southAvgHours) * 60;

  const polarCircleLatDeg = Math.max(0, 90 - Math.abs(solarNow.solarDeclinationDeg));
  const northPoleHrs = computeDaylightHoursAnalytic(89.9, solarNow.solarDeclinationDeg, -0.833);
  const southPoleHrs = computeDaylightHoursAnalytic(-89.9, solarNow.solarDeclinationDeg, -0.833);

  return {
    northAvgHours: nowAvg.northAvgHours,
    southAvgHours: nowAvg.southAvgHours,
    northTrend: classifyTrend(northRateMinPerDay),
    southTrend: classifyTrend(southRateMinPerDay),
    northRateMinPerDay,
    southRateMinPerDay,
    northSunlitPctGeom: nowAvg.northSunlitPctGeom,
    southSunlitPctGeom: nowAvg.southSunlitPctGeom,
    northSunlitPctRefracted: nowAvg.northSunlitPctRefracted,
    southSunlitPctRefracted: nowAvg.southSunlitPctRefracted,
    solarDeclinationDeg: solarNow.solarDeclinationDeg,
    effectiveObliquityDeg,
    polarCircleLatDeg,
    northPolarStatus:
      northPoleHrs >= 23.99 ? 'polar-day' : northPoleHrs <= 0.01 ? 'polar-night' : 'normal',
    southPolarStatus:
      southPoleHrs >= 23.99 ? 'polar-day' : southPoleHrs <= 0.01 ? 'polar-night' : 'normal',
  };
}

/**
 * Samples daylight duration across latitudes from -90°S to +90°N for the given instant.
 */
export function computeLatitudeDaylightProfile(
  date: Date,
  axialTiltOverrideDeg: number | null = null,
  stepDeg = 2
): LatitudeDaylightPoint[] {
  const solar = computeSolarIllumination(date, { axialTiltDeg: axialTiltOverrideDeg });
  const dec = solar.solarDeclinationDeg;
  const pts: LatitudeDaylightPoint[] = [];

  for (let lat = -90; lat <= 90; lat += stepDeg) {
    const daylightHours = computeDaylightHoursAnalytic(lat, dec, -0.833);
    const polarState: LatitudeDaylightPoint['polarState'] =
      daylightHours >= 23.99 ? 'polar-day' : daylightHours <= 0.01 ? 'polar-night' : 'normal';
    pts.push({
      latDeg: lat,
      daylightHours,
      nightHours: Math.max(0, 24 - daylightHours),
      polarState,
    });
  }
  return pts;
}

/**
 * Samples annual daily daylight hours across the given calendar year for a specific latitude.
 */
export function computeAnnualLocationDaylightCurve(
  year: number,
  latDeg: number,
  axialTiltOverrideDeg: number | null = null
): AnnualDaylightPoint[] {
  const startMs = Date.UTC(year, 0, 1, 12, 0, 0);
  const endMs = Date.UTC(year + 1, 0, 1, 12, 0, 0);
  const totalDays = Math.round((endMs - startMs) / 86_400_000);
  const pts: AnnualDaylightPoint[] = [];

  for (let d = 0; d <= totalDays; d += 2) {
    const dayIdx = Math.min(totalDays, d);
    const ms = startMs + dayIdx * 86_400_000;
    const solar = computeSolarIllumination(new Date(ms), { axialTiltDeg: axialTiltOverrideDeg });
    const daylightHours = computeDaylightHoursAnalytic(latDeg, solar.solarDeclinationDeg, -0.833);
    pts.push({
      dayOfYear: dayIdx,
      dateMs: ms,
      daylightHours,
      nightHours: Math.max(0, 24 - daylightHours),
      solarDeclinationDeg: solar.solarDeclinationDeg,
    });
  }
  return pts;
}
