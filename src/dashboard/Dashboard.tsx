import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Globe,
  MapPin,
  Orbit,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AppSection, ObserverLocation } from '../app/types';
import { getNextSolstice } from '../astronomy/AstronomicalEvents';
import { computeObserverSky, getNextSunRiseSet } from '../astronomy/ObserverMath';
import { computeLunarObserverData } from '../astronomy/LunarObserverMath';
import { computeSolarIllumination } from '../astronomy/SolarPosition';
import {
  formatCoordLat,
  formatCoordLon,
  formatLocalDateLong,
  formatLocalTime12,
  formatLocalTime24,
  formatUtcOffsetString,
  getCompassDirection,
  resolveTimeZone,
} from '../utils/timeZone';
import { LocationSelector } from '../components/LocationSelector';

interface DashboardProps {
  location: ObserverLocation | null;
  changingLocation: boolean;
  liveNowMs: number;
  onConfirmLocation: (loc: ObserverLocation) => void;
  onStartChangeLocation: () => void;
  onCancelChangeLocation: () => void;
  onClearLocation: () => void;
  onNavigate: (section: AppSection) => void;
}

/** Restraint inline astronomical artwork for the Sun Observation shortcut */
function SunArtwork() {
  return (
    <svg viewBox="0 0 64 64" className="w-8 h-8 shrink-0" aria-hidden="true">
      <circle cx="32" cy="30" r="18" fill="rgba(245,185,66,0.12)" />
      <path
        d="M8 44 H56"
        stroke="rgba(148,163,184,0.35)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M14 44 A18 18 0 0 1 50 44"
        fill="none"
        stroke="rgba(245,185,66,0.45)"
        strokeWidth="1.2"
        strokeDasharray="2 3"
      />
      <circle cx="32" cy="28" r="8.5" fill="#f5b942" />
    </svg>
  );
}

/** Restraint inline astronomical artwork for the Moon Observation shortcut */
function MoonArtwork({ illumination }: { illumination: number }) {
  const pct = Math.max(0, Math.min(1, illumination));
  return (
    <svg viewBox="0 0 64 64" className="w-8 h-8 shrink-0" aria-hidden="true">
      <circle cx="32" cy="32" r="18" fill="rgba(56,189,248,0.08)" />
      <circle cx="32" cy="32" r="11" fill="#182235" stroke="rgba(148,163,184,0.35)" strokeWidth="1" />
      <clipPath id="dash-moon-clip">
        <circle cx="32" cy="32" r="11" />
      </clipPath>
      <g clipPath="url(#dash-moon-clip)">
        <rect
          x={32 - 11 + (1 - pct) * 22}
          y="21"
          width="22"
          height="22"
          fill="#d9e4f2"
        />
      </g>
    </svg>
  );
}

