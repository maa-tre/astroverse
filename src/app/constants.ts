import type { BodyId, BodyPhysicalData, LayerToggles, ObserverLocation } from './types';

export const AU_KM = 149_597_870.7; // IAU 2012 exact definition
export const SPEED_OF_LIGHT_KM_S = 299_792.458;
export const SOLAR_CONSTANT_WM2 = 1361.0; // Total Solar Irradiance at 1 AU (IAU 2015 nominal)
export const SOLAR_MASS_KG = 1.98847e30;
export const SOLAR_RADIUS_KM = 695_700;
export const SOLAR_LUMINOSITY_W = 3.828e26;
export const J2000_JD = 2451545.0; // 2000-01-01 12:00:00 TT
export const SIDEREAL_DAY_HOURS = 23 + 56 / 60 + 4.0905 / 3600;
export const MEAN_SOLAR_DAY_HOURS = 24.0;
export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;
export const DAY_MS = 86_400_000;

/**
 * Physical & J2000 mean Keplerian reference parameters.
 * Sources: NASA JPL Solar System Dynamics Fact Sheets & IAU 2015 Nominal Constants.
 * Note: Interactive positions for Sun, Moon, and major planets come primarily from
 * Astronomy Engine (VSOP87/ELP2000); these Keplerian elements power orbital curve
 * rendering, Pluto, and hypothetical educational experiments (e.g. e = 0 circular orbit).
 */
