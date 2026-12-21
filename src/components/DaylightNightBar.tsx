import { useMemo } from 'react';
import { ChevronDown, ChevronUp, Moon, Sun } from 'lucide-react';
import type { ObserverLocation } from '../app/types';
import { computeDaylightNightSummary } from '../astronomy/ObserverMath';
import type { SurfaceIncidenceResult } from '../astronomy/SurfaceIncidence';
import {
  formatCoordLat,
  formatCoordLon,
  formatDurationHMS,
  formatDurationVerbose,
  formatLocalDateInput,
  formatLocalDateLong,
  formatLocalTimeHMS,
  resolveTimeZone,
} from '../utils/timeZone';

interface DaylightNightBarProps {
  date: Date;
  location: ObserverLocation;
  tiltOverrideDeg?: number | null;
  incidence?: SurfaceIncidenceResult | null;
  expanded: boolean;
  onToggleExpand: () => void;
}

/**
 * Slim single-line horizontal Daylight & Night information strip placed above the 3D canvas.
 * Desktop height: ~42px. Mobile height: ~38px. Never obscures the Earth globe.
 */
export function DaylightNightBar({
  date,
  location,
  tiltOverrideDeg = null,
  incidence = null,
  expanded,
  onToggleExpand,
}: DaylightNightBarProps) {
  const tz = resolveTimeZone(location.ianaTimeZone, location.lonDeg);
  const localDateStr = formatLocalDateInput(date, tz);

  const summary = useMemo(
    () => computeDaylightNightSummary(date, location, tiltOverrideDeg),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localDateStr, tz, location.latDeg, location.lonDeg, location.elevationM, tiltOverrideDeg]
  );

  const daylightHMS = formatDurationHMS(summary.daylightSeconds);
  const nightHMS = formatDurationHMS(summary.nightSeconds);
  const daylightPctStr = `${summary.daylightPercent.toFixed(1)}%`;
  const nightPctStr = `${summary.nightPercent.toFixed(1)}%`;

  // Ultra-compact date label (e.g. "Dec 20, 2026" on desktop, "Dec 20" on narrow phone)
  const shortDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(summary.solarNoonUTC ?? date);
    } catch {
      return summary.localDateDisplay;
    }
  }, [tz, summary.solarNoonUTC, summary.localDateDisplay, date]);

  return (
    <section
      aria-label="Daylight and night duration"
      className="shrink-0 w-full bg-[#060a11] border-b border-slate-800/80 z-20"
    >
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        title="Click to expand daylight, night, and surface illumination details"
        className="w-full h-[38px] sm:h-[42px] px-2.5 sm:px-3.5 flex items-center gap-2 sm:gap-3 hover:bg-[#0a101b] cursor-pointer transition-colors text-left overflow-hidden"
      >
        {/* Daylight Duration */}
        <span className="inline-flex items-center gap-1 shrink-0 whitespace-nowrap font-mono-tabular">
          <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
          <span className="text-[11px] sm:text-[11.5px] font-semibold text-amber-100">
            {daylightHMS}
          </span>
        </span>

        {/* Proportional Horizontal Daylight / Night Bar */}
        <div
          role="img"
          aria-label={`Daylight ${daylightHMS} (${daylightPctStr}), Night ${nightHMS} (${nightPctStr})`}
          className="relative flex-1 min-w-[36px] max-w-[360px] h-[6px] sm:h-[7px] rounded-full overflow-hidden bg-[#101e38] flex"
        >
          <div
            style={{ width: `${summary.daylightPercent}%` }}
            className="h-full bg-gradient-to-r from-[#d4921e] via-[#eab03a] to-[#f5c456] transition-[width] duration-300 ease-out shrink-0"
          />
          <div className="h-full flex-1 bg-[#142548]" />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-100/25"
          />
        </div>

        {/* Night Duration */}
        <span className="inline-flex items-center gap-1 shrink-0 whitespace-nowrap font-mono-tabular">
          <Moon className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
          <span className="text-[11px] sm:text-[11.5px] font-semibold text-slate-200">
            {nightHMS}
          </span>
        </span>

        {/* Optional compact Surface Incidence hint on larger screens when in Daylight Viz */}
        {incidence && (
          <span className="hidden xl:inline-flex items-center gap-1.5 pl-2 ml-auto border-l border-slate-800/80 text-[10px] font-mono-tabular text-slate-300 whitespace-nowrap shrink-0">
            <span className="text-slate-400">θz</span>
            <span className={incidence.directSunlight ? 'text-amber-200 font-semibold' : 'text-rose-300 font-semibold'}>
              {incidence.solarZenithAngleDeg.toFixed(1)}°
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-400">I</span>
            <span className="text-emerald-300">{incidence.relativeIlluminationPct.toFixed(0)}%</span>
          </span>
        )}

        {/* Date + Expand Chevron */}
        <span
          className={`hidden md:inline-flex items-center gap-1.5 text-[10.5px] font-mono-tabular text-slate-400 whitespace-nowrap shrink-0 ${
            incidence ? 'xl:ml-2 ml-auto' : 'ml-auto'
          }`}
        >
          <span>{shortDate}</span>
        </span>

        <span className="inline-flex items-center text-slate-400 shrink-0 ml-auto md:ml-0">
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </span>
      </button>
    </section>
  );
}

