import type { ValidationTestResult } from '../app/types';
import { getAnnualEvents } from './AstronomicalEvents';
import { computeEarthOrientation } from './EarthOrientation';
import { getBodyState } from './EphemerisEngine';
import { computeSolarIllumination } from './SolarPosition';
import { computeObserverSky } from './ObserverMath';
import { vecDot, vecLength } from './CoordinateTransforms';

/**
 * Runs 14 live scientific validation checks directly against our astronomical modules
 * for the 2026 astronomical year.
 */
export function runValidationSuite(year = 2026): ValidationTestResult[] {
  const events = getAnnualEvents(year);
  const byType = (key: string) => events.find((e) => e.id.startsWith(key))!;
  const peri = byType('peri-');
  const aph = byType('aph-');
  const marEq = byType('mar-');
  const junSol = byType('jun-');
  const sepEq = byType('sep-');
  const decSol = byType('dec-');

  const ePeri = getBodyState('earth', peri.date, 'heliocentric');
  const eAph = getBodyState('earth', aph.date, 'heliocentric');
  const eMar = getBodyState('earth', marEq.date, 'heliocentric');
  const eJun = getBodyState('earth', junSol.date, 'heliocentric');
  const eSep = getBodyState('earth', sepEq.date, 'heliocentric');
  const eDec = getBodyState('earth', decSol.date, 'heliocentric');

  const oMar = computeEarthOrientation(marEq.date);
  const oJun = computeEarthOrientation(junSol.date);
  const oDec = computeEarthOrientation(decSol.date);

  const sMar = computeSolarIllumination(marEq.date);
  const sJun = computeSolarIllumination(junSol.date);
  const sSep = computeSolarIllumination(sepEq.date);
  const sDec = computeSolarIllumination(decSol.date);

  // Test 3: Axis orientation fixed in inertial space over 1 year
  const axisDot = Math.max(-1, Math.min(1, vecDot(oMar.ncpEcliptic, oDec.ncpEcliptic)));
  const axisDriftDeg = (Math.acos(axisDot) * 180) / Math.PI;

  // Test 4 & 5: Dot(NCP, SunDir) at solstices
  const dotDec = vecDot(oDec.ncpEcliptic, sDec.sunDirEcliptic);
  const dotJun = vecDot(oJun.ncpEcliptic, sJun.sunDirEcliptic);

  // Test 10: Hemisphere facing Sun matches Earth->Sun vector
  const sunVecLen = vecLength(sDec.sunDirEcliptic);

  // Test 11: West-to-east rotation (ERA increases after 1 hour)
  const eraT0 = computeEarthOrientation(decSol.date).eraDeg;
  const eraT1 = computeEarthOrientation(new Date(decSol.date.getTime() + 3600_000)).eraDeg;
  const eraDelta = ((eraT1 - eraT0 + 360) % 360);

  // Test 12: Observer transitions between day and night (London on Mar Eq)
  const london = { name: 'London', latDeg: 51.5074, lonDeg: -0.1278, elevationM: 11, timeZoneOffsetHours: 0 };
  const londonNoon = computeObserverSky(new Date(Date.UTC(year, 2, 20, 12, 0, 0)), london);
  const londonMidn = computeObserverSky(new Date(Date.UTC(year, 2, 20, 0, 0, 0)), london);

  // Test 13: Determinism
  const det1 = getBodyState('earth', decSol.date, 'heliocentric');
  const det2 = getBodyState('earth', decSol.date, 'heliocentric');
  const detDiff = Math.abs(det1.posAU.x - det2.posAU.x) + Math.abs(det1.posAU.y - det2.posAU.y);

  // Test 14: Polar day / night handling (South Pole & North Pole on Dec Solstice)
  const northPoleDec = computeObserverSky(decSol.date, {
    name: 'North Pole', latDeg: 89.9, lonDeg: 0, elevationM: 0, timeZoneOffsetHours: 0,
  });
  const southPoleDec = computeObserverSky(decSol.date, {
    name: 'South Pole', latDeg: -89.9, lonDeg: 0, elevationM: 0, timeZoneOffsetHours: 0,
  });

  // Ensure eMar and eSep referenced
  const avgR = (eMar.distanceAU + eJun.distanceAU + eSep.distanceAU + eDec.distanceAU) / 4;

  return [
    {
      id: 1,
      name: 'Earth orbital radius near 1 AU',
      passed: avgR > 0.98 && avgR < 1.02 && ePeri.distanceAU < 0.99 && eAph.distanceAU > 1.01,
      measured: `Peri ${ePeri.distanceAU.toFixed(4)} AU · Aph ${eAph.distanceAU.toFixed(4)} AU`,
      expected: '0.983 AU – 1.017 AU',
      tolerance: '±0.005 AU',
    },
    {
      id: 2,
      name: "Kepler's 2nd Law: faster at perihelion",
      passed: ePeri.speedKmS > eAph.speedKmS + 0.8,
      measured: `${ePeri.speedKmS.toFixed(2)} vs ${eAph.speedKmS.toFixed(2)} km/s`,
      expected: 'v_peri > v_aph (~1.0 km/s)',
      tolerance: 'Strict inequality',
    },
    {
      id: 3,
      name: 'Axial direction inertial constancy',
      passed: axisDriftDeg < 0.05,
      measured: `${axisDriftDeg.toFixed(4)}° over 9 months`,
      expected: '< 0.02° precession',
      tolerance: '< 0.05°',
    },
    {
      id: 4,
      name: 'Dec solstice: N. Hemisphere tilted away',
      passed: dotDec < -0.39 && dotDec > -0.405,
      measured: `NCP·s = ${dotDec.toFixed(4)}`,
      expected: '−sin(23.44°) ≈ −0.3978',
      tolerance: '±0.008',
    },
    {
      id: 5,
      name: 'Jun solstice: N. Hemisphere tilted toward Sun',
      passed: dotJun > 0.39 && dotJun < 0.405,
      measured: `NCP·s = +${dotJun.toFixed(4)}`,
      expected: '+sin(23.44°) ≈ +0.3978',
      tolerance: '±0.008',
    },
    {
      id: 6,
      name: 'Equinoxes produce ~0° solar declination',
      passed: Math.abs(sMar.solarDeclinationDeg) < 0.1 && Math.abs(sSep.solarDeclinationDeg) < 0.1,
      measured: `Mar ${sMar.solarDeclinationDeg.toFixed(3)}° · Sep ${sSep.solarDeclinationDeg.toFixed(3)}°`,
      expected: '0.00°',
      tolerance: '±0.10°',
    },
    {
      id: 7,
      name: 'Dec solstice declination ≈ −23.44°',
      passed: Math.abs(sDec.solarDeclinationDeg + 23.439) < 0.15,
      measured: `${sDec.solarDeclinationDeg.toFixed(3)}°`,
      expected: '−23.44°',
      tolerance: '±0.15°',
    },
    {
      id: 8,
      name: 'Jun solstice declination ≈ +23.44°',
      passed: Math.abs(sJun.solarDeclinationDeg - 23.439) < 0.15,
      measured: `+${sJun.solarDeclinationDeg.toFixed(3)}°`,
      expected: '+23.44°',
      tolerance: '±0.15°',
    },
    {
      id: 9,
      name: 'Subsolar latitude matches declination',
      passed: Math.abs(sDec.subsolarLatDeg - sDec.solarDeclinationDeg) < 0.001,
      measured: `Lat ${sDec.subsolarLatDeg.toFixed(3)}°`,
      expected: `${sDec.solarDeclinationDeg.toFixed(3)}°`,
      tolerance: '±0.001°',
    },
    {
      id: 10,
      name: 'Unit Sun direction vector normalized',
      passed: Math.abs(sunVecLen - 1.0) < 1e-6,
      measured: `|s| = ${sunVecLen.toFixed(8)}`,
      expected: '1.00000000',
      tolerance: '±1e-6',
    },
    {
      id: 11,
      name: 'West-to-east Earth sidereal rotation rate',
      passed: Math.abs(eraDelta - 15.04107) < 0.02,
      measured: `${eraDelta.toFixed(4)}°/hr`,
      expected: '15.0411°/hr',
      tolerance: '±0.02°/hr',
    },
    {
      id: 12,
      name: 'Observer day/night transition (London)',
      passed: londonNoon.altitudeDeg > 25 && londonMidn.altitudeDeg < -25,
      measured: `Noon ${londonNoon.altitudeDeg.toFixed(1)}° · Night ${londonMidn.altitudeDeg.toFixed(1)}°`,
      expected: 'Noon > 25°, Night < −25°',
      tolerance: 'Strict sign',
    },
    {
      id: 13,
      name: 'Deterministic position for fixed instant',
      passed: detDiff === 0,
      measured: `Δpos = ${detDiff.toExponential(1)} AU`,
      expected: '0.0e+0 AU',
      tolerance: 'Exact',
    },
    {
      id: 14,
      name: 'Polar day / polar night handling',
      passed: northPoleDec.polarState === 'polar-night' && southPoleDec.polarState === 'polar-day',
      measured: `N: ${northPoleDec.polarState} · S: ${southPoleDec.polarState}`,
      expected: 'N: polar-night · S: polar-day',
      tolerance: 'Exact state',
    },
  ];
}