export const BODIES: Record<BodyId, BodyPhysicalData> = {
  sun: {
    id: 'sun',
    name: 'Sun',
    category: 'star',
    radiusKm: 695_700,
    massKg: 1.98847e30,
    rotationPeriodHours: 609.12, // sidereal equatorial ~25.38 d
    siderealRotationPeriodHours: 609.12,
    axialTiltDeg: 7.25,
    color: '#FDB813',
    orbit: {
      semiMajorAxisAU: 0,
      eccentricity: 0,
      inclinationDeg: 0,
      longitudeAscendingNodeDeg: 0,
      argumentOfPeriapsisDeg: 0,
      meanAnomalyJ2000Deg: 0,
      orbitalPeriodDays: 0,
    },
    summary: 'G2V main-sequence star containing 99.86% of Solar System mass and the primary source of radiative illumination.',
    epoch: 'J2000.0',
  },
  mercury: {
    id: 'mercury',
    name: 'Mercury',
    category: 'terrestrial',
    radiusKm: 2439.7,
    massKg: 3.3011e23,
    rotationPeriodHours: 1407.6,
    siderealRotationPeriodHours: 1407.6,
    axialTiltDeg: 0.034,
    color: '#A5A29E',
    orbit: {
      semiMajorAxisAU: 0.387098,
      eccentricity: 0.205630,
      inclinationDeg: 7.005,
      longitudeAscendingNodeDeg: 48.331,
      argumentOfPeriapsisDeg: 29.124,
      meanAnomalyJ2000Deg: 174.796,
      orbitalPeriodDays: 87.969,
    },
    summary: 'Innermost rocky planet with the most eccentric orbit among the eight major planets and a 3:2 spin-orbit resonance.',
    epoch: 'J2000.0',
  },
  venus: {
    id: 'venus',
    name: 'Venus',
    category: 'terrestrial',
    radiusKm: 6051.8,
    massKg: 4.8675e24,
    rotationPeriodHours: -5832.5,
    siderealRotationPeriodHours: -5832.5,
    axialTiltDeg: 177.36,
    color: '#E5C687',
    orbit: {
      semiMajorAxisAU: 0.723332,
      eccentricity: 0.006772,
      inclinationDeg: 3.3947,
      longitudeAscendingNodeDeg: 76.680,
      argumentOfPeriapsisDeg: 54.884,
      meanAnomalyJ2000Deg: 50.115,
      orbitalPeriodDays: 224.701,
    },
    summary: 'Retrograde-rotating terrestrial world shrouded in sulfuric acid clouds with the most circular orbit of all planets.',
    epoch: 'J2000.0',
  },
  earth: {
    id: 'earth',
    name: 'Earth',
    category: 'terrestrial',
    radiusKm: 6371.0,
    massKg: 5.97217e24,
    rotationPeriodHours: 24.0,
    siderealRotationPeriodHours: SIDEREAL_DAY_HOURS,
    axialTiltDeg: 23.43929,
    color: '#3B82F6',
    orbit: {
      semiMajorAxisAU: 1.000001018,
      eccentricity: 0.0167086,
      inclinationDeg: 0.00005,
      longitudeAscendingNodeDeg: -11.26064,
      argumentOfPeriapsisDeg: 114.20783,
      meanAnomalyJ2000Deg: 358.617,
      orbitalPeriodDays: 365.256363,
    },
    summary: 'Primary observatory focus. Its 23.44° obliquity relative to the ecliptic normal drives the annual progression of seasons.',
    epoch: 'J2000.0',
  },
  moon: {
    id: 'moon',
    name: 'Moon',
    category: 'moon',
    radiusKm: 1737.4,
    massKg: 7.342e22,
    rotationPeriodHours: 655.728,
    siderealRotationPeriodHours: 655.728,
    axialTiltDeg: 6.687, // relative to lunar orbital plane
    color: '#CBD5E1',
    orbit: {
      semiMajorAxisAU: 0.00256956, // 384,400 km geocentric
      eccentricity: 0.0549,
      inclinationDeg: 5.145,
      longitudeAscendingNodeDeg: 125.08,
      argumentOfPeriapsisDeg: 318.15,
      meanAnomalyJ2000Deg: 135.27,
      orbitalPeriodDays: 27.321661,
    },
    summary: 'Earth’s natural satellite in synchronous rotation, orbiting at an inclination of 5.145° to the ecliptic plane.',
    epoch: 'J2000.0',
  },
  mars: {
    id: 'mars',
    name: 'Mars',
    category: 'terrestrial',
    radiusKm: 3389.5,
    massKg: 6.4171e23,
    rotationPeriodHours: 24.6229,
    siderealRotationPeriodHours: 24.6229,
    axialTiltDeg: 25.19,
    color: '#C86D4A',
    orbit: {
      semiMajorAxisAU: 1.523679,
      eccentricity: 0.0934,
      inclinationDeg: 1.850,
      longitudeAscendingNodeDeg: 49.558,
      argumentOfPeriapsisDeg: 286.502,
      meanAnomalyJ2000Deg: 19.412,
      orbitalPeriodDays: 686.98,
    },
    summary: 'Terrestrial planet with a 25.19° axial tilt producing seasonal cycles and retreating CO₂ polar ice caps.',
    epoch: 'J2000.0',
  },
  jupiter: {
    id: 'jupiter',
    name: 'Jupiter',
    category: 'gas-giant',
    radiusKm: 69_911,
    massKg: 1.8982e27,
    rotationPeriodHours: 9.925,
    siderealRotationPeriodHours: 9.925,
    axialTiltDeg: 3.13,
    color: '#D4B08C',
    orbit: {
      semiMajorAxisAU: 5.2044,
      eccentricity: 0.0489,
      inclinationDeg: 1.303,
      longitudeAscendingNodeDeg: 100.464,
      argumentOfPeriapsisDeg: 273.867,
      meanAnomalyJ2000Deg: 20.020,
      orbitalPeriodDays: 4332.59,
    },
    summary: 'Largest planet in the Solar System; dominates the gravitational wobble of the Sun around the Solar System barycenter.',
    epoch: 'J2000.0',
  },
  saturn: {
    id: 'saturn',
    name: 'Saturn',
    category: 'gas-giant',
    radiusKm: 58_232,
    massKg: 5.6834e26,
    rotationPeriodHours: 10.656,
    siderealRotationPeriodHours: 10.656,
    axialTiltDeg: 26.73,
    color: '#E3CFA0',
    hasRings: true,
    ringInnerFactor: 1.24,
    ringOuterFactor: 2.35,
    orbit: {
      semiMajorAxisAU: 9.5826,
      eccentricity: 0.0565,
      inclinationDeg: 2.485,
      longitudeAscendingNodeDeg: 113.665,
      argumentOfPeriapsisDeg: 339.392,
      meanAnomalyJ2000Deg: 317.020,
      orbitalPeriodDays: 10759.22,
    },
    summary: 'Gas giant with an extensive icy ring system tilted 26.73° to its orbital plane, displaying changing ring perspectives over 29.5 years.',
    epoch: 'J2000.0',
  },
  uranus: {
    id: 'uranus',
    name: 'Uranus',
    category: 'ice-giant',
    radiusKm: 25_362,
    massKg: 8.6810e25,
    rotationPeriodHours: -17.24,
    siderealRotationPeriodHours: -17.24,
    axialTiltDeg: 97.77,
    color: '#93D5E0',
    hasRings: true,
    ringInnerFactor: 1.5,
    ringOuterFactor: 2.0,
    orbit: {
      semiMajorAxisAU: 19.2184,
      eccentricity: 0.0472,
      inclinationDeg: 0.773,
      longitudeAscendingNodeDeg: 74.006,
      argumentOfPeriapsisDeg: 96.9988,
      meanAnomalyJ2000Deg: 142.2386,
      orbitalPeriodDays: 30688.5,
    },
    summary: 'Ice giant rotating nearly sideways with an extreme 97.77° axial obliquity, producing 42-year polar summers and winters.',
    epoch: 'J2000.0',
  },
  neptune: {
    id: 'neptune',
    name: 'Neptune',
    category: 'ice-giant',
    radiusKm: 24_622,
    massKg: 1.02413e26,
    rotationPeriodHours: 16.11,
    siderealRotationPeriodHours: 16.11,
    axialTiltDeg: 28.32,
    color: '#4F7DF3',
    orbit: {
      semiMajorAxisAU: 30.11,
      eccentricity: 0.0086,
      inclinationDeg: 1.770,
      longitudeAscendingNodeDeg: 131.784,
      argumentOfPeriapsisDeg: 276.336,
      meanAnomalyJ2000Deg: 256.228,
      orbitalPeriodDays: 60182.0,
    },
    summary: 'Outermost major planet with the longest planetary orbital period (~164.8 years) and supersonic methane-cloud winds.',
    epoch: 'J2000.0',
  },
  pluto: {
    id: 'pluto',
    name: 'Pluto',
    category: 'dwarf',
    radiusKm: 1188.3,
    massKg: 1.303e22,
    rotationPeriodHours: -153.2928,
    siderealRotationPeriodHours: -153.2928,
    axialTiltDeg: 122.53,
    color: '#C7B299',
    orbit: {
      semiMajorAxisAU: 39.482,
      eccentricity: 0.2488,
      inclinationDeg: 17.16,
      longitudeAscendingNodeDeg: 110.299,
      argumentOfPeriapsisDeg: 113.834,
      meanAnomalyJ2000Deg: 14.53,
      orbitalPeriodDays: 90560.0,
    },
    summary: 'Kuiper Belt dwarf planet on a strongly inclined (17.16°) and eccentric (0.249) Keplerian orbit.',
    epoch: 'J2000.0',
  },
};

