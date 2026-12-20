import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Moon, Sun, Sunrise, Sunset, X } from 'lucide-react';
import type { ObserverLocation } from '../app/types';
import { computeDaylightNightSummary } from '../astronomy/ObserverMath';
import {
  formatCoordLat,
  formatCoordLon,
  formatDurationHMS,
  formatDurationVerbose,
  formatLocalDateInput,
  formatLocalDateLong,
  formatLocalTime24,
  formatLocalTimeHMS,
  resolveTimeZone,
} from '../utils/timeZone';

interface DaylightNightBarProps {
  date: Date;
  location: ObserverLocation;
  tiltOverrideDeg?: number | null;
}

export function DaylightNightBar({
  date,
  location,
  tiltOverrideDeg = null,
}: DaylightNightBarProps) {
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const tz = resolveTimeZone(location.ianaTimeZone, location.lonDeg);
  const localDateStr = formatLocalDateInput(date, tz);

  // Recalculate strictly when local calendar date, coordinates, elevation, timezone, or tilt override change.
  // Advancing the simulation clock within the same local date will not cause per-second jitter.
  const summary = useMemo(
    () => computeDaylightNightSummary(date, location, tiltOverrideDeg),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localDateStr, tz, location.latDeg, location.lonDeg, location.elevationM, tiltOverrideDeg]
  );

  // Close expanded breakdown on Escape or outside click
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [expanded]);

  const daylightHMS = formatDurationHMS(summary.daylightSeconds);
  const nightHMS = formatDurationHMS(summary.nightSeconds);
  const totalDayHMS = formatDurationHMS(summary.totalDaySeconds);

  const daylightPctStr = `${summary.daylightPercent.toFixed(1)}%`;
  const nightPctStr = `${summary.nightPercent.toFixed(1)}%`;

  const sunriseShort = formatLocalTime24(summary.sunriseUTC, summary.timeZone);
  const sunsetShort = formatLocalTime24(summary.sunsetUTC, summary.timeZone);

  const dstTag =
    summary.dstDayKind === 'short-23h'
      ? '23h DST transition'
      : summary.dstDayKind === 'long-25h'
        ? '25h DST transition'
        : summary.isDstTransitionDay
          ? 'DST transition'
          : null;

  const regionParts = [location.admin1, location.country].filter(Boolean).join(', ');
  const isNormalSolar = summary.polarState === 'normal';

  return (
    <section
      ref={rootRef}
      aria-label="Daylight and night duration"
      className="relative shrink-0 w-full bg-[#070b12] border-b border-slate-800/85 z-20"
    >
      {/* Clickable slim summary strip */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-controls="daylight-night-details"
        className="w-full text-left px-2.5 sm:px-3.5 py-1.5 hover:bg-[#0a101b] cursor-pointer transition-colors block"
        title="Click for full solar daylight breakdown"
      >
        {/* Top Metadata Line: Title · Location · Date · Sunrise/Sunset */}
        <div className="flex items-center justify-between gap-2 text-[9.5px] sm:text-[10px] leading-tight">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-medium tracking-[0.04em] uppercase text-slate-400 shrink-0">
              Daylight &amp; Night
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-medium text-slate-200 truncate">{location.name}</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono-tabular text-slate-300 shrink-0">
              {summary.localDateDisplay}
            </span>
            {dstTag && (
              <>
                <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
                <span className="hidden sm:inline font-mono-tabular text-sky-300 shrink-0">
                  {dstTag}
                </span>
              </>
            )}
            {summary.isHypotheticalTilt && (
              <>
                <span className="text-slate-600 hidden md:inline" aria-hidden="true">·</span>
                <span className="hidden md:inline text-amber-300 shrink-0">
                  Model tilt
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 font-mono-tabular text-slate-300">
            {isNormalSolar ? (
              <span className="hidden sm:inline-flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <Sunrise className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                  <span className="text-slate-400 font-sans">Sunrise</span>
                  <span className="text-slate-100">{sunriseShort}</span>
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Sunset className="w-3 h-3 text-amber-400/85 shrink-0" aria-hidden="true" />
                  <span className="text-slate-400 font-sans">Sunset</span>
                  <span className="text-slate-100">{sunsetShort}</span>
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-400">{summary.timeZoneShort}</span>
              </span>
            ) : summary.polarState === 'polar-day' ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 font-sans font-medium text-amber-300">
                <span>POLAR DAY / MIDNIGHT SUN</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono-tabular text-slate-400 font-normal">
                  {summary.timeZoneShort}
                </span>
              </span>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1.5 font-sans font-medium text-sky-300">
                <span>POLAR NIGHT</span>
                {summary.twilightNote && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-slate-300 font-normal">{summary.twilightNote}</span>
                  </>
                )}
              </span>
            )}
            <span className="inline-flex items-center text-slate-400">
              {expanded ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </span>
          </div>
        </div>

        {/* Desktop Horizontal Layout: [Daylight Wing] — [Proportional Bar] — [Night Wing] */}
        <div className="mt-1 hidden md:grid md:grid-cols-[auto_1fr_auto] md:items-center md:gap-3">
          {/* Daylight Readout */}
          <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="text-[10px] font-medium tracking-[0.04em] uppercase text-amber-200/90">
              Daylight
            </span>
            <span className="font-mono-tabular text-[11.5px] font-semibold text-slate-100">
              {daylightHMS}
            </span>
            <span className="font-mono-tabular text-[10px] text-amber-300/85">
              {daylightPctStr}
            </span>
          </div>

          {/* Center Proportional Horizontal Bar */}
          <div
            role="img"
            aria-label={`Daylight ${daylightHMS} (${daylightPctStr}), Night ${nightHMS} (${nightPctStr})`}
            className="relative h-3.5 w-full rounded-[4px] overflow-hidden bg-[#0c162b] border border-slate-700/70 flex"
          >
            <div
              style={{ width: `${summary.daylightPercent}%` }}
              className={`h-full bg-gradient-to-r from-[#d4921e] via-[#eab03a] to-[#f5c456] transition-[width] duration-300 ease-out shrink-0 ${
                summary.daylightPercent > 0 && summary.daylightPercent < 100
                  ? 'border-r border-[#04060b]/70'
                  : ''
              }`}
            />
            <div className="h-full flex-1 bg-gradient-to-r from-[#112142] to-[#0a1326]" />
            {/* Calibrated 25%, 50%, 75% hairline scale ticks */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-slate-100/15"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-100/25"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-slate-100/15"
            />
          </div>

          {/* Night Readout */}
          <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <span className="font-mono-tabular text-[10px] text-slate-400">
              {nightPctStr}
            </span>
            <span className="font-mono-tabular text-[11.5px] font-semibold text-slate-100">
              {nightHMS}
            </span>
            <span className="text-[10px] font-medium tracking-[0.04em] uppercase text-sky-200/85">
              Night
            </span>
            <Moon className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
          </div>
        </div>

        {/* Mobile Compact Two-Column Readout + Proportional Bar Below */}
        <div className="mt-1 md:hidden space-y-1">
          <div className="grid grid-cols-2 gap-2 items-baseline">
            <div className="flex items-center gap-1 min-w-0">
              <Sun className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
              <span className="text-[9.5px] font-medium uppercase tracking-[0.03em] text-amber-200/90 shrink-0">
                Day
              </span>
              <span className="font-mono-tabular text-[11px] font-semibold text-slate-100 truncate">
                {daylightHMS}
              </span>
              <span className="font-mono-tabular text-[9.5px] text-amber-300/85 shrink-0">
                {daylightPctStr}
              </span>
            </div>

            <div className="flex items-center justify-end gap-1 min-w-0">
              <span className="font-mono-tabular text-[9.5px] text-slate-400 shrink-0">
                {nightPctStr}
              </span>
              <span className="font-mono-tabular text-[11px] font-semibold text-slate-100 truncate">
                {nightHMS}
              </span>
              <span className="text-[9.5px] font-medium uppercase tracking-[0.03em] text-sky-200/85 shrink-0">
                Night
              </span>
              <Moon className="w-3 h-3 text-sky-300 shrink-0" aria-hidden="true" />
            </div>
          </div>

          <div
            role="img"
            aria-label={`Daylight ${daylightHMS} (${daylightPctStr}), Night ${nightHMS} (${nightPctStr})`}
            className="relative h-2.5 w-full rounded-[3px] overflow-hidden bg-[#0c162b] border border-slate-700/70 flex"
          >
            <div
              style={{ width: `${summary.daylightPercent}%` }}
              className={`h-full bg-gradient-to-r from-[#d4921e] via-[#eab03a] to-[#f5c456] transition-[width] duration-300 ease-out shrink-0 ${
                summary.daylightPercent > 0 && summary.daylightPercent < 100
                  ? 'border-r border-[#04060b]/70'
                  : ''
              }`}
            />
            <div className="h-full flex-1 bg-gradient-to-r from-[#112142] to-[#0a1326]" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-100/25"
            />
          </div>

          {/* Mobile compact sunrise/sunset or polar notice */}
          <div className="sm:hidden flex items-center justify-between gap-2 text-[9.5px] font-mono-tabular text-slate-300 leading-none">
            {isNormalSolar ? (
              <span className="inline-flex items-center gap-2 truncate">
                <span className="inline-flex items-center gap-0.5">
                  <Sunrise className="w-2.5 h-2.5 text-amber-300 shrink-0" aria-hidden="true" />
                  <span>{sunriseShort}</span>
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5">
                  <Sunset className="w-2.5 h-2.5 text-amber-400/85 shrink-0" aria-hidden="true" />
                  <span>{sunsetShort}</span>
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-400">{summary.timeZoneShort}</span>
              </span>
            ) : summary.polarState === 'polar-day' ? (
              <span className="font-sans font-medium text-amber-300 truncate">
                POLAR DAY / MIDNIGHT SUN
              </span>
            ) : (
              <span className="font-sans font-medium text-sky-300 truncate">
                POLAR NIGHT{summary.twilightNote ? ` · ${summary.twilightNote}` : ''}
              </span>
            )}
            <span className="font-sans text-[9px] text-slate-400 shrink-0">
              {dstTag ?? (expanded ? 'Hide details' : 'Details')}
            </span>
          </div>
        </div>
      </button>

      {/* Optional Expanded Astronomical Details Panel (hidden by default) */}
      {expanded && (
        <div
          id="daylight-night-details"
          className="absolute left-0 right-0 top-full z-30 bg-[#080d16]/98 border-b border-slate-700/80 shadow-2xl px-3 sm:px-4 py-2.5 max-h-[65dvh] overflow-y-auto obs-scroll"
        >
          <div className="mx-auto max-w-5xl space-y-2">
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-800/80">
              <div className="min-w-0">
                <h2 className="font-display text-[12px] font-semibold text-slate-100 truncate">
                  Daylight &amp; Night Astronomical Breakdown
                </h2>
                <p className="text-[10px] text-slate-400 truncate">
                  {location.name}
                  {regionParts ? ` (${regionParts})` : ''}
                  {` · ${summary.timeZone.replace(/_/g, ' ')} (${summary.utcOffsetLabel})`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Close daylight details"
                className="w-7 h-7 rounded-md border border-slate-700/70 text-slate-300 hover:text-slate-100 hover:border-slate-500 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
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
                  ? `POLAR DAY / MIDNIGHT SUN — The Sun remains continuously above the horizon for the full ${totalDayHMS} local day.`
                  : `POLAR NIGHT — The Sun remains continuously below the horizon for the full ${totalDayHMS} local day.${
                      summary.twilightNote ? ` ${summary.twilightNote}.` : ''
                    }`}
              </div>
            )}

            <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-2 text-[11px]">
              <div>
                <dt className="text-[9.5px] text-slate-400">Selected Location</dt>
                <dd className="font-medium text-slate-100 truncate">
                  {location.name}
                  {location.country ? `, ${location.country}` : ''}
                </dd>
              </div>

              <div>
                <dt className="text-[9.5px] text-slate-400">Latitude &amp; Longitude</dt>
                <dd className="font-mono-tabular text-slate-100">
                  {formatCoordLat(location.latDeg)}, {formatCoordLon(location.lonDeg)}
                </dd>
              </div>

              <div>
                <dt className="text-[9.5px] text-slate-400">Selected Local Date</dt>
                <dd className="font-mono-tabular text-slate-100">
                  {formatLocalDateLong(summary.solarNoonUTC ?? date, summary.timeZone)}
                </dd>
              </div>

              <div>
                <dt className="text-[9.5px] text-slate-400">Total Local Day Duration</dt>
                <dd className="font-mono-tabular text-slate-100">
                  {totalDayHMS}
                  {dstTag ? <span className="text-sky-300 ml-1">({dstTag})</span> : null}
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
                <dt className="text-[9.5px] text-slate-400">Daylight Percentage</dt>
                <dd className="font-mono-tabular text-amber-200">{daylightPctStr}</dd>
              </div>

              <div>
                <dt className="text-[9.5px] text-slate-400">Nighttime Percentage</dt>
                <dd className="font-mono-tabular text-sky-200">{nightPctStr}</dd>
              </div>

              <div>
                <dt className="text-[9.5px] text-slate-400">Sunrise Time</dt>
                <dd className="font-mono-tabular text-slate-100">
                  {summary.sunriseUTC
                    ? `${formatLocalTimeHMS(summary.sunriseUTC, summary.timeZone)} ${summary.timeZoneShort}`
                    : summary.polarState === 'polar-day'
                      ? 'None (Polar Day)'
                      : 'None (Polar Night)'}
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
                <dt className="text-[9.5px] text-slate-400">Sunset Time</dt>
                <dd className="font-mono-tabular text-slate-100">
                  {summary.sunsetUTC
                    ? `${formatLocalTimeHMS(summary.sunsetUTC, summary.timeZone)} ${summary.timeZoneShort}`
                    : summary.polarState === 'polar-day'
                      ? 'None (Polar Day)'
                      : 'None (Polar Night)'}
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
                  {summary.maxElevationDeg < -0.833 && (
                    <span className="text-[9.5px] text-slate-400 font-sans ml-1">
                      (below horizon)
                    </span>
                  )}
                </dd>
              </div>
            </dl>

            <div className="pt-1.5 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-slate-400">
              <span>
                Threshold: upper solar limb at apparent horizon (~−0.833° center altitude with standard atmospheric refraction
                {location.elevationM ? `, elevation ${Math.round(location.elevationM)} m` : ''}).
              </span>
              {summary.isHypotheticalTilt && (
                <span className="text-amber-300">
                  Hypothetical axial tilt override active ({tiltOverrideDeg?.toFixed(1)}°) — analytic daylight calculation shown.
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
