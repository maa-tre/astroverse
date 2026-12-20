import type { BodyId, BodyStateVector, OrbitalElements, Vec3 } from '../app/types';
import { AU_KM, DEG2RAD, J2000_JD, RAD2DEG } from '../app/constants';
import { norm360, vecLength } from './CoordinateTransforms';

// Solar gravitational parameter GM_sun in AU^3 / day^2 (Gaussian gravitational constant k^2)
const MU_SUN_AU3_DAY2 = 0.0002959122082855911;

/**
 * Solves Kepler's Equation M = E - e * sin(E) for eccentric anomaly E (radians)
 * using Newton-Raphson iteration with high convergence stability.
 */
export function solveKeplerEquation(meanAnomalyRad: number, eccentricity: number): number {
  const M = ((meanAnomalyRad % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let E = eccentricity < 0.8 ? M : Math.PI;
  for (let i = 0; i < 16; i++) {
    const f = E - eccentricity * Math.sin(E) - M;
    const fp = 1 - eccentricity * Math.cos(E);
    const delta = f / fp;
    E -= delta;
    if (Math.abs(delta) < 1e-12) break;
  }
  return E;
}

/**
 * Transforms orbital-plane coordinates (x_orb, y_orb, 0) into J2000 Mean Ecliptic
 * using the 3-1-3 Euler rotation sequence: Ω (ascending node), i (inclination), ω (arg periapsis).
 */
export function orbitalPlaneToEcliptic(
  xOrb: number,
  yOrb: number,
  el: OrbitalElements
): Vec3 {
  const O = el.longitudeAscendingNodeDeg * DEG2RAD;
  const inc = el.inclinationDeg * DEG2RAD;
  const w = el.argumentOfPeriapsisDeg * DEG2RAD;

  const cosO = Math.cos(O);
  const sinO = Math.sin(O);
  const cosW = Math.cos(w);
  const sinW = Math.sin(w);
  const cosI = Math.cos(inc);
  const sinI = Math.sin(inc);

  const px = (cosO * cosW - sinO * sinW * cosI) * xOrb + (-cosO * sinW - sinO * cosW * cosI) * yOrb;
  const py = (sinO * cosW + cosO * sinW * cosI) * xOrb + (-sinO * sinW + cosO * cosW * cosI) * yOrb;
  const pz = (sinW * sinI) * xOrb + (cosW * sinI) * yOrb;

  return { x: px, y: py, z: pz };
}

/**
 * Computes heliocentric state vector from Keplerian elements at a given Julian Date.
 * Used for orbital curve generation, Pluto fallback, and hypothetical circular-orbit experiments (e = 0).
 */
export function computeKeplerState(
  id: BodyId,
  el: OrbitalElements,
  jdTT: number,
  eccentricityOverride?: number
): BodyStateVector {
  const a = el.semiMajorAxisAU;
  const e = eccentricityOverride !== undefined ? eccentricityOverride : el.eccentricity;
  const daysSinceJ2000 = jdTT - J2000_JD;

  if (a <= 0 || el.orbitalPeriodDays <= 0) {
    return {
      id,
      posAU: { x: 0, y: 0, z: 0 },
      velAUd: { x: 0, y: 0, z: 0 },
      distanceAU: 0,
      distanceKm: 0,
      speedKmS: 0,
      trueAnomalyDeg: 0,
      meanAnomalyDeg: 0,
      eccentricAnomalyDeg: 0,
      eclipticLonDeg: 0,
      eclipticLatDeg: 0,
      source: 'kepler-j2000',
    };
  }

  const n = (2 * Math.PI) / el.orbitalPeriodDays; // mean motion (rad/day)
  const M0 = el.meanAnomalyJ2000Deg * DEG2RAD;
  const M = M0 + n * daysSinceJ2000;
  const E = solveKeplerEquation(M, e);

  // Orbital radius and true anomaly
  const r = a * (1 - e * Math.cos(E));
  const nu = Math.atan2(Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(E), Math.cos(E) - e);

  // Orbital-plane position
  const xOrb = r * Math.cos(nu);
  const yOrb = r * Math.sin(nu);

  // Orbital-plane velocity (from vis-viva / eccentric anomaly derivative)
  const factor = Math.sqrt(MU_SUN_AU3_DAY2 * a) / r;
  const vxOrb = -factor * Math.sin(E);
  const vyOrb = factor * Math.sqrt(Math.max(0, 1 - e * e)) * Math.cos(E);

  const posAU = orbitalPlaneToEcliptic(xOrb, yOrb, el);
  const velAUd = orbitalPlaneToEcliptic(vxOrb, vyOrb, el);

  const distanceAU = vecLength(posAU);
  const speedAUd = vecLength(velAUd);
  const speedKmS = (speedAUd * AU_KM) / 86400;

  return {
    id,
    posAU,
    velAUd,
    distanceAU,
    distanceKm: distanceAU * AU_KM,
    speedKmS,
    trueAnomalyDeg: norm360(nu * RAD2DEG),
    meanAnomalyDeg: norm360(M * RAD2DEG),
    eccentricAnomalyDeg: norm360(E * RAD2DEG),
    eclipticLonDeg: norm360(Math.atan2(posAU.y, posAU.x) * RAD2DEG),
    eclipticLatDeg: Math.asin(Math.max(-1, Math.min(1, posAU.z / Math.max(1e-12, distanceAU)))) * RAD2DEG,
    source: 'kepler-j2000',
  };
}

/**
 * Samples a full closed elliptical orbit curve in J2000 Mean Ecliptic AU coordinates.
 */
export function sampleKeplerOrbit(
  el: OrbitalElements,
  segments = 180,
  eccentricityOverride?: number
): Vec3[] {
  const pts: Vec3[] = [];
  const a = el.semiMajorAxisAU;
  const e = eccentricityOverride !== undefined ? eccentricityOverride : el.eccentricity;
  const sqrtOneMinusE2 = Math.sqrt(Math.max(0, 1 - e * e));

  for (let i = 0; i <= segments; i++) {
    const E = (i / segments) * 2 * Math.PI;
    const xOrb = a * (Math.cos(E) - e);
    const yOrb = a * sqrtOneMinusE2 * Math.sin(E);
    pts.push(orbitalPlaneToEcliptic(xOrb, yOrb, el));
  }
  return pts;
}

/**
 * Vis-viva theoretical speed (km/s) given heliocentric radius r and semi-major axis a (both AU).
 */
export function visVivaSpeedKmS(rAU: number, aAU: number): number {
  const vAUd = Math.sqrt(Math.max(0, MU_SUN_AU3_DAY2 * (2 / rAU - 1 / aAU)));
  return (vAUd * AU_KM) / 86400;
}
