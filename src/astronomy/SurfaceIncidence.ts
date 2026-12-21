import type { ExperimentOverrides, ObserverLocation } from '../app/types';
import { AU_KM, DEG2RAD, RAD2DEG } from '../app/constants';
import { eclipticToThree, norm180, vecNormalize } from './CoordinateTransforms';
import { computeEarthOrientation } from './EarthOrientation';
import { computeSolarIllumination } from './SolarPosition';

/**
 * WGS84 Reference Ellipsoid Parameters
 * Source: NIMA TR8350.2 / EPSG:4326
 */
export const WGS84_A_M = 6_378_137.0;
export const WGS84_F = 1 / 298.257223563;
export const WGS84_B_M = WGS84_A_M * (1 - WGS84_F);
export const WGS84_E2 = 2 * WGS84_F - WGS84_F * WGS84_F; // ~0.00669437999014

export interface Vec3Plain {
  x: number;
  y: number;
  z: number;
}

export interface WGS84SurfaceGeometry {
  geodeticLatDeg: number;
  geocentricLatDeg: number;
  lonDeg: number;
  elevationM: number;
  /** Difference |φ_geodetic - φ_geocentric| in degrees (0° at equator/poles, max ~0.1924° at ±45°) */
  normalDeflectionDeg: number;
  /** Prime vertical radius of curvature N(φ) in meters */
  primeVerticalRadiusM: number;
  /** ECEF position in meters in Three.js body-fixed axes (X=0°E, Y=North, Z=-90°E) */
  ecefMeters: Vec3Plain;
  /** Normalized outward WGS84 geodetic surface normal in Three.js body-fixed spinGroup axes */
  normalLocal: Vec3Plain;
  /** Unit radial direction from Earth center to the WGS84 surface point (differs from normalLocal!) */
  geocentricRadialLocal: Vec3Plain;
  /** Unit local East tangent vector in body-fixed axes */
  eastLocal: Vec3Plain;
  /** Unit local North tangent vector in body-fixed axes */
  northLocal: Vec3Plain;
}

export interface SurfaceIncidenceResult {
  wgs84: WGS84SurfaceGeometry;
  /** Outward WGS84 geodetic normal in J2000 Three.js world space */
  normalWorld: Vec3Plain;
  /** Local North tangent vector in J2000 Three.js world space */
  northWorld: Vec3Plain;
  /** Local East tangent vector in J2000 Three.js world space */
  eastWorld: Vec3Plain;
  /** Normalized direction from the selected WGS84 surface point toward the Sun (world space) */
  sunDirFromSurfaceWorld: Vec3Plain;
  /** Normalized geocentric Earth->Sun unit vector (world space) */
  sunDirGeocentricWorld: Vec3Plain;
  /** Solar zenith angle θ_z = arccos(n · s) in degrees [0, 180] */
  solarZenithAngleDeg: number;
  /** Complementary incidence angle measured from local tangent plane: θ_i = 90° - θ_z [-90, 90] */
  solarIncidenceAngleDeg: number;
  /** Geometric solar elevation above local WGS84 tangent plane (equals 90° - θ_z) */
  solarElevationDeg: number;
  /** True strictly when θ_z <= 90° (surface receives direct sunlight) */
  directSunlight: boolean;
  /** Normalized geometric direct illumination I_rel = max(0, cos θ_z) as a fraction [0, 1] */
  relativeIlluminationFraction: number;
  /** Percentage [0, 100] */
  relativeIlluminationPct: number;
  /** Solar declination δ in degrees */
  solarDeclinationDeg: number;
  /** True obliquity / axial tilt in degrees */
  axialTiltDeg: number;
  /** Local apparent solar azimuth clockwise from true North [0, 360) */
  solarAzimuthDeg: number;
  /** Local apparent solar time in hours [0, 24) */
  localSolarTimeHours: number;
  /** Subsolar latitude & longitude in degrees */
  subsolarLatDeg: number;
  subsolarLonDeg: number;
  /** Three.js spinGroup Y rotation (radians) */
  gmstRad: number;
  /** North Celestial Pole unit vector in Three.js world space */
  ncpThree: Vec3Plain;
}