export const BODY_ORDER: BodyId[] = [
  'sun',
  'mercury',
  'venus',
  'earth',
  'moon',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
];

export const DEFAULT_LAYERS: LayerToggles = {
  orbits: true,
  labels: true,
  latLonGrid: false,
  equator: true,
  tropics: true,
  polarCircles: true,
  meridians: false,
  eclipticPlane: false,
  equatorialPlane: false,
  axialTiltGizmo: true,
  rotationArrow: true,
  orbitalDirection: true,
  vectors: false,
  sunRay: false,
  clouds: true,
  cloudOpacity: 0.78,
  cityLights: true,
  atmosphere: true,
  subsolarMarker: true,
  subsolarCoordinates: true,
  dayNightShading: true,
  terminatorHighlight: false,
};

export const PRESET_LOCATIONS: ObserverLocation[] = [
  { name: 'London', country: 'UK', latDeg: 51.5074, lonDeg: -0.1278, elevationM: 11, timeZoneOffsetHours: 0, ianaTimeZone: 'Europe/London' },
  { name: 'New York', country: 'USA', latDeg: 40.7128, lonDeg: -74.006, elevationM: 10, timeZoneOffsetHours: -5, ianaTimeZone: 'America/New_York' },
  { name: 'San Francisco', country: 'USA', latDeg: 37.7749, lonDeg: -122.4194, elevationM: 16, timeZoneOffsetHours: -8, ianaTimeZone: 'America/Los_Angeles' },
  { name: 'Tokyo', country: 'Japan', latDeg: 35.6762, lonDeg: 139.6503, elevationM: 40, timeZoneOffsetHours: 9, ianaTimeZone: 'Asia/Tokyo' },
  { name: 'Sydney', country: 'Australia', latDeg: -33.8688, lonDeg: 151.2093, elevationM: 20, timeZoneOffsetHours: 11, ianaTimeZone: 'Australia/Sydney' },
  { name: 'Singapore', country: 'Singapore', latDeg: 1.3521, lonDeg: 103.8198, elevationM: 15, timeZoneOffsetHours: 8, ianaTimeZone: 'Asia/Singapore' },
  { name: 'Mumbai', country: 'India', latDeg: 19.076, lonDeg: 72.8777, elevationM: 14, timeZoneOffsetHours: 5.5, ianaTimeZone: 'Asia/Kolkata' },
  { name: 'Cairo', country: 'Egypt', latDeg: 30.0444, lonDeg: 31.2357, elevationM: 23, timeZoneOffsetHours: 2, ianaTimeZone: 'Africa/Cairo' },
  { name: 'Rio de Janeiro', country: 'Brazil', latDeg: -22.9068, lonDeg: -43.1729, elevationM: 11, timeZoneOffsetHours: -3, ianaTimeZone: 'America/Sao_Paulo' },
  { name: 'Reykjavik', country: 'Iceland', latDeg: 64.1466, lonDeg: -21.9426, elevationM: 14, timeZoneOffsetHours: 0, ianaTimeZone: 'Atlantic/Reykjavik' },
  { name: 'Tromsø (Arctic Circle+)', country: 'Norway', latDeg: 69.6492, lonDeg: 18.9553, elevationM: 6, timeZoneOffsetHours: 1, ianaTimeZone: 'Europe/Oslo' },
  { name: 'McMurdo Station', country: 'Antarctica', latDeg: -77.846, lonDeg: 166.668, elevationM: 10, timeZoneOffsetHours: 13, ianaTimeZone: 'Antarctica/McMurdo' },
  { name: 'North Pole', country: 'Arctic', latDeg: 89.9, lonDeg: 0, elevationM: 0, timeZoneOffsetHours: 0, ianaTimeZone: 'UTC' },
  { name: 'South Pole', country: 'Antarctica', latDeg: -89.9, lonDeg: 0, elevationM: 2835, timeZoneOffsetHours: 0, ianaTimeZone: 'UTC' },
  { name: 'Tropic of Capricorn (Atacama)', country: 'Chile', latDeg: -23.44, lonDeg: -69.0, elevationM: 2400, timeZoneOffsetHours: -3, ianaTimeZone: 'America/Santiago' },
  { name: 'Tropic of Cancer (Aswan)', country: 'Egypt', latDeg: 23.44, lonDeg: 32.89, elevationM: 100, timeZoneOffsetHours: 2, ianaTimeZone: 'Africa/Cairo' },
  { name: 'Equator (Quito)', country: 'Ecuador', latDeg: 0.0, lonDeg: -78.4678, elevationM: 2850, timeZoneOffsetHours: -5, ianaTimeZone: 'America/Guayaquil' },
];

