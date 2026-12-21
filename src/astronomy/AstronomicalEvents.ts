import { Seasons } from 'astronomy-engine';
import type {
  AnnualEvent,
  AstronomicalSeasonEventKind,
  SeasonalEventCountdownInfo,
  SolsticeCountdownInfo,
} from '../app/types';
import { getBodyState } from './EphemerisEngine';
import { computeSolarIllumination } from './SolarPosition';

const eventCache = new Map<number, AnnualEvent[]>();
const seasonYearCache = new Map<number, ReturnType<typeof Seasons>>();

function getSeasonsCached(year: number): ReturnType<typeof Seasons> {
  const safeYear = Math.max(1801, Math.min(2199, Math.round(year)));
  let cached = seasonYearCache.get(safeYear);
  if (!cached) {
    cached = Seasons(safeYear);
    seasonYearCache.set(safeYear, cached);
  }
  return cached;
}

/**
 * Finds exact Earth perihelion or aphelion UTC date for a given calendar year
 * by coarse scanning and golden-section refinement of Astronomy Engine heliocentric radius.
 */
function findApsis(year: number, mode: 'perihelion' | 'aphelion'): Date {
  // Perihelion occurs near Jan 2–5; Aphelion occurs near Jul 3–7
  const centerMonth = mode === 'perihelion' ? 0 : 6;
  const startMs = Date.UTC(year, centerMonth, 1, 0, 0, 0);
  const endMs = Date.UTC(year, centerMonth, 12, 0, 0, 0);

  let a = startMs;
  let b = endMs;
  const phi = (Math.sqrt(5) - 1) / 2;

  const evalR = (ms: number) => getBodyState('earth', new Date(ms), 'heliocentric').distanceAU;
  const better = (r1: number, r2: number) => (mode === 'perihelion' ? r1 < r2 : r1 > r2);

  let c = b - phi * (b - a);
  let d = a + phi * (b - a);
  let rc = evalR(c);
  let rd = evalR(d);

  for (let i = 0; i < 28; i++) {
    if (better(rc, rd)) {
      b = d;
      d = c;
      rd = rc;
      c = b - phi * (b - a);
      rc = evalR(c);
    } else {
      a = c;
      c = d;
      rc = rd;
      d = a + phi * (b - a);
      rd = evalR(d);
    }
  }
  return new Date((a + b) / 2);
}

/**
 * Dynamically calculates equinoxes, solstices, perihelion, and aphelion for any year.
 * Cached by year for instant UI performance.
 */