function rotateBodyLocalToWorld(
  vLocal: Vec3Plain,
  gmstRad: number,
  ncpThree: Vec3Plain
): Vec3Plain {
  // 1. Spin around body +Y axis by +gmstRad (matches THREE.Object3D.rotation.y = gmstRad)
  const cg = Math.cos(gmstRad);
  const sg = Math.sin(gmstRad);
  const xSpin = vLocal.x * cg + vLocal.z * sg;
  const ySpin = vLocal.y;
  const zSpin = -vLocal.x * sg + vLocal.z * cg;

  // 2. Align +Y (0, 1, 0) to ncpThree via shortest-arc quaternion (Rodrigues / setFromUnitVectors)
  const ux = ncpThree.x;
  const uy = ncpThree.y;
  const uz = ncpThree.z;
  // dot((0,1,0), ncpThree) = uy; cross((0,1,0), ncpThree) = (uz, 0, -ux)
  const dot = Math.max(-1, Math.min(1, uy));
  if (dot > 0.9999999) {
    return { x: xSpin, y: ySpin, z: zSpin };
  }
  if (dot < -0.9999999) {
    return { x: xSpin, y: -ySpin, z: -zSpin };
  }
  const s = Math.sqrt((1 + dot) * 2);
  const invS = 1 / s;
  const qx = uz * invS;
  const qy = 0;
  const qz = -ux * invS;
  const qw = s * 0.5;

  // v' = q * v * q^-1
  const ix = qw * xSpin + qy * zSpin - qz * ySpin;
  const iy = qw * ySpin + qz * xSpin - qx * zSpin;
  const iz = qw * zSpin + qx * ySpin - qy * xSpin;
  const iw = -qx * xSpin - qy * ySpin - qz * zSpin;

  return {
    x: ix * qw + iw * -qx + iy * -qz - iz * -qy,
    y: iy * qw + iw * -qy + iz * -qx - ix * -qz,
    z: iz * qw + iw * -qz + ix * -qy - iy * -qx,
  };
}

/**
 * Computes exact WGS84 ellipsoid position, geodetic outward normal,
 * geocentric radial vector, and local East/North tangent frame.
 */
export function computeWGS84SurfaceGeometry(
  latDeg: number,
  lonDeg: number,
  elevationM = 0
): WGS84SurfaceGeometry {
  const clampedLat = Math.max(-90, Math.min(90, latDeg));
  const phi = clampedLat * DEG2RAD;
  const lam = lonDeg * DEG2RAD;

  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinLam = Math.sin(lam);
  const cosLam = Math.cos(lam);

  const N = WGS84_A_M / Math.sqrt(1 - WGS84_E2 * sinPhi * sinPhi);

  // ECEF mapped to Three.js Earth spinGroup frame:
  //   X_3 =  X_ecef (0°E)
  //   Y_3 =  Z_ecef (North Pole)
  //   Z_3 = -Y_ecef (-90°E so +90°E lies along -Z_3, preserving right-handedness)
  const horizM = (N + elevationM) * cosPhi;
  const ecefMeters: Vec3Plain = {
    x: horizM * cosLam,
    y: (N * (1 - WGS84_E2) + elevationM) * sinPhi,
    z: -horizM * sinLam,
  };

  // True geodetic outward normal perpendicular to the WGS84 tangent plane:
  // ∇((x^2 + z^2)/a^2 + y^2/b^2) normalized = (cos φ cos λ, sin φ, -cos φ sin λ)
  const normalLocal = vecNormalize({
    x: cosPhi * cosLam,
    y: sinPhi,
    z: -cosPhi * sinLam,
  });

  // Geocentric radial direction from Earth's center to the WGS84 surface point
  const geocentricRadialLocal = vecNormalize(ecefMeters);
  const rHoriz = Math.hypot(ecefMeters.x, ecefMeters.z);
  const geocentricLatDeg = Math.atan2(ecefMeters.y, rHoriz) * RAD2DEG;
  const normalDeflectionDeg = Math.abs(clampedLat - geocentricLatDeg);

  // Local East & North tangent unit vectors (tangent to WGS84 ellipsoid)
  const eastLocal = vecNormalize({
    x: -sinLam,
    y: 0,
    z: -cosLam,
  });
  const northLocal = vecNormalize({
    x: -sinPhi * cosLam,
    y: cosPhi,
    z: sinPhi * sinLam,
  });

  return {
    geodeticLatDeg: clampedLat,
    geocentricLatDeg,
    lonDeg: norm180(lonDeg),
    elevationM,
    normalDeflectionDeg,
    primeVerticalRadiusM: N,
    ecefMeters,
    normalLocal,
    geocentricRadialLocal,
    eastLocal,
    northLocal,
  };
}

/**
 * Computes exact 3D WGS84 surface normal vector, toward-Sun direction from that surface point,
 * Solar Zenith Angle θ_z = arccos(n · s), Solar Incidence Angle θ_i = 90° - θ_z,
 * Direct Sunlight flag, and relative geometric illumination max(0, cos θ_z).
 */
