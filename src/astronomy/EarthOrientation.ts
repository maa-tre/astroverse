import { e_tilt, SiderealTime } from 'astronomy-engine';
import type { EarthOrientationData, Vec3 } from '../app/types';
import { DEG2RAD, J2000_JD, RAD2DEG } from '../app/constants';
import { getTimeScales } from './JulianDate';
import { norm360 } from './CoordinateTransforms';

/**
 * Computes IERS Earth Rotation Angle (ERA) in radians from UT1 Julian Date.
 * Formula: ERA = 2π * frac(0.7790572732640 + 1.00273781191135448 * (JD_UT1 - 2451545.0))
 */
export function computeEarthRotationAngleRad(jdUT1: number): number {
  const d = jdUT1 - J2000_JD;
  const theta = 0.7790572732640 + 1.00273781191135448 * d;
  const frac = theta - Math.floor(theta);
  return frac * 2 * Math.PI;
}

/**
 * Computes comprehensive Earth orientation parameters:
 * - ERA (IERS expression)
 * - GMST (Astronomy Engine)
 * - Mean & True Obliquity (IAU precession + nutation via Astronomy Engine e_tilt)
 * - North Celestial Pole unit vector in J2000 Mean Ecliptic
 */
export function computeEarthOrientation(
  date: Date,
  axialTiltOverrideDeg: number | null = null,
  exaggeratePrecession = false
): EarthOrientationData {
  const ts = getTimeScales(date);
  const tilt = e_tilt(ts.astroTime);
  const eraRad = computeEarthRotationAngleRad(ts.jdUT1);
  const eraDeg = norm360(eraRad * RAD2DEG);

  // Astronomy Engine SiderealTime returns GAST (hours) including equation of equinoxes
  const gmstHours = SiderealTime(ts.astroTime);
  const gmstDeg = norm360(gmstHours * 15.0);

  // General precession in longitude (~50.29 arcsec/year = 0.0139697°/year)
  const yearsSinceJ2000 = (ts.jdTT - J2000_JD) / 365.25;
  const precessionLonDeg = yearsSinceJ2000 * (50.28796 / 3600);

  const effectiveObliquityDeg =
    axialTiltOverrideDeg !== null ? axialTiltOverrideDeg : tilt.tobl;

  // In J2000 Mean Ecliptic:
  // At J2000, NCP = (0, +sin(ε), +cos(ε)) so on June Solstice (Earth at -Y_ecl, Sun at +Y_ecl)
  // dot(NCP, sunDir) = +sin(ε) > 0 (Northern Hemisphere tilted toward Sun).
  // Long-term axial precession slowly sweeps the NCP around the North Ecliptic Pole (+Z_ecl)
  // with period ~25,772 years (retrograde / clockwise from above NEP).
  const precAngleRad = exaggeratePrecession
    ? -yearsSinceJ2000 * 0.25 // exaggerated for visual demonstration only
    : -precessionLonDeg * DEG2RAD;
  const epsRad = effectiveObliquityDeg * DEG2RAD;
  const sinEps = Math.sin(epsRad);
  const cosEps = Math.cos(epsRad);

  const ncpEcliptic: Vec3 = {
    x: -sinEps * Math.sin(precAngleRad),
    y: sinEps * Math.cos(precAngleRad),
    z: cosEps,
  };

  return {
    julianDateUT1: ts.jdUT1,
    julianDateTT: ts.jdTT,
    julianDateUTC: ts.jdUTC,
    deltaTSeconds: ts.deltaTSeconds,
    eraRad,
    eraDeg,
    gmstHours,
    gmstDeg,
    meanObliquityDeg: tilt.mobl,
    trueObliquityDeg: tilt.tobl,
    nutationLonArcsec: tilt.dpsi * 3600,
    nutationOblArcsec: tilt.deps * 3600,
    precessionLonDeg,
    ncpEcliptic,
    timeScaleNote:
      'UT1 approximated from UTC (|UT1−UTC| < 0.9s without live IERS Bulletin A); TT derived via Espenak–Meeus ΔT polynomial.',
  };
}
