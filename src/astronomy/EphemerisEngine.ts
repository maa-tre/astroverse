import {
  BaryState,
  Body as AstroBody,
  GeoMoon,
  HelioState,
  MoonPhase,
  RotateState,
  RotateVector,
  Rotation_EQJ_ECL,
} from 'astronomy-engine';
import type { BodyId, BodyStateVector, LunarData, ReferenceFrame, Vec3 } from '../app/types';
import { AU_KM, BODIES, RAD2DEG } from '../app/constants';
import { getTimeScales } from './JulianDate';
import { norm360, vecLength } from './CoordinateTransforms';
import { computeKeplerState } from './OrbitalMechanics';

const EQJ_TO_ECL = Rotation_EQJ_ECL();

const BODY_MAP: Partial<Record<BodyId, AstroBody>> = {
  sun: AstroBody.Sun,
  mercury: AstroBody.Mercury,
  venus: AstroBody.Venus,
  earth: AstroBody.Earth,
  mars: AstroBody.Mars,
  jupiter: AstroBody.Jupiter,
  saturn: AstroBody.Saturn,
  uranus: AstroBody.Uranus,
  neptune: AstroBody.Neptune,
  pluto: AstroBody.Pluto,
};

/**
 * Computes heliocentric or barycentric state vectors in J2000 Mean Ecliptic coordinates
 * using Astronomy Engine (VSOP87/ELP2000-based) with Keplerian fallback for hypothetical experiments.
 */
export function getBodyState(
  id: BodyId,
  date: Date,
  frame: ReferenceFrame = 'heliocentric',
  forceCircularEarth = false
): BodyStateVector {
  const ts = getTimeScales(date);

  // Educational hypothetical override for Experiment 6: circular Earth orbit (e = 0)
  if (id === 'earth' && forceCircularEarth) {
    return computeKeplerState('earth', BODIES.earth.orbit, ts.jdTT, 0);
  }

  // Moon uses geocentric vector added to Earth heliocentric vector
  if (id === 'moon') {
    const earthState = getBodyState('earth', date, frame, forceCircularEarth);
    const moonEq = GeoMoon(ts.astroTime);
    const moonEcl = RotateVector(EQJ_TO_ECL, moonEq);
    const posAU: Vec3 = {
      x: earthState.posAU.x + moonEcl.x,
      y: earthState.posAU.y + moonEcl.y,
      z: earthState.posAU.z + moonEcl.z,
    };
    const r = vecLength(moonEcl);
    return {
      ...earthState,
      id: 'moon',
      posAU,
      distanceAU: r,
      distanceKm: r * AU_KM,
      eclipticLonDeg: norm360(Math.atan2(moonEcl.y, moonEcl.x) * RAD2DEG),
      eclipticLatDeg:
        Math.asin(Math.max(-1, Math.min(1, moonEcl.z / Math.max(1e-12, r)))) * RAD2DEG,
    };
  }

  const astroBody = BODY_MAP[id];
  if (!astroBody) {
    return computeKeplerState(id, BODIES[id].orbit, ts.jdTT);
  }

  try {
    const stateEq =
      frame === 'barycentric'
        ? BaryState(astroBody, ts.astroTime)
        : HelioState(astroBody, ts.astroTime);
    const stateEcl = RotateState(EQJ_TO_ECL, stateEq);

    const posAU: Vec3 = { x: stateEcl.x, y: stateEcl.y, z: stateEcl.z };
    const velAUd: Vec3 = { x: stateEcl.vx, y: stateEcl.vy, z: stateEcl.vz };
    const distanceAU = vecLength(posAU);
    const speedKmS = (vecLength(velAUd) * AU_KM) / 86400;

    // Also grab mean/true anomaly from Kepler elements for inspector readouts
    const kep = computeKeplerState(id, BODIES[id].orbit, ts.jdTT);

    return {
      id,
      posAU,
      velAUd,
      distanceAU,
      distanceKm: distanceAU * AU_KM,
      speedKmS,
      trueAnomalyDeg: kep.trueAnomalyDeg,
      meanAnomalyDeg: kep.meanAnomalyDeg,
      eccentricAnomalyDeg: kep.eccentricAnomalyDeg,
      eclipticLonDeg: norm360(Math.atan2(posAU.y, posAU.x) * RAD2DEG),
      eclipticLatDeg:
        distanceAU > 1e-9
          ? Math.asin(Math.max(-1, Math.min(1, posAU.z / distanceAU))) * RAD2DEG
          : 0,
      source: 'astronomy-engine',
    };
  } catch {
    return computeKeplerState(id, BODIES[id].orbit, ts.jdTT);
  }
}