interface DaylightDetailsContentProps {
  date: Date;
  location: ObserverLocation;
  tiltOverrideDeg?: number | null;
  incidence?: SurfaceIncidenceResult | null;
}

/**
 * Full expandable astronomical breakdown rendered inside a collapsible desktop side panel
 * or a dismissible mobile bottom sheet so the Earth globe stays unobstructed.
 */
export function DaylightDetailsContent({
  date,
  location,
  tiltOverrideDeg = null,
  incidence = null,
}: DaylightDetailsContentProps) {
  const tz = resolveTimeZone(location.ianaTimeZone, location.lonDeg);
  const localDateStr = formatLocalDateInput(date, tz);

  const summary = useMemo(
    () => computeDaylightNightSummary(date, location, tiltOverrideDeg),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localDateStr, tz, location.latDeg, location.lonDeg, location.elevationM, tiltOverrideDeg]
  );

  const daylightHMS = formatDurationHMS(summary.daylightSeconds);
  const nightHMS = formatDurationHMS(summary.nightSeconds);
  const totalDayHMS = formatDurationHMS(summary.totalDaySeconds);
  const daylightPctStr = `${summary.daylightPercent.toFixed(1)}%`;
  const nightPctStr = `${summary.nightPercent.toFixed(1)}%`;
  const regionParts = [location.admin1, location.country].filter(Boolean).join(', ');
  const dstTag =
    summary.dstDayKind === 'short-23h'
      ? '23h DST transition'
      : summary.dstDayKind === 'long-25h'
        ? '25h DST transition'
        : summary.isDstTransitionDay
          ? 'DST transition'
          : null;

  return (
    <div className="space-y-3 text-[11px]">
      {/* Compact graphical bar summary */}
      <div className="space-y-1.5 pb-2.5 border-b border-slate-800/80">
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
          <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
            <Sun className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            {daylightHMS}
            <span className="text-[10px] font-normal text-amber-300/80">({daylightPctStr})</span>
          </span>
          <span className="inline-flex items-center gap-1 text-sky-200 font-semibold">
            {nightHMS}
            <span className="text-[10px] font-normal text-slate-400">({nightPctStr})</span>
            <Moon className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
          </span>
        </div>
        <div className="relative h-2.5 w-full rounded-full overflow-hidden bg-[#101e38] flex">
          <div
            style={{ width: `${summary.daylightPercent}%` }}
            className="h-full bg-gradient-to-r from-[#d4921e] via-[#eab03a] to-[#f5c456] shrink-0"
          />
          <div className="h-full flex-1 bg-[#142548]" />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-100/25"
          />
        </div>
        <div className="text-[10px] text-slate-400">
          {location.name}
          {regionParts ? ` (${regionParts})` : ''} · {summary.timeZone.replace(/_/g, ' ')} ({summary.utcOffsetLabel})
        </div>
      </div>

      {summary.polarState !== 'normal' && (
        <div
          className={`px-2.5 py-1.5 rounded-md border text-[10.5px] ${
            summary.polarState === 'polar-day'
              ? 'bg-amber-500/10 border-amber-400/40 text-amber-200'
              : 'bg-sky-500/10 border-sky-400/40 text-sky-200'
          }`}
        >
          {summary.polarState === 'polar-day'
            ? `POLAR DAY / MIDNIGHT SUN — Sun remains above the horizon for the full ${totalDayHMS} local day.`
            : `POLAR NIGHT — Sun remains below the horizon for the full ${totalDayHMS} local day.${
                summary.twilightNote ? ` ${summary.twilightNote}.` : ''
              }`}
        </div>
      )}

      {/* Daylight & Solar Timing Grid */}
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
        <div className="col-span-2">
          <dt className="text-[9.5px] text-slate-400">Selected Local Date</dt>
          <dd className="font-mono-tabular text-slate-100">
            {formatLocalDateLong(summary.solarNoonUTC ?? date, summary.timeZone)}
          </dd>
        </div>

        <div>
          <dt className="text-[9.5px] text-amber-300/90">Daylight Duration</dt>
          <dd className="font-mono-tabular text-slate-100">
            <div>{daylightHMS}</div>
            <div className="text-[9.5px] text-slate-400 font-sans">
              {formatDurationVerbose(summary.daylightSeconds)}
            </div>
          </dd>
        </div>

        <div>
          <dt className="text-[9.5px] text-sky-300/90">Nighttime Duration</dt>
          <dd className="font-mono-tabular text-slate-100">
            <div>{nightHMS}</div>
            <div className="text-[9.5px] text-slate-400 font-sans">
              {formatDurationVerbose(summary.nightSeconds)}
            </div>
          </dd>
        </div>

        <div>
          <dt className="text-[9.5px] text-slate-400">Sunrise</dt>
          <dd className="font-mono-tabular text-slate-100">
            {summary.sunriseUTC
              ? `${formatLocalTimeHMS(summary.sunriseUTC, summary.timeZone)} ${summary.timeZoneShort}`
              : summary.polarState === 'polar-day'
                ? 'Polar Day'
                : 'Polar Night'}
          </dd>
        </div>

        <div>
          <dt className="text-[9.5px] text-slate-400">Sunset</dt>
          <dd className="font-mono-tabular text-slate-100">
            {summary.sunsetUTC
              ? `${formatLocalTimeHMS(summary.sunsetUTC, summary.timeZone)} ${summary.timeZoneShort}`
              : summary.polarState === 'polar-day'
                ? 'Polar Day'
                : 'Polar Night'}
          </dd>
        </div>

        <div>
          <dt className="text-[9.5px] text-slate-400">Solar Noon</dt>
          <dd className="font-mono-tabular text-slate-100">
            {summary.solarNoonUTC
              ? `${formatLocalTimeHMS(summary.solarNoonUTC, summary.timeZone)} ${summary.timeZoneShort}`
              : '—'}
          </dd>
        </div>

        <div>
          <dt className="text-[9.5px] text-slate-400">Local Day Length</dt>
          <dd className="font-mono-tabular text-slate-100">
            {totalDayHMS}
            {dstTag ? <span className="block text-[9px] text-sky-300">{dstTag}</span> : null}
          </dd>
        </div>

        <div>
          <dt className="text-[9.5px] text-slate-400">Latitude &amp; Longitude</dt>
          <dd className="font-mono-tabular text-slate-100">
            {formatCoordLat(location.latDeg)}, {formatCoordLon(location.lonDeg)}
          </dd>
        </div>

        <div>
          <dt className="text-[9.5px] text-slate-400">Solar Declination</dt>
          <dd className="font-mono-tabular text-slate-100">
            {summary.solarDeclinationDeg >= 0 ? '+' : '−'}
            {Math.abs(summary.solarDeclinationDeg).toFixed(3)}°
          </dd>
        </div>

        <div>
          <dt className="text-[9.5px] text-slate-400">Max Solar Elevation</dt>
          <dd className="font-mono-tabular text-slate-100">
            {summary.maxElevationDeg >= 0 ? '+' : '−'}
            {Math.abs(summary.maxElevationDeg).toFixed(2)}°
          </dd>
        </div>
      </dl>

      {/* Surface Incidence Section (WGS84 Normal vs Sunlight) */}
      {incidence && (
        <div className="pt-2.5 border-t border-slate-800/80 space-y-1.5">
          <div className="text-[9.5px] font-semibold uppercase tracking-wider text-amber-200/90">
            Surface Illumination (Instantaneous)
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono-tabular">
            <div>
              <dt className="text-[9.5px] text-slate-400 font-sans">Solar Zenith Angle (θz)</dt>
              <dd
                className={
                  incidence.directSunlight
                    ? 'text-amber-200 font-semibold'
                    : 'text-rose-300 font-semibold'
                }
              >
                {incidence.solarZenithAngleDeg.toFixed(2)}°
              </dd>
            </div>
            <div>
              <dt className="text-[9.5px] text-slate-400 font-sans">Incidence Angle (θi)</dt>
              <dd className="text-sky-200">{incidence.solarIncidenceAngleDeg.toFixed(2)}°</dd>
            </div>
            <div>
              <dt className="text-[9.5px] text-slate-400 font-sans">Direct Sunlight</dt>
              <dd
                className={
                  incidence.directSunlight
                    ? 'text-emerald-300 font-semibold'
                    : 'text-rose-300 font-semibold'
                }
              >
                {incidence.directSunlight ? 'YES' : 'NO'}
              </dd>
            </div>
            <div>
              <dt className="text-[9.5px] text-slate-400 font-sans">Rel. Illumination</dt>
              <dd className="text-amber-200">{incidence.relativeIlluminationPct.toFixed(1)}%</dd>
            </div>
          </dl>
          <p className="text-[9.5px] text-slate-400 leading-snug">
            Normalized geometric cos(θz) relative to the WGS84 geodetic outward surface normal (does not represent surface temperature or absorbed energy).
          </p>
        </div>
      )}

      <p className="pt-2 border-t border-slate-800/70 text-[9.5px] text-slate-400 leading-snug">
        Sunrise/sunset threshold: upper solar limb at apparent horizon (~−0.833° solar-center altitude with atmospheric refraction
        {location.elevationM ? `, elevation ${Math.round(location.elevationM)} m` : ''}).
        {summary.isHypotheticalTilt && (
          <span className="block mt-1 text-amber-300">
            Hypothetical axial tilt override active ({tiltOverrideDeg?.toFixed(1)}°).
          </span>
        )}
      </p>
    </div>
  );
}
