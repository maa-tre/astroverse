import {
  Body as AstroBody,
  Equator,
  Horizon,
  Illumination,
  MoonPhase,
  Observer,
  SearchHourAngle,
  SearchRiseSet,
} from 'astronomy-engine';
import type { LunarObserverData, ObserverLocation, Vec3 } from '../app/types';
import { AU_KM, DEG2RAD, RAD2DEG } from '../app/constants';
import { getLocalDayStartUtc, resolveTimeZone } from '../utils/timeZone';

const MOON_RADIUS_KM = 1737.4;

function altAzToEnu(altDeg: number, azDeg: number): Vec3 {
  const alt = altDeg * DEG2RAD;
  const az = azDeg * DEG2RAD;
  const c = Math.cos(alt);
  // Matches SkyDomeScene: +X = East, -Z = North, +Y = Zenith
  return {
    x: c * Math.sin(az),
    y: Math.sin(alt),
    z: -c * Math.cos(az),
  };
}

function classifyLunarPhaseName(elongationDeg: number): string {
  const e = ((elongationDeg % 360) + 360) % 360;
  if (e < 11.25 || e >= 348.75) return 'New Moon';
  if (e < 78.75) return 'Waxing Crescent';
  if (e < 101.25) return 'First Quarter';
  if (e < 168.75) return 'Waxing Gibbous';
  if (e < 191.25) return 'Full Moon';
  if (e < 258.75) return 'Waning Gibbous';
  if (e < 281.25) return 'Last Quarter';
  return 'Waning Crescent';
}

/**
 * Computes full topocentric Moon observation data for any observer location & time:
 * - Apparent altitude & azimuth (including lunar parallax and atmospheric refraction)
 * - Exact topocentric distance (km) and apparent angular diameter (arcminutes)
 * - Live phase angle, illumination fraction, phase name, and lunar age
 * - Same-day moonrise/moonset/transit AND next upcoming moonrise/moonset
 * - Sun-to-Moon sky direction vector for physically accurate 3D phase illumination
 * - 24-hour lunar trajectory arc across the local sky
 */
export function computeLunarObserverData(
  date: Date,
  loc: ObserverLocation,
  useRefraction = true
): LunarObserverData {
  const obs = new Observer(loc.latDeg, loc.lonDeg, loc.elevationM);
  const tz = resolveTimeZone(loc.ianaTimeZone, loc.lonDeg);

  // Topocentric apparent equatorial coordinates (includes lunar parallax & aberration!)
  const moonEq = Equator(AstroBody.Moon, date, obs, true, true);
  const moonHor = Horizon(date, obs, moonEq.ra, moonEq.dec, useRefraction ? 'normal' : undefined);
  const moonHorNoRef = Horizon(date, obs, moonEq.ra, moonEq.dec, undefined);

  // Sun topocentric coordinates for exact phase illumination direction in the sky dome
  const sunEq = Equator(AstroBody.Sun, date, obs, true, true);
  const sunHor = Horizon(date, obs, sunEq.ra, sunEq.dec, useRefraction ? 'normal' : undefined);

  const distanceKm = moonEq.dist * AU_KM;
  const angularDiameterArcmin = 2 * Math.atan(MOON_RADIUS_KM / distanceKm) * RAD2DEG * 60;

  const moonPhaseDeg = MoonPhase(date);
  const illum = Illumination(AstroBody.Moon, date);
  const illuminationFraction = illum.phase_fraction;
  const phaseAngleDeg = illum.phase_angle;
  const phaseName = classifyLunarPhaseName(moonPhaseDeg);
  const ageDays = (moonPhaseDeg / 360) * 29.530588853;

  // Same local calendar day rise / set / transit
  const dayStartUTC = getLocalDayStartUtc(date, tz);
  let moonriseUTC: Date | null = null;
  let moonsetUTC: Date | null = null;
  let transitUTC: Date | null = null;
  let nextMoonriseUTC: Date | null = null;
  let nextMoonsetUTC: Date | null = null;
  let lunarState: 'normal' | 'always-above' | 'always-below' = 'normal';

  try {
    const mr = SearchRiseSet(AstroBody.Moon, obs, +1, dayStartUTC, 1, loc.elevationM);
    const ms = SearchRiseSet(AstroBody.Moon, obs, -1, dayStartUTC, 1, loc.elevationM);
    moonriseUTC = mr ? mr.date : null;
    moonsetUTC = ms ? ms.date : null;

    if (!mr && !ms) {
      const noonCheck = new Date(dayStartUTC.getTime() + 12 * 3600_000);
      const eqCheck = Equator(AstroBody.Moon, noonCheck, obs, true, true);
      const altCheck = Horizon(noonCheck, obs, eqCheck.ra, eqCheck.dec, 'normal').altitude;
      lunarState = altCheck >= 0 ? 'always-above' : 'always-below';
    }

    const tr = SearchHourAngle(AstroBody.Moon, obs, 0, dayStartUTC, +1);
    if (tr && tr.time.date.getTime() - dayStartUTC.getTime() < 26 * 3600_000) {
      transitUTC = tr.time.date;
    }

    const nextMr = SearchRiseSet(AstroBody.Moon, obs, +1, date, 30, loc.elevationM);
    const nextMs = SearchRiseSet(AstroBody.Moon, obs, -1, date, 30, loc.elevationM);
    nextMoonriseUTC = nextMr ? nextMr.date : null;
    nextMoonsetUTC = nextMs ? nextMs.date : null;
  } catch {
    // Gracefully handle extreme polar latitudes if search hits boundary
  }

  // Sample 24-hour lunar path centered on the selected observation time (-12h to +12h, 30-min steps)
  const diurnalPath: LunarObserverData['diurnalPath'] = [];
  for (let h = -12; h <= 12; h += 0.5) {
    const sampleDate = new Date(date.getTime() + h * 3600_000);
    const eqS = Equator(AstroBody.Moon, sampleDate, obs, true, true);
    const horS = Horizon(sampleDate, obs, eqS.ra, eqS.dec, useRefraction ? 'normal' : undefined);
    diurnalPath.push({
      offsetHour: h,
      altitudeDeg: horS.altitude,
      azimuthDeg: horS.azimuth,
    });
  }

  return {
    altitudeDeg: moonHor.altitude,
    azimuthDeg: moonHor.azimuth,
    altitudeNoRefractionDeg: moonHorNoRef.altitude,
    distanceKm,
    angularDiameterArcmin,
    phaseAngleDeg,
    moonPhaseDeg,
    illuminationFraction,
    phaseName,
    ageDays,
    moonriseUTC,
    moonsetUTC,
    transitUTC,
    nextMoonriseUTC,
    nextMoonsetUTC,
    sunDirInSky: altAzToEnu(sunHor.altitude, sunHor.azimuth),
    moonDirInSky: altAzToEnu(moonHor.altitude, moonHor.azimuth),
    isAboveHorizon: moonHor.altitude > -0.25,
    lunarState,
    diurnalPath,
  };
}