/**
 * Returns state vectors for all Solar System bodies shifted into the chosen reference frame.
 */
export function getAllBodyStates(
  date: Date,
  frame: ReferenceFrame,
  forceCircularEarth = false
): Record<BodyId, BodyStateVector> {
  const effectiveEphemerisFrame: ReferenceFrame =
    frame === 'barycentric' ? 'barycentric' : 'heliocentric';

  const ids: BodyId[] = [
    'sun', 'mercury', 'venus', 'earth', 'moon',
    'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto',
  ];

  const states = {} as Record<BodyId, BodyStateVector>;
  for (const id of ids) {
    states[id] = getBodyState(id, date, effectiveEphemerisFrame, forceCircularEarth);
  }

  // Shift origin for geocentric or topocentric views so Earth sits at origin
  if (frame === 'geocentric' || frame === 'topocentric') {
    const earthPos = states.earth.posAU;
    for (const id of ids) {
      if (id === 'earth') {
        states[id] = {
          ...states[id],
          posAU: { x: 0, y: 0, z: 0 },
          distanceAU: 0,
          distanceKm: 0,
        };
      } else {
        const dx = states[id].posAU.x - earthPos.x;
        const dy = states[id].posAU.y - earthPos.y;
        const dz = states[id].posAU.z - earthPos.z;
        const d = Math.hypot(dx, dy, dz);
        states[id] = {
          ...states[id],
          posAU: { x: dx, y: dy, z: dz },
          distanceAU: d,
          distanceKm: d * AU_KM,
        };
      }
    }
  }

  return states;
}

/**
 * Returns accurate geocentric Moon position, phase angle, illuminated fraction,
 * lunar age, and readable phase name.
 */
export function getLunarData(date: Date): LunarData {
  const ts = getTimeScales(date);
  const moonEq = GeoMoon(ts.astroTime);
  const moonEcl = RotateVector(EQJ_TO_ECL, moonEq);
  const posKm: Vec3 = {
    x: moonEcl.x * AU_KM,
    y: moonEcl.y * AU_KM,
    z: moonEcl.z * AU_KM,
  };
  const distanceKm = vecLength(posKm);

  // Astronomy Engine MoonPhase: 0=New, 90=First Quarter, 180=Full, 270=Last Quarter
  const elongationDeg = norm360(MoonPhase(ts.astroTime));
  const phaseAngleDeg = Math.abs(180 - elongationDeg);
  const illuminationFraction = (1 - Math.cos(elongationDeg * (Math.PI / 180))) / 2;
  const ageDays = (elongationDeg / 360) * 29.530588853;

  let phaseName = 'New Moon';
  if (elongationDeg < 22.5 || elongationDeg >= 337.5) phaseName = 'New Moon';
  else if (elongationDeg < 67.5) phaseName = 'Waxing Crescent';
  else if (elongationDeg < 112.5) phaseName = 'First Quarter';
  else if (elongationDeg < 157.5) phaseName = 'Waxing Gibbous';
  else if (elongationDeg < 202.5) phaseName = 'Full Moon';
  else if (elongationDeg < 247.5) phaseName = 'Waning Gibbous';
  else if (elongationDeg < 292.5) phaseName = 'Last Quarter';
  else phaseName = 'Waning Crescent';

  return {
    geocentricPosKm: posKm,
    distanceKm,
    phaseAngleDeg,
    illuminationFraction,
    phaseName,
    ageDays,
    elongationDeg,
    inclinationDeg: 5.145,
  };
}