export function computeSurfaceIncidence(
  date: Date,
  observer: Pick<ObserverLocation, 'latDeg' | 'lonDeg' | 'elevationM'>,
  overrides?: Partial<ExperimentOverrides>
): SurfaceIncidenceResult {
  const tiltOverride =
    overrides?.axialTiltDeg !== undefined ? overrides.axialTiltDeg : null;
  const exaggeratePrec = Boolean(overrides?.exaggeratePrecession);

  const orient = computeEarthOrientation(date, tiltOverride, exaggeratePrec);
  const solar = computeSolarIllumination(date, overrides);

  const rotMult = overrides?.rotationRateMultiplier ?? 1;
  let gmstDeg = orient.gmstDeg;
  if (rotMult !== 1) {
    const hrsFromSolstice = (date.getTime() - Date.UTC(2026, 11, 21, 20, 50, 0)) / 3600_000;
    gmstDeg += hrsFromSolstice * 15.0410686 * (rotMult - 1);
  }
  const gmstRad = gmstDeg * DEG2RAD;
  const ncpThree = vecNormalize(eclipticToThree(orient.ncpEcliptic));
  const sunDirGeocentricWorld = vecNormalize(eclipticToThree(solar.sunDirEcliptic));

  const wgs84 = computeWGS84SurfaceGeometry(
    observer.latDeg,
    observer.lonDeg,
    observer.elevationM ?? 0
  );

  const normalWorld = vecNormalize(rotateBodyLocalToWorld(wgs84.normalLocal, gmstRad, ncpThree));
  const northWorld = vecNormalize(rotateBodyLocalToWorld(wgs84.northLocal, gmstRad, ncpThree));
  const eastWorld = vecNormalize(rotateBodyLocalToWorld(wgs84.eastLocal, gmstRad, ncpThree));
  const surfacePosWorldM = rotateBodyLocalToWorld(wgs84.ecefMeters, gmstRad, ncpThree);

  // Topocentric vector from the exact WGS84 surface location toward the Sun
  const sunDistM = solar.sunEarthDistanceAU * AU_KM * 1000;
  const sunDirFromSurfaceWorld = vecNormalize({
    x: sunDirGeocentricWorld.x * sunDistM - surfacePosWorldM.x,
    y: sunDirGeocentricWorld.y * sunDistM - surfacePosWorldM.y,
    z: sunDirGeocentricWorld.z * sunDistM - surfacePosWorldM.z,
  });

  const cosZenith = Math.max(
    -1,
    Math.min(
      1,
      normalWorld.x * sunDirFromSurfaceWorld.x +
        normalWorld.y * sunDirFromSurfaceWorld.y +
        normalWorld.z * sunDirFromSurfaceWorld.z
    )
  );
  const solarZenithAngleDeg = Math.acos(cosZenith) * RAD2DEG;
  const solarIncidenceAngleDeg = 90 - solarZenithAngleDeg;
  const solarElevationDeg = solarIncidenceAngleDeg;
  const directSunlight = solarZenithAngleDeg <= 90;
  const relativeIlluminationFraction = Math.max(0, cosZenith);
  const relativeIlluminationPct = relativeIlluminationFraction * 100;

  // Azimuth clockwise from North in local tangent plane
  const sNorth =
    sunDirFromSurfaceWorld.x * northWorld.x +
    sunDirFromSurfaceWorld.y * northWorld.y +
    sunDirFromSurfaceWorld.z * northWorld.z;
  const sEast =
    sunDirFromSurfaceWorld.x * eastWorld.x +
    sunDirFromSurfaceWorld.y * eastWorld.y +
    sunDirFromSurfaceWorld.z * eastWorld.z;
  const solarAzimuthDeg = ((Math.atan2(sEast, sNorth) * RAD2DEG) % 360 + 360) % 360;

  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600 +
    date.getUTCMilliseconds() / 3600_000;
  const localSolarTimeHours =
    ((utcHours + wgs84.lonDeg / 15 + solar.equationOfTimeMinutes / 60) % 24 + 24) % 24;

  const effectiveTilt =
    tiltOverride !== null ? tiltOverride : orient.trueObliquityDeg;

  return {
    wgs84,
    normalWorld,
    northWorld,
    eastWorld,
    sunDirFromSurfaceWorld,
    sunDirGeocentricWorld,
    solarZenithAngleDeg,
    solarIncidenceAngleDeg,
    solarElevationDeg,
    directSunlight,
    relativeIlluminationFraction,
    relativeIlluminationPct,
    solarDeclinationDeg: solar.solarDeclinationDeg,
    axialTiltDeg: effectiveTilt,
    solarAzimuthDeg,
    localSolarTimeHours,
    subsolarLatDeg: solar.subsolarLatDeg,
    subsolarLonDeg: solar.subsolarLonDeg,
    gmstRad,
    ncpThree,
  };
}

/**
 * Finds the exact instant closest to `baseDate` (within ±12h) when the selected longitude
 * experiences the target local apparent solar time (default = 12.0h Local Solar Noon,
 * where subsolarLon == observer.lonDeg).
 */
export function snapDateToLocalSolarTime(
  baseDate: Date,
  lonDeg: number,
  targetSolarHour = 12,
  overrides?: Partial<ExperimentOverrides>
): Date {
  const targetSubsolarLon = norm180(lonDeg - (targetSolarHour - 12) * 15);
  let tMs = baseDate.getTime();
  for (let iter = 0; iter < 3; iter++) {
    const sol = computeSolarIllumination(new Date(tMs), overrides);
    const deltaLon = norm180(sol.subsolarLonDeg - targetSubsolarLon);
    // Earth rotates eastward ~15°/hr -> subsolar longitude moves westward 15°/hr
    tMs += (deltaLon / 15) * 3600_000;
  }
  return new Date(tMs);
}