export function Dashboard({
  location,
  changingLocation,
  liveNowMs,
  onConfirmLocation,
  onStartChangeLocation,
  onCancelChangeLocation,
  onClearLocation,
  onNavigate,
}: DashboardProps) {
  const [solsticeExpanded, setSolsticeExpanded] = useState(false);

  const liveNow = useMemo(() => new Date(liveNowMs), [liveNowMs]);

  // Update sky readings every 30s without unnecessary work on 1Hz clock ticks
  const summaryBucketMs = Math.floor(liveNowMs / 30_000) * 30_000;
  const skySummary = useMemo(() => {
    if (!location) return null;
    const d = new Date(summaryBucketMs);
    return {
      sunSky: computeObserverSky(d, location),
      nextSun: getNextSunRiseSet(d, location),
      moonSky: computeLunarObserverData(d, location),
      solar: computeSolarIllumination(d),
    };
  }, [location, summaryBucketMs]);

  // Clean location-first setup screen (shown until location chosen or when changing)
  if (!location || changingLocation) {
    return (
      <main className="h-full w-full overflow-y-auto obs-scroll bg-[#04060b] px-3 py-5 sm:py-8 pb-16 lg:pb-8">
        <div className="mx-auto w-full max-w-lg">
          <LocationSelector
            initialPending={null}
            onConfirm={onConfirmLocation}
            onCancel={location ? onCancelChangeLocation : undefined}
          />
        </div>
      </main>
    );
  }

  const tz = resolveTimeZone(location.ianaTimeZone, location.lonDeg);
  const utcOffsetStr = formatUtcOffsetString(liveNow, tz);
  const solstice = getNextSolstice(liveNow, location.latDeg);
  const pad2 = (n: number) => String(n).padStart(2, '0');

  const eventLocalDate = formatLocalDateLong(solstice.eventDateUTC, tz);
  const eventLocalTime = formatLocalTime12(solstice.eventDateUTC, tz, false);

  const sunUp = skySummary ? skySummary.sunSky.altitudeDeg > -0.833 : false;
  const moonUp = skySummary ? skySummary.moonSky.isAboveHorizon : false;

  const regionLine = [location.admin1, location.country].filter(Boolean).join(', ');

  return (
    <main className="h-full w-full overflow-y-auto obs-scroll bg-[#04060b]">
      <div className="mx-auto w-full max-w-4xl px-3 sm:px-4 lg:px-5 py-3 sm:py-4 lg:py-5 pb-14 lg:pb-6 space-y-3">
        {/* A. Compact Location Bar */}
        <section
          aria-label="Observation location"
          className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80"
        >
          <div className="min-w-0">
            <div className="text-[10px] text-slate-400">Where are you observing the sky from?</div>
            <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <h1 className="font-display text-[15px] sm:text-[17px] font-semibold text-slate-100 truncate leading-tight">
                {location.name}
              </h1>
            </div>
            <p className="mt-0.5 text-[10.5px] text-slate-400 font-mono-tabular truncate">
              {regionLine ? `${regionLine} · ` : ''}
              {formatCoordLat(location.latDeg)}, {formatCoordLon(location.lonDeg)}
              {location.elevationM ? ` · ${Math.round(location.elevationM)} m` : ''}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onStartChangeLocation}
              className="h-7 px-2.5 rounded-md border border-slate-700/80 bg-[#080d16] hover:border-sky-400/60 text-[11px] font-medium text-slate-200 cursor-pointer whitespace-nowrap transition-colors"
            >
              Change location
            </button>
            <button
              type="button"
              onClick={onClearLocation}
              title="Remove saved location"
              aria-label="Remove saved location"
              className="w-7 h-7 flex items-center justify-center rounded-md border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-600 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* B & C. Primary Readings Row: Live Local Clock + Solstice Countdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch">
          {/* B. Live Local Clock */}
          <section
            aria-label="Live local clock"
            className="lg:col-span-5 rounded-lg bg-[#080d16] border border-slate-800/90 p-3 flex flex-col justify-between gap-2.5"
          >
            <div>
              <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">Local time</div>
              <div className="mt-1 font-mono-tabular text-[24px] sm:text-[28px] font-medium tracking-tight text-slate-100 leading-none">
                {formatLocalTime12(liveNow, tz, true)}
              </div>
              <div className="mt-1.5 text-[11.5px] text-slate-300">
                {formatLocalDateLong(liveNow, tz)}
              </div>
            </div>
            <div className="pt-2 border-t border-slate-800/70 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-slate-400 font-mono-tabular">
              <span>{utcOffsetStr}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{tz.replace(/_/g, ' ')}</span>
            </div>
          </section>

          {/* C. Next Solstice Countdown */}
          <section
            aria-label="Next solstice countdown"
            className="lg:col-span-7 rounded-lg bg-[#080d16] border border-slate-800/90 p-3 flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">Next solstice</div>
                <h2 className="mt-0.5 font-display text-[15px] sm:text-[17px] font-semibold text-amber-200 tracking-tight leading-tight">
                  {solstice.seasonLabel}
                </h2>
              </div>
              <span className="text-[10px] text-slate-400 text-right shrink-0 mt-0.5">
                {location.latDeg >= 0 ? 'Northern Hemisphere' : 'Southern Hemisphere'}
              </span>
            </div>

            {/* Clean tabular countdown grid */}
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
              {[
                { value: String(solstice.days), label: 'Days' },
                { value: pad2(solstice.hours), label: 'Hours' },
                { value: pad2(solstice.minutes), label: 'Min' },
                { value: pad2(solstice.seconds), label: 'Sec' },
              ].map((cell) => (
                <div
                  key={cell.label}
                  className="rounded-md bg-[#0c1320] py-1.5 px-1 text-center"
                >
                  <div className="font-mono-tabular text-[17px] sm:text-[21px] font-medium text-slate-100 leading-none">
                    {cell.value}
                  </div>
                  <div className="mt-1 text-[9.5px] text-slate-400 uppercase tracking-wider">{cell.label}</div>
                </div>
              ))}
            </div>

            {/* Local event instant + expand toggle */}
            <div className="pt-2 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-1.5">
              <div className="text-[11px] text-slate-300 font-mono-tabular">
                {eventLocalDate} · {eventLocalTime}
              </div>
              <button
                type="button"
                onClick={() => setSolsticeExpanded((v) => !v)}
                aria-expanded={solsticeExpanded}
                className="px-1.5 py-0.5 flex items-center gap-0.5 text-[11px] font-medium text-sky-300 hover:text-sky-200 cursor-pointer transition-colors"
              >
                <span>{solsticeExpanded ? 'Less' : 'Details'}</span>
                {solsticeExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {/* Expandable astronomical solstice details (hidden by default) */}
            {solsticeExpanded && skySummary && (
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-2 pt-2 border-t border-slate-800/70 text-[10.5px]">
                <div>
                  <dt className="text-slate-400 text-[9.5px]">UTC Instant</dt>
                  <dd className="font-mono-tabular text-slate-200">
                    {solstice.eventDateUTC.toISOString().replace('T', ' ').slice(0, 16)}Z
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400 text-[9.5px]">Solar Declination</dt>
                  <dd className="font-mono-tabular text-slate-200">
                    {skySummary.solar.solarDeclinationDeg >= 0 ? '+' : ''}
                    {skySummary.solar.solarDeclinationDeg.toFixed(2)}°
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400 text-[9.5px]">Sun Distance</dt>
                  <dd className="font-mono-tabular text-slate-200">
                    {skySummary.solar.sunEarthDistanceAU.toFixed(4)} AU
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400 text-[9.5px]">Next Sunrise</dt>
                  <dd className="font-mono-tabular text-slate-200">
                    {formatLocalTime24(skySummary.nextSun.nextSunriseUTC, tz)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400 text-[9.5px]">Next Sunset</dt>
                  <dd className="font-mono-tabular text-slate-200">
                    {formatLocalTime24(skySummary.nextSun.nextSunsetUTC, tz)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400 text-[9.5px]">Daylight Today</dt>
                  <dd className="font-mono-tabular text-slate-200">
                    {skySummary.sunSky.daylightHours.toFixed(1)} hrs
                  </dd>
                </div>
              </dl>
            )}
          </section>
        </div>

        {/* D. Two Primary Observation Shortcuts */}
        <section aria-label="Sky observations" className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {/* Sun Observation */}
          <button
            type="button"
            onClick={() => onNavigate('sun-sky')}
            className="group text-left rounded-lg bg-[#080d16] border border-slate-800/90 hover:border-amber-400/50 p-3 flex flex-col justify-between gap-2.5 cursor-pointer transition-colors"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <h3 className="font-display text-[13px] font-semibold text-slate-100 group-hover:text-amber-200 transition-colors leading-tight">
                  Sun Observation
                </h3>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Track solar altitude, azimuth, daylight arc, and solstice paths from your horizon.
                </p>
              </div>
              <SunArtwork />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
              <span className="font-mono-tabular text-[10.5px] text-slate-300 truncate">
                {skySummary
                  ? `${sunUp ? 'Above horizon' : 'Below horizon'} · ${skySummary.sunSky.altitudeDeg.toFixed(1)}° ${getCompassDirection(skySummary.sunSky.azimuthDeg)}`
                  : 'Loading sky...'}
              </span>
              <span className="flex items-center gap-0.5 text-[11px] font-medium text-amber-300 shrink-0">
                <span>Observe</span>
                <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </button>

          {/* Moon Observation */}
          <button
            type="button"
            onClick={() => onNavigate('moon-sky')}
            className="group text-left rounded-lg bg-[#080d16] border border-slate-800/90 hover:border-sky-400/50 p-3 flex flex-col justify-between gap-2.5 cursor-pointer transition-colors"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <h3 className="font-display text-[13px] font-semibold text-slate-100 group-hover:text-sky-200 transition-colors leading-tight">
                  Moon Observation
                </h3>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Inspect live phase lighting, topocentric position, distance, and lunar path.
                </p>
              </div>
              <MoonArtwork illumination={skySummary ? skySummary.moonSky.illuminationFraction : 0.5} />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
              <span className="font-mono-tabular text-[10.5px] text-slate-300 truncate">
                {skySummary
                  ? `${skySummary.moonSky.phaseName} · ${Math.round(skySummary.moonSky.illuminationFraction * 100)}% · ${moonUp ? 'Up' : 'Set'}`
                  : 'Loading sky...'}
              </span>
              <span className="flex items-center gap-0.5 text-[11px] font-medium text-sky-300 shrink-0">
                <span>Observe</span>
                <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </button>
        </section>

        {/* Quiet secondary navigation strip (desktop/mobile) */}
        <section
          aria-label="Additional observatory views"
          className="pt-0.5 flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => onNavigate('combined-sky')}
            className="h-7 px-2.5 rounded-md bg-[#080d16] border border-slate-800/90 hover:border-slate-600 text-[11px] font-medium text-slate-300 hover:text-slate-100 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3 h-3 text-sky-400" />
            <span>Combined Sky</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('earth')}
            className="h-7 px-2.5 rounded-md bg-[#080d16] border border-slate-800/90 hover:border-slate-600 text-[11px] font-medium text-slate-300 hover:text-slate-100 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Globe className="w-3 h-3 text-sky-400" />
            <span>Earth Explorer</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('solar-system')}
            className="h-7 px-2.5 rounded-md bg-[#080d16] border border-slate-800/90 hover:border-slate-600 text-[11px] font-medium text-slate-300 hover:text-slate-100 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Orbit className="w-3 h-3 text-amber-300" />
            <span>3D Solar System</span>
          </button>
        </section>
      </div>
    </main>
  );
}