export interface SpeedOption {
  label: string;
  secondsPerSec: number;
}

export const SPEED_OPTIONS: SpeedOption[] = [
  { label: 'Real Time', secondsPerSec: 1 },
  { label: '1 min / s', secondsPerSec: 60 },
  { label: '1 hr / s', secondsPerSec: 3600 },
  { label: '3 hr / s', secondsPerSec: 10800 }, // 10,800x default after memorial experience
  { label: '1 day / s', secondsPerSec: 86400 },
  { label: '1 mo / s', secondsPerSec: 86400 * 30.4375 },
  { label: '1 yr / s', secondsPerSec: 86400 * 365.25 },
];

export const SPEED_INDEX_ONE_HOUR = 2;
export const SPEED_INDEX_THREE_HOURS = 3;
export const SPEED_INDEX_ONE_DAY = 4;
export const SPEED_INDEX_ONE_MONTH = 5;

export interface ExperimentPreset {
  id: string;
  title: string;
  shortDesc: string;
  isHypothetical: boolean;
  axialTiltDeg: number | null;
  rotationRateMultiplier: number;
  forceCircularOrbit: boolean;
  focusTarget?: BodyId;
}

export const EXPERIMENTS: ExperimentPreset[] = [
  {
    id: 'real',
    title: '1. Real Earth Geometry',
    shortDesc: 'True 23.44° obliquity, elliptical orbit (e = 0.0167), sidereal rotation.',
    isHypothetical: false,
    axialTiltDeg: null,
    rotationRateMultiplier: 1,
    forceCircularOrbit: false,
    focusTarget: 'earth',
  },
  {
    id: 'no-tilt',
    title: '2. Zero Axial Tilt (0°)',
    shortDesc: 'Hypothetical Earth with axis perpendicular to ecliptic — no seasons from tilt.',
    isHypothetical: true,
    axialTiltDeg: 0,
    rotationRateMultiplier: 1,
    forceCircularOrbit: false,
    focusTarget: 'earth',
  },
  {
    id: 'tilt-45',
    title: '3. Extreme Tilt (45°)',
    shortDesc: 'Hypothetical Earth with doubled obliquity — tropics shift to ±45°.',
    isHypothetical: true,
    axialTiltDeg: 45,
    rotationRateMultiplier: 1,
    forceCircularOrbit: false,
    focusTarget: 'earth',
  },
  {
    id: 'double-spin',
    title: '4. Twice-Fast Rotation (2×)',
    shortDesc: 'Hypothetical ~12h day cycle with unchanged 365.25d orbital period.',
    isHypothetical: true,
    axialTiltDeg: null,
    rotationRateMultiplier: 2,
    forceCircularOrbit: false,
    focusTarget: 'earth',
  },
  {
    id: 'no-spin',
    title: '5. Non-Rotating Earth (0×)',
    shortDesc: 'Hypothetical halted spin — day/night cycles once per orbital year.',
    isHypothetical: true,
    axialTiltDeg: null,
    rotationRateMultiplier: 0,
    forceCircularOrbit: false,
    focusTarget: 'earth',
  },
  {
    id: 'circular-orbit',
    title: '6. Circular Orbit (e = 0)',
    shortDesc: 'Hypothetical perfectly circular path — constant speed and 1.000 AU distance.',
    isHypothetical: true,
    axialTiltDeg: null,
    rotationRateMultiplier: 1,
    forceCircularOrbit: true,
    focusTarget: 'earth',
  },
];
