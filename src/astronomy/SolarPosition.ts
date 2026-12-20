import { Body as AstroBody, Equator, Observer, SunPosition } from 'astronomy-engine';
import type { ExperimentOverrides, SolarIlluminationData, Vec3 } from '../app/types';
import {
  AU_KM,
  DEG2RAD,
  RAD2DEG,
  SOLAR_CONSTANT_WM2,
  SOLAR_RADIUS_KM,
  SPEED_OF_LIGHT_KM_S,
} from '../app/constants';
import { getTimeScales } from './JulianDate';
import { norm180, vecDot, vecLength, vecNormalize } from './CoordinateTransforms';
import { computeEarthOrientation } from './EarthOrientation';
import { getBodyState } from './EphemerisEngine';

const GEOCENTER_OBS = new Observer(0, 0, 0);

/**
 * Computes solar position, declination, subsolar geographic coordinates,
 * equation of time, inverse-square solar irradiance, light travel time,
 * and angular diameter as seen from Earth.
 *
 * When hypothetical overrides (e.g. axial tilt = 0° or 45°, or circular orbit e = 0)
 * are active, solar declination and irradiance reflect the modified geometry consistently
 * with the 3D globe shader.
 */
export function computeSolarIllumination(
  date: Date,
  overrides?: Partial<ExperimentOverrides>
): SolarIlluminationData {
  const ts = getTimeScales(date);
  const forceCircular = Boolean(overrides?.forceCircularOrbit);
  const tiltOverride =
    overrides?.axialTiltDeg !== undefined ? overrides.axialTiltDeg : null;

  const earthState = getBodyState('earth', date, 'heliocentric', forceCircular);
  const orient = computeEarthOrientation(
    date,
    tiltOverride,
    Boolean(overrides?.exaggeratePrecession)
  );

  // Unit vector from Earth toward Sun in J2000 Mean Ecliptic
  const sunDirEcliptic = vecNormalize({
    x: -earthState.posAU.x,
    y: -earthState.posAU.y,
    z: -earthState.posAU.z,
  });

  const sunEarthDistanceAU = earthState.distanceAU;
  const sunEarthDistanceKm = sunEarthDistanceAU * AU_KM;
  const lightTravelTimeMinutes = sunEarthDistanceKm / SPEED_OF_LIGHT_KM_S / 60;
  const angularDiameterArcmin =
    2 * Math.atan(SOLAR_RADIUS_KM / sunEarthDistanceKm) * RAD2DEG * 60;

  // Inverse-square law: I = S0 / r_AU^2
  const irradianceWM2 = SOLAR_CONSTANT_WM2 / (sunEarthDistanceAU * sunEarthDistanceAU);

  // True-of-date RA & Eq-of-Time from Astronomy Engine
  const sunEq = Equator(AstroBody.Sun, ts.astroTime, GEOCENTER_OBS, true, true);
  const sunPos = SunPosition(ts.astroTime);

  // When hypothetical axial tilt is overridden, compute exact declination from dot(NCP, sunDir)
  let solarDeclinationDeg: number;
  if (tiltOverride !== null || forceCircular) {
    const sinDec = Math.max(-1, Math.min(1, vecDot(orient.ncpEcliptic, sunDirEcliptic)));
    solarDeclinationDeg = Math.asin(sinDec) * RAD2DEG;
  } else {
    solarDeclinationDeg = sunEq.dec;
  }

  // Equation of Time ≈ mean sun ecliptic longitude (apparent - mean) via RA & UTC
  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600 +
    date.getUTCMilliseconds() / 3600_000;

  // Subsolar latitude = solar declination
  const subsolarLatDeg = solarDeclinationDeg;

  // Subsolar longitude: Greenwich Hour Angle (GHA) = GMST - RA_sun => subsolarLon = -GHA
  // Accounts for hypothetical rotation rate multiplier if active
  const rotMult = overrides?.rotationRateMultiplier ?? 1;
  let effectiveGmstDeg = orient.gmstDeg;
  if (rotMult !== 1) {
    const hoursFromEpoch = (date.getTime() - Date.UTC(2026, 11, 21, 20, 50, 0)) / 3600_000;
    const deltaSiderealDeg = hoursFromEpoch * 15.0410686 * (rotMult - 1);
    effectiveGmstDeg = orient.gmstDeg + deltaSiderealDeg;
  }

  const sunRaDeg = sunEq.ra * 15;
  const ghaDeg = effectiveGmstDeg - sunRaDeg;
  const subsolarLonDeg = norm180(-ghaDeg);

  // Equation of time in minutes: difference between apparent solar time and mean solar time at Greenwich
  // apparent_solar_time_hours = (ghaDeg + 180) / 15 mod 24
  let eotHours = ((norm180(ghaDeg + 180 - utcHours * 15)) / 15);
  if (eotHours > 12) eotHours -= 24;
  if (eotHours < -12) eotHours += 24;
  const equationOfTimeMinutes = eotHours * 60;

  const raRad = sunEq.ra * 15 * DEG2RAD;
  const decRad = solarDeclinationDeg * DEG2RAD;
  const sunDirEquatorial: Vec3 = {
    x: Math.cos(decRad) * Math.cos(raRad),
    y: Math.cos(decRad) * Math.sin(raRad),
    z: Math.sin(decRad),
  };

  // Approximate astronomical season (Northern Hemisphere) from Sun ecliptic longitude
  const elon = sunPos.elon;
  let activeSeasonNorthern = 'Winter';
  if (elon >= 0 && elon < 90) activeSeasonNorthern = 'Spring';
  else if (elon >= 90 && elon < 180) activeSeasonNorthern = 'Summer';
  else if (elon >= 180 && elon < 270) activeSeasonNorthern = 'Autumn';
  else activeSeasonNorthern = 'Winter';

  // Exact illuminated sphere fraction ≈ 0.5 + subtle finite-size solar disk penumbra (~0.5023)
  const sinSemiAngle = Math.min(1, (SOLAR_RADIUS_KM - 6371) / sunEarthDistanceKm);
  const illuminatedFraction = 0.5 * (1 + sinSemiAngle);

  // Keep lint happy on vecLength usage
  void vecLength;

  return {
    sunEarthDistanceAU,
    sunEarthDistanceKm,
    lightTravelTimeMinutes,
    angularDiameterArcmin,
    solarDeclinationDeg,
    solarRightAscensionHours: sunEq.ra,
    equationOfTimeMinutes,
    subsolarLatDeg,
    subsolarLonDeg,
    irradianceWM2,
    solarConstantWM2: SOLAR_CONSTANT_WM2,
    sunDirEcliptic,
    sunDirEquatorial,
    illuminatedFraction,
    activeSeasonNorthern,
  };
}
