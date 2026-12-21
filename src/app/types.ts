export type BodyId =
  | 'sun'
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'moon'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'pluto';

export type AppSection =
  | 'home'
  | 'sun-sky'
  | 'moon-sky'
  | 'combined-sky'
  | 'solar-system'
  | 'earth'
  | 'daylight'
  | 'seasons'
  | 'moon'
  | 'observer'
  | 'data';

export type ReferenceFrame =
  | 'heliocentric'
  | 'barycentric'
  | 'geocentric'
  | 'topocentric';

export type ScaleMode = 'exploration' | 'true-scale' | 'educational';

export type QualityLevel = 'auto' | 'low' | 'medium' | 'high' | 'ultra';

export type CameraPreset =
  | 'system-overview'
  | 'inner-system'
  | 'earth-orbit'
  | 'earth-moon'
  | 'earth-focus'
  | 'earth-day-side'
  | 'earth-night-side'
  | 'earth-north-pole'
  | 'earth-south-pole'
  | 'earth-tilt-side'
  | 'ecliptic-edge'
  | 'top-down'
  | 'observer-sky';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface OrbitalElements {
  semiMajorAxisAU: number;
  eccentricity: number;
  inclinationDeg: number;
  longitudeAscendingNodeDeg: number;
  argumentOfPeriapsisDeg: number;
  meanAnomalyJ2000Deg: number;
  orbitalPeriodDays: number;
}

export interface BodyPhysicalData {
  id: BodyId;
  name: string;
  category: 'star' | 'terrestrial' | 'gas-giant' | 'ice-giant' | 'dwarf' | 'moon';
  radiusKm: number;
  massKg: number;
  rotationPeriodHours: number; // negative = retrograde
  siderealRotationPeriodHours: number;
  axialTiltDeg: number;
  color: string;
  hasRings?: boolean;
  ringInnerFactor?: number;
  ringOuterFactor?: number;
  orbit: OrbitalElements;
  summary: string;
  epoch: string;
}

export interface BodyStateVector {
  id: BodyId;
  posAU: Vec3; // J2000 Mean Ecliptic, AU
  velAUd: Vec3; // J2000 Mean Ecliptic, AU/day
  distanceAU: number;
  distanceKm: number;
  speedKmS: number;
  trueAnomalyDeg: number;
  meanAnomalyDeg: number;
  eccentricAnomalyDeg: number;
  eclipticLonDeg: number;
  eclipticLatDeg: number;
  source: 'astronomy-engine' | 'kepler-j2000';
}

export interface EarthOrientationData {
  julianDateUT1: number;
  julianDateTT: number;
  julianDateUTC: number;
  deltaTSeconds: number;
  eraRad: number;
  eraDeg: number;
  gmstHours: number;
  gmstDeg: number;
  meanObliquityDeg: number;
  trueObliquityDeg: number;
  nutationLonArcsec: number;
  nutationOblArcsec: number;
  precessionLonDeg: number;
  ncpEcliptic: Vec3; // Unit vector of North Celestial Pole in J2000 Ecliptic
  timeScaleNote: string;
}

export interface SolarIlluminationData {
  sunEarthDistanceAU: number;
  sunEarthDistanceKm: number;
  lightTravelTimeMinutes: number;
  angularDiameterArcmin: number;
  solarDeclinationDeg: number;
  solarRightAscensionHours: number;
  equationOfTimeMinutes: number;
  subsolarLatDeg: number;
  subsolarLonDeg: number;
  irradianceWM2: number; // Top-of-atmosphere solar flux using 1/r^2
  solarConstantWM2: number;
  sunDirEcliptic: Vec3; // Unit vector from Earth to Sun in J2000 Ecliptic
  sunDirEquatorial: Vec3; // Unit vector from Earth to Sun in true equatorial frame
  illuminatedFraction: number;
  activeSeasonNorthern: string;
}

