import { useMemo } from 'react';
import {
  ArrowRight,
  Globe,
  MapPin,
  Moon,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
} from 'lucide-react';
import type { AppSection, ObserverLocation } from '../app/types';
import { getNextSolstice } from '../astronomy/AstronomicalEvents';
import { computeObserverSky, getNextSunRiseSet } from '../astronomy/ObserverMath';
import { computeLunarObserverData } from '../astronomy/LunarObserverMath';
import {
  formatCoordLat,
  formatCoordLon,
  formatLocalDateLong,
  formatLocalTime12,
  formatLocalTime24,
  formatUtcOffsetString,
  resolveTimeZone,
} from '../utils/timeZone';
import { LocationSelector } from './LocationSelector';

interface HomeDashboardProps {
  location: ObserverLocation | null;
  changingLocation: boolean;
  liveNowMs: number;
  onConfirmLocation: (loc: ObserverLocation) => void;
  onStartChangeLocation: () => void;
  onCancelChangeLocation: () => void;
  onClearLocation: () => void;
  onNavigate: (section: AppSection) => void;
}

export function HomeDashboard({
  location,
  changingLocation,
  liveNowMs,
  onConfirmLocation,
  onStartChangeLocation,
  onCancelChangeLocation,
  onClearLocation,
  onNavigate,
}: HomeDashboardProps) {
  const liveNow = useMemo(() => new Date(liveNowMs), [liveNowMs]);

  // Recalculate astronomical sky summary every 30 seconds (real-world time)
  const summaryBucketMs = Math.floor(liveNowMs / 30_000) * 30_000;
  const skySummary = useMemo(() => {
    if (!location) return null;
    const d = new Date(summaryBucketMs);
    const sunSky = computeObserverSky(d, location);
    const nextSun = getNextSunRiseSet(d, location);
    const moonSky = computeLunarObserverData(d, location);
    return { sunSky, nextSun, moonSky };
  }, [location, summaryBucketMs]);

  // Location-first landing screen
  if (!location || changingLocation) {
    return (
      <main className="fixed inset-0 pt-11 overflow-y-auto obs-scroll bg-[#04070e] flex flex-col">
        {/* Subtle radial ambient horizon glow */}
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            background:
              'radial-gradient(ellipse 75% 45% at 50% 100%, rgba(14, 48, 92, 0.28), transparent 70%), radial-gradient(circle at 20% 20%, rgba(56, 189, 248, 0.06), transparent 45%)',
          }}
        />
        <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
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
  const eventLocalTime = formatLocalTime12(solstice.eventDateUTC, tz, true);

  const sunUp = skySummary ? skySummary.sunSky.altitudeDeg > -0.833 : false;
  const moonUp = skySummary ? skySummary.moonSky.isAboveHorizon : false;

  return (
    <main className="fixed inset-0 pt-11 overflow-y-auto obs-scroll bg-[#04070e]">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 42% at 50% 0%, rgba(18, 42, 78, 0.30), transparent 65%), radial-gradient(ellipse 65% 35% at 50% 100%, rgba(14, 34, 62, 0.22), transparent 70%)',
        }}
      />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Compact active location strip */}
        <section className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800/80">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono-tabular text-[10px] tracking-[0.18em] text-sky-300/90">
              <MapPin className="w-3 h-3" />
              <span>YOUR LOCATION</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-50 mt-0.5 truncate">
              {location.name}
              {location.country ? (
                <span className="text-slate-400 font-normal">, {location.country}</span>
              ) : null}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 font-mono-tabular text-[11px] text-slate-400">
              <span>{formatCoordLat(location.latDeg)}</span>
              <span>{formatCoordLon(location.lonDeg)}</span>
              <span>{Math.round(location.elevationM)} m</span>
              <span className="text-slate-500">{tz}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onStartChangeLocation}
              className="px-3.5 py-1.5 rounded border border-slate-700/80 hover:border-sky-400/60 text-xs font-medium text-slate-200 hover:text-sky-200 cursor-pointer transition-colors"
            >
              CHANGE LOCATION
            </button>
            <button
              type="button"
              onClick={onClearLocation}
              title="Clear saved location"
              aria-label="Clear saved location"
              className="p-1.5 rounded border border-slate-800 hover:border-rose-500/50 text-slate-500 hover:text-rose-300 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Primary Duo: Live Local Clock + Next Solstice Countdown */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* A. Live Local Clock */}
          <div className="lg:col-span-5 bg-[#080e18] border border-slate-800/90 rounded-lg p-6 flex flex-col justify-between">
            <div>
              <div className="font-mono-tabular text-[10px] tracking-[0.18em] text-slate-400">
                LIVE LOCAL CLOCK
              </div>
              <div className="font-mono-tabular text-xs text-sky-300/90 mt-3 tracking-wide">
                {formatLocalDateLong(liveNow, tz)}
              </div>
              <div className="font-mono-tabular text-4xl sm:text-[42px] font-semibold text-slate-50 tracking-tight leading-none mt-2">
                {formatLocalTime12(liveNow, tz, true)}
              </div>
            </div>
            <div className="flex items-center justify-between pt-5 mt-6 border-t border-slate-800/70 text-xs">
              <span className="text-slate-400">Local Time</span>
              <span className="font-mono-tabular text-slate-200">{utcOffsetStr}</span>
            </div>
          </div>

          {/* B. Upcoming Solstice Countdown */}
          <div className="lg:col-span-7 bg-[#080e18] border border-amber-500/25 rounded-lg p-6 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono-tabular text-[10px] tracking-[0.18em] text-amber-300/90">
                  NEXT ASTRONOMICAL SOLSTICE
                </div>
                <span className="font-mono-tabular text-[10px] text-slate-400">
                  {solstice.seasonLabel}
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-50 tracking-tight mt-2">
                {solstice.label.toUpperCase()}
              </h2>

              <div className="grid grid-cols-4 gap-2 sm:gap-4 mt-5">
                {[
                  { value: pad2(solstice.days), label: solstice.days === 1 ? 'DAY' : 'DAYS' },
                  { value: pad2(solstice.hours), label: solstice.hours === 1 ? 'HOUR' : 'HOURS' },
                  { value: pad2(solstice.minutes), label: solstice.minutes === 1 ? 'MINUTE' : 'MINUTES' },
                  { value: pad2(solstice.seconds), label: solstice.seconds === 1 ? 'SECOND' : 'SECONDS' },
                ].map((unit) => (
                  <div
                    key={unit.label}
                    className="bg-[#050911] border border-slate-800/90 rounded-md py-3 px-2 text-center"
                  >
                    <div className="font-mono-tabular text-2xl sm:text-4xl font-semibold text-amber-200 leading-none">
                      {unit.value}
                    </div>
                    <div className="font-mono-tabular text-[9px] sm:text-[10px] tracking-[0.14em] text-slate-400 mt-1.5">
                      {unit.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 pt-4 mt-5 border-t border-slate-800/70 text-[11px] font-mono-tabular">
              <div>
                <span className="text-slate-500">EVENT DATE: </span>
                <span className="text-slate-200">{eventLocalDate}</span>
              </div>
              <div>
                <span className="text-slate-500">EVENT TIME: </span>
                <span className="text-slate-200">{eventLocalTime}</span>
              </div>
              <div className="text-slate-500 text-[10px]">
                LOCAL TIME AT SELECTED LOCATION
              </div>
            </div>
          </div>
        </section>

        {/* Two Large Observation Cards: Explore the Sun & Explore the Moon */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <button
            type="button"
            onClick={() => onNavigate('sun-sky')}
            className="group text-left bg-[#080e18] border border-amber-500/25 hover:border-amber-400/65 rounded-lg p-6 cursor-pointer transition-colors flex flex-col justify-between min-h-[168px]"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-amber-300 text-[10px] font-mono-tabular tracking-[0.18em]">
                  <Sun className="w-3.5 h-3.5" />
                  <span>SUN OBSERVATORY</span>
                </div>
                <h3 className="font-display text-2xl font-semibold text-slate-50 mt-2">
                  EXPLORE THE SUN
                </h3>
                <p className="text-xs text-slate-400 mt-1.5 max-w-sm">
                  View the Sun&apos;s exact apparent altitude, azimuth, today&apos;s path, and June/December solstice arcs from {location.name}.
                </p>
              </div>
              <div className="w-11 h-11 rounded-full bg-amber-500/12 border border-amber-400/30 flex items-center justify-center shrink-0">
                <Sun className="w-5 h-5 text-amber-300" />
              </div>
            </div>
            <div className="flex items-center justify-between pt-4 mt-5 border-t border-slate-800/70">
              <span className="font-mono-tabular text-[11px] text-slate-300">
                {skySummary
                  ? `${sunUp ? 'Above horizon' : 'Below horizon'} · Alt ${skySummary.sunSky.altitudeDeg.toFixed(1)}°`
                  : 'Calculating...'}
              </span>
              <span className="flex items-center gap-1 text-xs font-medium text-amber-300 group-hover:translate-x-0.5 transition-transform">
                <span>Open</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('moon-sky')}
            className="group text-left bg-[#080e18] border border-sky-500/25 hover:border-sky-400/65 rounded-lg p-6 cursor-pointer transition-colors flex flex-col justify-between min-h-[168px]"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sky-300 text-[10px] font-mono-tabular tracking-[0.18em]">
                  <Moon className="w-3.5 h-3.5" />
                  <span>MOON OBSERVATORY</span>
                </div>
                <h3 className="font-display text-2xl font-semibold text-slate-50 mt-2">
                  EXPLORE THE MOON
                </h3>
                <p className="text-xs text-slate-400 mt-1.5 max-w-sm">
                  Inspect the Moon with parallax-corrected sky position, real-time phase illumination, distance, and craters from {location.name}.
                </p>
              </div>
              <div className="w-11 h-11 rounded-full bg-sky-500/12 border border-sky-400/30 flex items-center justify-center shrink-0">
                <Moon className="w-5 h-5 text-sky-300" />
              </div>
            </div>
            <div className="flex items-center justify-between pt-4 mt-5 border-t border-slate-800/70">
              <span className="font-mono-tabular text-[11px] text-slate-300">
                {skySummary
                  ? `${skySummary.moonSky.phaseName} · ${Math.round(skySummary.moonSky.illuminationFraction * 100)}% lit`
                  : 'Calculating...'}
              </span>
              <span className="flex items-center gap-1 text-xs font-medium text-sky-300 group-hover:translate-x-0.5 transition-transform">
                <span>Open</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>
        </section>

        {/* C. Local Sky Summary */}
        {skySummary && (
          <section className="bg-[#080e18] border border-slate-800/90 rounded-lg p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="font-mono-tabular text-[10px] tracking-[0.18em] text-slate-400">
                LOCAL SKY SUMMARY
              </div>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('combined-sky')}
                  className="flex items-center gap-1.5 text-sky-300 hover:text-sky-200 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Combined Sky</span>
                </button>
                <span className="text-slate-700">|</span>
                <button
                  type="button"
                  onClick={() => onNavigate('solar-system')}
                  className="flex items-center gap-1.5 text-slate-300 hover:text-slate-100 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>3D Solar System &amp; Earth</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
              <div className="bg-[#050911] border border-slate-800/70 rounded px-3 py-2.5">
                <div className="text-[10px] text-slate-500 font-mono-tabular">SUN</div>
                <div className={`font-medium mt-0.5 ${sunUp ? 'text-amber-300' : 'text-slate-300'}`}>
                  {sunUp ? 'Above horizon' : 'Below horizon'}
                </div>
              </div>
              <div className="bg-[#050911] border border-slate-800/70 rounded px-3 py-2.5">
                <div className="text-[10px] text-slate-500 font-mono-tabular">MOON</div>
                <div className={`font-medium mt-0.5 ${moonUp ? 'text-sky-300' : 'text-slate-300'}`}>
                  {moonUp ? 'Above horizon' : 'Below horizon'}
                </div>
              </div>
              <div className="bg-[#050911] border border-slate-800/70 rounded px-3 py-2.5">
                <div className="text-[10px] text-slate-500 font-mono-tabular">MOON PHASE</div>
                <div className="font-medium text-slate-200 mt-0.5 truncate">
                  {skySummary.moonSky.phaseName}
                </div>
              </div>
              <div className="bg-[#050911] border border-slate-800/70 rounded px-3 py-2.5">
                <div className="flex items-center gap-1 text-[10px] text-slate-500 font-mono-tabular">
                  <Sunrise className="w-3 h-3 text-amber-400/80" />
                  <span>NEXT SUNRISE</span>
                </div>
                <div className="font-mono-tabular text-slate-200 mt-0.5">
                  {formatLocalTime24(skySummary.nextSun.nextSunriseUTC, tz)}
                </div>
              </div>
              <div className="bg-[#050911] border border-slate-800/70 rounded px-3 py-2.5">
                <div className="flex items-center gap-1 text-[10px] text-slate-500 font-mono-tabular">
                  <Sunset className="w-3 h-3 text-orange-400/80" />
                  <span>NEXT SUNSET</span>
                </div>
                <div className="font-mono-tabular text-slate-200 mt-0.5">
                  {formatLocalTime24(skySummary.nextSun.nextSunsetUTC, tz)}
                </div>
              </div>
              <div className="bg-[#050911] border border-slate-800/70 rounded px-3 py-2.5">
                <div className="text-[10px] text-slate-500 font-mono-tabular">NEXT MOONRISE</div>
                <div className="font-mono-tabular text-slate-200 mt-0.5">
                  {formatLocalTime24(skySummary.moonSky.nextMoonriseUTC, tz)}
                </div>
              </div>
              <div className="bg-[#050911] border border-slate-800/70 rounded px-3 py-2.5">
                <div className="text-[10px] text-slate-500 font-mono-tabular">NEXT MOONSET</div>
                <div className="font-mono-tabular text-slate-200 mt-0.5">
                  {formatLocalTime24(skySummary.moonSky.nextMoonsetUTC, tz)}
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