export function getAnnualEvents(year: number): AnnualEvent[] {
  const safeYear = Math.max(1801, Math.min(2199, Math.round(year)));
  const cached = eventCache.get(safeYear);
  if (cached) return cached;

  const s = getSeasonsCached(safeYear);
  const periDate = findApsis(safeYear, 'perihelion');
  const aphDate = findApsis(safeYear, 'aphelion');

  const raw: Array<{
    id: string;
    label: string;
    shortLabel: string;
    date: Date;
    type: AnnualEvent['type'];
  }> = [
    { id: `peri-${safeYear}`, label: `Perihelion ${safeYear}`, shortLabel: 'Peri', date: periDate, type: 'perihelion' },
    { id: `mar-${safeYear}`, label: `March Equinox ${safeYear}`, shortLabel: 'Mar Eq', date: s.mar_equinox.date, type: 'equinox' },
    { id: `jun-${safeYear}`, label: `June Solstice ${safeYear}`, shortLabel: 'Jun Sol', date: s.jun_solstice.date, type: 'solstice' },
    { id: `aph-${safeYear}`, label: `Aphelion ${safeYear}`, shortLabel: 'Aph', date: aphDate, type: 'aphelion' },
    { id: `sep-${safeYear}`, label: `September Equinox ${safeYear}`, shortLabel: 'Sep Eq', date: s.sep_equinox.date, type: 'equinox' },
    { id: `dec-${safeYear}`, label: `December Solstice ${safeYear}`, shortLabel: 'Dec Sol', date: s.dec_solstice.date, type: 'solstice' },
  ];

  const events: AnnualEvent[] = raw
    .map((e) => {
      const sol = computeSolarIllumination(e.date);
      return {
        ...e,
        distanceAU: sol.sunEarthDistanceAU,
        declinationDeg: sol.solarDeclinationDeg,
      };
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  eventCache.set(safeYear, events);
  return events;
}

/**
 * Default observatory startup instant: exact calculated December 2026 winter solstice.
 */
export function getDecember2026Solstice(): Date {
  return getSeasonsCached(2026).dec_solstice.date;
}

interface SeasonalCandidate {
  id: string;
  kind: AstronomicalSeasonEventKind;
  eventType: 'equinox' | 'solstice';
  name: string;
  eclipticLonDeg: 0 | 90 | 180 | 270;
  date: Date;
}

function getSeasonalName(kind: AstronomicalSeasonEventKind, isNorth: boolean): string {
  switch (kind) {
    case 'march-equinox':
      return isNorth ? 'Spring Equinox' : 'Autumn Equinox';
    case 'june-solstice':
      return isNorth ? 'Summer Solstice' : 'Winter Solstice';
    case 'september-equinox':
      return isNorth ? 'Autumn Equinox' : 'Spring Equinox';
    case 'december-solstice':
      return isNorth ? 'Winter Solstice' : 'Summer Solstice';
  }
}

/**
 * Dynamically determines the next upcoming seasonal astronomical event strictly after `now`
 * across the continuous cycle:
 *   March Equinox (0°) -> June Solstice (90°) -> September Equinox (180°) -> December Solstice (270°)
 *
 * Uses Astronomy Engine's VSOP87 + nutation apparent geocentric ecliptic longitude solver
 * (true equinox of date). Never hardcodes calendar dates and automatically rolls into future years.
 */
export function getNextAstronomicalEvent(
  now: Date,
  observerLatDeg = 0
): SeasonalEventCountdownInfo {
  const nowMs = now.getTime();
  const year = now.getUTCFullYear();
  const candidates: SeasonalCandidate[] = [];

  for (const y of [year - 1, year, year + 1, year + 2]) {
    if (y < 1801 || y > 2199) continue;
    const s = getSeasonsCached(y);
    candidates.push(
      {
        id: `mar-${y}`,
        kind: 'march-equinox',
        eventType: 'equinox',
        name: 'March Equinox',
        eclipticLonDeg: 0,
        date: s.mar_equinox.date,
      },
      {
        id: `jun-${y}`,
        kind: 'june-solstice',
        eventType: 'solstice',
        name: 'June Solstice',
        eclipticLonDeg: 90,
        date: s.jun_solstice.date,
      },
      {
        id: `sep-${y}`,
        kind: 'september-equinox',
        eventType: 'equinox',
        name: 'September Equinox',
        eclipticLonDeg: 180,
        date: s.sep_equinox.date,
      },
      {
        id: `dec-${y}`,
        kind: 'december-solstice',
        eventType: 'solstice',
        name: 'December Solstice',
        eclipticLonDeg: 270,
        date: s.dec_solstice.date,
      }
    );
  }

  candidates.sort((a, b) => a.date.getTime() - b.date.getTime());

  // Strictly future event ensures reaching 0 immediately transitions to the next event
  const nextIndex = candidates.findIndex((c) => c.date.getTime() > nowMs);
  const next = nextIndex >= 0 ? candidates[nextIndex] : candidates[candidates.length - 1];
  const prev = nextIndex > 0 ? candidates[nextIndex - 1] : candidates[0];

  const remainingMs = Math.max(0, next.date.getTime() - nowMs);
  const totalSec = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const isNorth = observerLatDeg >= 0;

  return {
    id: next.id,
    kind: next.kind,
    eventType: next.eventType,
    name: next.name,
    seasonalName: getSeasonalName(next.kind, isNorth),
    hemisphereLabel: isNorth ? 'Northern Hemisphere' : 'Southern Hemisphere',
    eclipticLonDeg: next.eclipticLonDeg,
    eventDateUTC: next.date,
    previousEventName: prev.name,
    previousEventDateUTC: prev.date,
    days,
    hours,
    minutes,
    seconds,
    totalRemainingMs: remainingMs,
  };
}

/**
 * Dynamically finds the next astronomical solstice (June or December) strictly after `now`.
 * Automatically rolls over to the next year when December solstice passes.
 * Seasonal label adapts to the observer's hemisphere (Northern vs Southern).
 */
export function getNextSolstice(now: Date, observerLatDeg = 0): SolsticeCountdownInfo {
  const year = now.getUTCFullYear();
  const candidates: Array<{ id: string; label: string; isDecember: boolean; date: Date }> = [];

  for (const y of [year - 1, year, year + 1]) {
    const s = getSeasonsCached(y);
    candidates.push(
      { id: `jun-${y}`, label: 'June Solstice', isDecember: false, date: s.jun_solstice.date },
      { id: `dec-${y}`, label: 'December Solstice', isDecember: true, date: s.dec_solstice.date }
    );
  }

  candidates.sort((a, b) => a.date.getTime() - b.date.getTime());
  const next = candidates.find((c) => c.date.getTime() > now.getTime()) ?? candidates[candidates.length - 1];

  const remainingMs = Math.max(0, next.date.getTime() - now.getTime());
  const totalSec = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const isNorth = observerLatDeg >= 0;
  const seasonLabel = next.isDecember
    ? isNorth
      ? 'Winter Solstice (Northern Hemisphere)'
      : 'Summer Solstice (Southern Hemisphere)'
    : isNorth
      ? 'Summer Solstice (Northern Hemisphere)'
      : 'Winter Solstice (Southern Hemisphere)';

  return {
    id: next.id,
    label: next.label,
    seasonLabel,
    eventDateUTC: next.date,
    days,
    hours,
    minutes,
    seconds,
    totalRemainingMs: remainingMs,
    isDecember: next.isDecember,
  };
}

/**
 * Returns the exact June and December solstice solar declinations/paths for any year.
 */
export function getSolsticeDatesForYear(year: number): { june: Date; december: Date } {
  const s = getSeasonsCached(year);
  return { june: s.jun_solstice.date, december: s.dec_solstice.date };
}