export interface ObserverLocation {
  name: string;
  latDeg: number;
  lonDeg: number;
  elevationM: number;
  timeZoneOffsetHours: number; // UTC offset fallback
  ianaTimeZone?: string; // Exact IANA time zone (auto-DST via Intl)
  admin1?: string;
  country?: string;
}

export type TwilightStage =
  | 'Daylight'
  | 'Civil Twilight'
  | 'Nautical Twilight'
  | 'Astronomical Twilight'
  | 'Night';

export interface ObserverSkyData {
  altitudeDeg: number;
  azimuthDeg: number;
  solarNoonAltitudeDeg: number;
  localSolarTimeHours: number;
  sunriseUTC: Date | null;
  sunsetUTC: Date | null;
  solarNoonUTC: Date | null;
  civilDawnUTC: Date | null;
  civilDuskUTC: Date | null;
  nauticalDawnUTC: Date | null;
  nauticalDuskUTC: Date | null;
  astroDawnUTC: Date | null;
  astroDuskUTC: Date | null;
  daylightHours: number;
  nightHours: number;
  sunriseAzimuthDeg: number | null;
  sunsetAzimuthDeg: number | null;
  polarState: 'normal' | 'polar-day' | 'polar-night';
  twilightStage: TwilightStage;
  diurnalPath: Array<{
    solarHour: number;
    altitudeDeg: number;
    azimuthDeg: number;
  }>;
}

export interface DaylightNightSummary {
  localDateStr: string;
  localDateDisplay: string;
  timeZone: string;
  timeZoneShort: string;
  utcOffsetLabel: string;
  dayStartUTC: Date;
  dayEndUTC: Date;
  totalDayMs: number;
  daylightMs: number;
  nightMs: number;
  daylightSeconds: number;
  nightSeconds: number;
  totalDaySeconds: number;
  daylightPercent: number;
  nightPercent: number;
  isDstTransitionDay: boolean;
  dstDayKind: 'normal' | 'short-23h' | 'long-25h' | 'dst-shifted';
  polarState: 'normal' | 'polar-day' | 'polar-night';
  twilightNote: string | null;
  sunriseUTC: Date | null;
  sunsetUTC: Date | null;
  solarNoonUTC: Date | null;
  solarDeclinationDeg: number;
  maxElevationDeg: number;
  isHypotheticalTilt: boolean;
}

export type DaylightCameraMode = 'side-on' | 'sun-facing' | 'orbital-free';
export type DaylightTemporalMode = 'daily' | 'annual-seasonal';

export interface DaylightVizSettings {
  temporalMode: DaylightTemporalMode;
  cameraMode: DaylightCameraMode;
  comparisonMode: boolean;
  incidenceMap: boolean;
  twilightBands: boolean;
  polarShading: boolean;
  subsolarLatLine: boolean;
  parallelRays: boolean;
  highlightedLatDeg: number | null;
  playFullYear: boolean;
}

export type HemisphereTrend = 'increasing' | 'decreasing' | 'turning-point';

export interface HemisphericDaylightStats {
  northAvgHours: number;
  southAvgHours: number;
  northTrend: HemisphereTrend;
  southTrend: HemisphereTrend;
  northRateMinPerDay: number;
  southRateMinPerDay: number;
  /** Instantaneous percentage of hemisphere surface currently sunlit (geometric 0° terminator) */
  northSunlitPctGeom: number;
  southSunlitPctGeom: number;
  /** Instantaneous percentage of hemisphere surface above -0.833° horizon */
  northSunlitPctRefracted: number;
  southSunlitPctRefracted: number;
  solarDeclinationDeg: number;
  effectiveObliquityDeg: number;
  polarCircleLatDeg: number;
  northPolarStatus: 'polar-day' | 'polar-night' | 'normal';
  southPolarStatus: 'polar-day' | 'polar-night' | 'normal';
}

export interface LatitudeDaylightPoint {
  latDeg: number;
  daylightHours: number;
  nightHours: number;
  polarState: 'normal' | 'polar-day' | 'polar-night';
}

export interface AnnualDaylightPoint {
  dayOfYear: number;
  dateMs: number;
  daylightHours: number;
  nightHours: number;
  solarDeclinationDeg: number;
}

