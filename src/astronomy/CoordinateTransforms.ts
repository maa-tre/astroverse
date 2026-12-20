import type { Vec3 } from '../app/types';
import { DEG2RAD } from '../app/constants';

/**
 * Right-handed J2000 Mean Ecliptic -> Right-handed Three.js Y-up.
 * Astronomical:
 *   +X_ecl = J2000 Vernal Equinox direction
 *   +Z_ecl = North Ecliptic Pole (perpendicular to ecliptic plane)
 *   +Y_ecl = completes right-handed triad (Sun sits along +Y_ecl on June Solstice as seen from Earth)
 * Three.js Y-up:
 *   x_3 =  X_ecl
 *   y_3 =  Z_ecl  (Ecliptic North is UP)
 *   z_3 = -Y_ecl  (det = +1, preserving counterclockwise orbital motion from above +Y)
 */
export function eclipticToThree(v: Vec3): Vec3 {
  return { x: v.x, y: v.z, z: -v.y };
}

export function threeToEcliptic(v: Vec3): Vec3 {
  return { x: v.x, y: -v.z, z: v.y };
}

/**
 * Rotates a vector from J2000 Equatorial (X=vernal equinox, Z=NCP)
 * to J2000 Mean Ecliptic (X=vernal equinox, Z=NEP).
 * Positive rotation around +X by +obliquity.
 */
export function equatorialToEcliptic(v: Vec3, obliquityDeg: number): Vec3 {
  const e = obliquityDeg * DEG2RAD;
  const ce = Math.cos(e);
  const se = Math.sin(e);
  return {
    x: v.x,
    y: v.y * ce + v.z * se,
    z: -v.y * se + v.z * ce,
  };
}

/**
 * Inverse transform: J2000 Mean Ecliptic -> Equatorial.
 */
export function eclipticToEquatorial(v: Vec3, obliquityDeg: number): Vec3 {
  const e = obliquityDeg * DEG2RAD;
  const ce = Math.cos(e);
  const se = Math.sin(e);
  return {
    x: v.x,
    y: v.y * ce - v.z * se,
    z: v.y * se + v.z * ce,
  };
}

export function vecLength(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function vecNormalize(v: Vec3): Vec3 {
  const len = vecLength(v);
  if (len === 0) return { x: 0, y: 0, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function vecDot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function vecCross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function vecSub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function vecAdd(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

/**
 * Converts geographic latitude & longitude to a unit vector in Three.js SphereGeometry
 * local frame matching equirectangular UV mapping u = (lon + 180) / 360:
 *   lon =   0° (Prime Meridian) -> (+1, 0,  0)
 *   lon = +90° (East)           -> ( 0, 0, -1)
 *   lat = +90° (North Pole)     -> ( 0, +1, 0)
 */
export function latLonToSphereLocal(latDeg: number, lonDeg: number, radius = 1): Vec3 {
  const lat = latDeg * DEG2RAD;
  const lon = lonDeg * DEG2RAD;
  const cosLat = Math.cos(lat);
  return {
    x: radius * cosLat * Math.cos(lon),
    y: radius * Math.sin(lat),
    z: -radius * cosLat * Math.sin(lon),
  };
}

/**
 * Inverse of latLonToSphereLocal: converts a local point on the Earth sphere
 * back to geographic latitude/longitude in degrees.
 */
export function sphereLocalToLatLon(v: Vec3): { latDeg: number; lonDeg: number } {
  const n = vecNormalize(v);
  const latDeg = Math.asin(Math.max(-1, Math.min(1, n.y))) * (180 / Math.PI);
  const lonDeg = Math.atan2(-n.z, n.x) * (180 / Math.PI);
  return { latDeg, lonDeg };
}

/**
 * Normalizes an angle in degrees to [0, 360).
 */
export function norm360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/**
 * Normalizes longitude to [-180, +180].
 */
export function norm180(deg: number): number {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (d === -180) d = 180;
  return d;
}
