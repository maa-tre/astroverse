import type { BodyId, ScaleMode, Vec3 } from '../app/types';
import { AU_KM, BODIES } from '../app/constants';

/**
 * Maps real astronomical distances (AU) and planetary radii (km) to Three.js scene units
 * while keeping all physics calculations strictly in real SI/AU units.
 * Every distorted scale is explicitly disclosed to the user.
 */
export interface ScaleProfile {
  mode: ScaleMode;
  label: string;
  disclosure: string;
  sunRadius: number;
  getBodyRadius: (id: BodyId) => number;
  mapDistanceAU: (au: number) => number;
  mapPositionAU: (posAU: Vec3) => Vec3;
  moonOrbitSceneRadius: number;
}

const TRUE_SCALE_AU_UNITS = 120; // 1 AU = 120 scene units (Earth radius ≈ 0.0051 units)

export function getScaleProfile(mode: ScaleMode): ScaleProfile {
  if (mode === 'true-scale') {
    const unitPerKm = TRUE_SCALE_AU_UNITS / AU_KM;
    return {
      mode,
      label: 'True Scale',
      disclosure:
        'True relative proportions (1 AU = 120 units). Planets are tiny at Solar System zoom; focus on Earth or Moon to inspect them.',
      sunRadius: Math.max(0.08, BODIES.sun.radiusKm * unitPerKm),
      getBodyRadius: (id: BodyId) => {
        if (id === 'sun') return Math.max(0.08, BODIES.sun.radiusKm * unitPerKm);
        return Math.max(0.001, BODIES[id].radiusKm * unitPerKm);
      },
      mapDistanceAU: (au: number) => au * TRUE_SCALE_AU_UNITS,
      mapPositionAU: (p: Vec3) => ({
        x: p.x * TRUE_SCALE_AU_UNITS,
        y: p.y * TRUE_SCALE_AU_UNITS,
        z: p.z * TRUE_SCALE_AU_UNITS,
      }),
      moonOrbitSceneRadius: 384_400 * unitPerKm,
    };
  }

  if (mode === 'educational') {
    const mapDist = (au: number) => {
      if (au <= 0.0001) return 0;
      return 12 + Math.pow(au, 0.58) * 32;
    };
    const radiusTable: Record<BodyId, number> = {
      sun: 7.2,
      mercury: 0.9,
      venus: 1.5,
      earth: 3.0,
      moon: 0.82,
      mars: 1.25,
      jupiter: 3.8,
      saturn: 3.2,
      uranus: 2.1,
      neptune: 2.0,
      pluto: 0.65,
    };
    return {
      mode,
      label: 'Educational Scale',
      disclosure:
        'Sizes enlarged and distances compressed (r^0.58) for classroom visibility. Readouts show exact physical values.',
      sunRadius: radiusTable.sun,
      getBodyRadius: (id: BodyId) => radiusTable[id],
      mapDistanceAU: mapDist,
      mapPositionAU: (p: Vec3) => {
        const d = Math.hypot(p.x, p.y, p.z);
        if (d < 1e-6) return { x: 0, y: 0, z: 0 };
        const s = mapDist(d) / d;
        return { x: p.x * s, y: p.y * s, z: p.z * s };
      },
      moonOrbitSceneRadius: 9.2,
    };
  }

  // Default: Exploration Mode (balanced observatory proportions with crisp Earth & orbit clarity)
  const mapDist = (au: number) => {
    if (au <= 0.0001) return 0;
    return 10 + Math.pow(au, 0.68) * 36;
  };
  const radiusTable: Record<BodyId, number> = {
    sun: 5.5,
    mercury: 0.55,
    venus: 0.95,
    earth: 1.65,
    moon: 0.45,
    mars: 0.78,
    jupiter: 3.1,
    saturn: 2.6,
    uranus: 1.55,
    neptune: 1.48,
    pluto: 0.42,
  };
  return {
    mode: 'exploration',
    label: 'Exploration Scale',
    disclosure:
      'Compressed distances (r^0.68) & enlarged radii so inner orbits, axial tilt, and planets remain readable. All telemetry uses real units.',
    sunRadius: radiusTable.sun,
    getBodyRadius: (id: BodyId) => radiusTable[id],
    mapDistanceAU: mapDist,
    mapPositionAU: (p: Vec3) => {
      const d = Math.hypot(p.x, p.y, p.z);
      if (d < 1e-6) return { x: 0, y: 0, z: 0 };
      const s = mapDist(d) / d;
      return { x: p.x * s, y: p.y * s, z: p.z * s };
    },
    moonOrbitSceneRadius: 6.4,
  };
}