export interface LunarData {
  geocentricPosKm: Vec3; // J2000 Ecliptic
  distanceKm: number;
  phaseAngleDeg: number;
  illuminationFraction: number;
  phaseName: string;
  ageDays: number;
  elongationDeg: number;
  inclinationDeg: number;
}

export interface LunarObserverData {
  altitudeDeg: number;
  azimuthDeg: number;
  altitudeNoRefractionDeg: number;
  distanceKm: number;
  angularDiameterArcmin: number;
  phaseAngleDeg: number; // 0 = New Moon, 180 = Full Moon
  moonPhaseDeg: number; // 0..360 ecliptic elongation
  illuminationFraction: number; // 0..1
  phaseName: string;
  ageDays: number;
  moonriseUTC: Date | null;
  moonsetUTC: Date | null;
  transitUTC: Date | null;
  nextMoonriseUTC: Date | null;
  nextMoonsetUTC: Date | null;
  sunDirInSky: Vec3; // Unit vector in observer ENU Three.js coords toward Sun (for accurate phase lighting)
  moonDirInSky: Vec3; // Unit vector in observer ENU Three.js coords toward Moon
  isAboveHorizon: boolean;
  lunarState: 'normal' | 'always-above' | 'always-below';
  diurnalPath: Array<{
    offsetHour: number;
    altitudeDeg: number;
    azimuthDeg: number;
  }>;
}

export type AstronomicalSeasonEventKind =
  | 'march-equinox'
  | 'june-solstice'
  | 'september-equinox'
  | 'december-solstice';

export interface SeasonalEventCountdownInfo {
  id: string;
  kind: AstronomicalSeasonEventKind;
  eventType: 'equinox' | 'solstice';
  name: string; // Global astronomical name (e.g., "March Equinox")
  seasonalName: string; // Hemisphere-aware seasonal name (e.g., "Spring Equinox" or "Autumn Equinox")
  hemisphereLabel: 'Northern Hemisphere' | 'Southern Hemisphere';
  eclipticLonDeg: 0 | 90 | 180 | 270;
  eventDateUTC: Date;
  previousEventName: string;
  previousEventDateUTC: Date;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalRemainingMs: number;
}

export interface SolsticeCountdownInfo {
  id: string;
  label: string; // e.g., "December Solstice"
  seasonLabel: string; // e.g., "Winter Solstice" or "Summer Solstice"
  eventDateUTC: Date;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalRemainingMs: number;
  isDecember: boolean;
}

export interface AnnualEvent {
  id: string;
  label: string;
  shortLabel: string;
  date: Date;
  type: 'equinox' | 'solstice' | 'perihelion' | 'aphelion';
  distanceAU: number;
  declinationDeg: number;
}

export interface LayerToggles {
  orbits: boolean;
  labels: boolean;
  latLonGrid: boolean;
  equator: boolean;
  tropics: boolean;
  polarCircles: boolean;
  meridians: boolean;
  eclipticPlane: boolean;
  equatorialPlane: boolean;
  axialTiltGizmo: boolean;
  rotationArrow: boolean;
  orbitalDirection: boolean;
  vectors: boolean;
  sunRay: boolean;
  clouds: boolean;
  cloudOpacity: number;
  cityLights: boolean;
  atmosphere: boolean;
  subsolarMarker: boolean;
  subsolarCoordinates: boolean;
  dayNightShading: boolean;
  terminatorHighlight: boolean;
}

export interface ExperimentOverrides {
  active: boolean;
  label: string | null;
  axialTiltDeg: number | null; // null = true astronomical obliquity
  rotationRateMultiplier: number; // 1 = real, 2 = 2x, 0 = stopped
  forceCircularOrbit: boolean; // true => e = 0 for Earth educational model
  exaggeratePrecession: boolean;
}

export interface ValidationTestResult {
  id: number;
  name: string;
  passed: boolean;
  measured: string;
  expected: string;
  tolerance: string;
}
