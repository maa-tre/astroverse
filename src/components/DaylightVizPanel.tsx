import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Compass,
  Eye,
  Globe,
  Minus,
  Play,
  RotateCcw,
  Square,
  Sun,
} from 'lucide-react';
import type {
  AnnualEvent,
  CameraPreset,
  DaylightVizSettings,
  ExperimentOverrides,
  HemisphereTrend,
  LayerToggles,
  ObserverLocation,
} from '../app/types';
import { DAY_MS } from '../app/constants';
import { computeHemisphericDaylightStats } from '../astronomy/ObserverMath';
import { computeSolarIllumination } from '../astronomy/SolarPosition';
import { formatDurationHM } from '../astronomy/JulianDate';
import { LatitudeDaylightGraphs } from './LatitudeDaylightGraphs';

interface DaylightVizPanelProps {
  date: Date;
  observer: ObserverLocation;
  events: AnnualEvent[];
  layers: LayerToggles;
  overrides: ExperimentOverrides;
  daylightViz: DaylightVizSettings;
  onUpdateDaylightViz: (updater: (prev: DaylightVizSettings) => DaylightVizSettings) => void;
  onToggleLayer: (k: Exclude<keyof LayerToggles, 'cloudOpacity'>) => void;
  onUpdateOverrides: (next: ExperimentOverrides) => void;
  onApplyPreset: (preset: CameraPreset) => void;
  onSetDate: (d: Date) => void;
  onStepMs: (ms: number) => void;
  onReturnToLive: () => void;
  onToggleWatchMove: () => void;
}

function TrendBadge({
  trend,
  rateMinPerDay,
}: {
  trend: HemisphereTrend;
  rateMinPerDay: number;
}) {
  if (trend === 'turning-point') {
    return (
      <span className="inline-flex items-center gap-0.5 text-[9.5px] font-mono-tabular text-amber-300">
        <Minus className="w-2.5 h-2.5" />
        <span>Turning pt</span>
      </span>
    );
  }
  const inc = trend === 'increasing';
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[9.5px] font-mono-tabular ${
        inc ? 'text-emerald-300' : 'text-sky-300'
      }`}
    >
      {inc ? <ArrowUpRight className="w-2.5 h-2.5" /> : <ArrowDownRight className="w-2.5 h-2.5" />}
      <span>
        {inc ? 'Increasing' : 'Decreasing'} ({rateMinPerDay >= 0 ? '+' : ''}
        {rateMinPerDay.toFixed(1)}m/d)
      </span>
    </span>
  );
}

const CAMERA_SHORTCUTS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'earth-tilt-side', label: 'Tilt Side' },
  { id: 'earth-day-side', label: 'Daylit' },
  { id: 'earth-night-side', label: 'Night' },
  { id: 'earth-north-pole', label: 'N. Pole' },
  { id: 'earth-south-pole', label: 'S. Pole' },
  { id: 'earth-focus', label: '3/4 View' },
];

export function DaylightVizPanel({
  date,
  observer,
  events,
  layers,
  overrides,
  daylightViz,
  onUpdateDaylightViz,
  onToggleLayer,
  onUpdateOverrides,
  onApplyPreset,
  onSetDate,
  onStepMs,
  onReturnToLive,
  onToggleWatchMove,
}: DaylightVizPanelProps) {
  const [tab, setTab] = useState<'controls' | 'graphs'>('controls');

  const stats = useMemo(
    () => computeHemisphericDaylightStats(date, overrides.axialTiltDeg),
    [date, overrides.axialTiltDeg]
  );

  const solar = useMemo(
    () => computeSolarIllumination(date, overrides),
    [date, overrides]
  );

  const seasonalEvents = useMemo(
    () => events.filter((e) => e.type === 'equinox' || e.type === 'solstice'),
    [events]
  );

  const northDayPct = (stats.northAvgHours / 24) * 100;
  const southDayPct = (stats.southAvgHours / 24) * 100;

  return (
    <div className="space-y-2.5">
      {/* Sub-navigation Tabs: Overview & Controls | Latitude & Annual Graphs */}
      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#060a11] border border-slate-800/80">
        <button
          type="button"
          onClick={() => setTab('controls')}
          className={`h-6 rounded text-[10.5px] font-medium cursor-pointer transition-colors ${
            tab === 'controls'
              ? 'bg-sky-500/20 text-sky-200'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Hemispheres &amp; View
        </button>
        <button
          type="button"
          onClick={() => setTab('graphs')}
          className={`h-6 rounded text-[10.5px] font-medium cursor-pointer transition-colors ${
            tab === 'graphs'
              ? 'bg-sky-500/20 text-sky-200'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Latitude &amp; Year Graphs
        </button>
      </div>

      {tab === 'graphs' ? (
        <LatitudeDaylightGraphs
          date={date}
          year={date.getUTCFullYear()}
          observer={observer}
          events={events}
          effectiveObliquityDeg={stats.effectiveObliquityDeg}
          tiltOverrideDeg={overrides.axialTiltDeg}
          highlightedLatDeg={daylightViz.highlightedLatDeg}
          onSelectLatitude={(lat) =>
            onUpdateDaylightViz((prev) => ({ ...prev, highlightedLatDeg: lat }))
          }
          onJumpToDate={(d) => onSetDate(d)}
        />
      ) : (
        <div className="space-y-2.5">
          {/* Primary Action: Watch Daylight Move Across Earth + Show Daylight Distribution */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onToggleWatchMove}
              className={`h-7 px-2 rounded-md border text-[10.5px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                daylightViz.watchMoveActive
                  ? 'bg-amber-500/20 border-amber-400/55 text-amber-200'
                  : 'bg-[#0b1322] border-slate-700/75 text-slate-200 hover:border-amber-400/50'
              }`}
            >
              {daylightViz.watchMoveActive ? (
                <>
                  <Square className="w-2.5 h-2.5 fill-current" />
                  <span className="truncate">Stop Sweep</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current text-amber-300" />
                  <span className="truncate">Watch Move</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateDaylightViz((prev) => ({
                  ...prev,
                  daylightOverlay: !prev.daylightOverlay,
                }))
              }
              className={`h-7 px-2 rounded-md border text-[10.5px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                daylightViz.daylightOverlay
                  ? 'bg-sky-500/20 border-sky-400/55 text-sky-200'
                  : 'bg-[#0b1322] border-slate-700/75 text-slate-200 hover:border-sky-400/50'
              }`}
            >
              <Globe className="w-3 h-3 shrink-0" />
              <span className="truncate">Distribution Map</span>
            </button>
          </div>

          {/* Hemispheric Daylight Comparison */}
          <section className="p-2 rounded-lg bg-[#080f1b] border border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Hemispheric Daylight Comparison
              </span>
              <span className="text-[9.5px] font-mono-tabular text-amber-300">
                δ {stats.solarDeclinationDeg >= 0 ? '+' : ''}
                {stats.solarDeclinationDeg.toFixed(2)}°
              </span>
            </div>

            {/* Area-Weighted Average Daily Daylight */}
            <div className="grid grid-cols-2 gap-1.5">
              <div className="p-1.5 rounded bg-[#050911] border border-slate-800/80 space-y-1">
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-[9.5px] font-medium text-sky-300">Northern</span>
                  <span className="font-mono-tabular text-[12px] font-semibold text-slate-100">
                    {formatDurationHM(stats.northAvgHours)}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full overflow-hidden bg-slate-800 flex">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-sky-400 transition-all duration-150"
                    style={{ width: `${northDayPct}%` }}
                  />
                </div>
                <TrendBadge trend={stats.northTrend} rateMinPerDay={stats.northRateMinPerDay} />
              </div>

              <div className="p-1.5 rounded bg-[#050911] border border-slate-800/80 space-y-1">
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-[9.5px] font-medium text-amber-300">Southern</span>
                  <span className="font-mono-tabular text-[12px] font-semibold text-slate-100">
                    {formatDurationHM(stats.southAvgHours)}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full overflow-hidden bg-slate-800 flex">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-sky-400 transition-all duration-150"
                    style={{ width: `${southDayPct}%` }}
                  />
                </div>
                <TrendBadge trend={stats.southTrend} rateMinPerDay={stats.southRateMinPerDay} />
              </div>
            </div>

            {/* Clearly separated Instantaneous Sunlit Surface % + Polar Day/Night Status */}
            <div className="pt-1.5 border-t border-slate-800/70 space-y-1 text-[9.5px] font-mono-tabular">
              <div className="flex items-center justify-between gap-2 text-slate-300">
                <span className="text-slate-400">Instant Sunlit Surface (0°)</span>
                <span>
                  N <strong className="text-sky-200">{stats.northSunlitPctGeom.toFixed(1)}%</strong>
                  <span className="text-slate-600 mx-1">·</span>
                  S <strong className="text-amber-200">{stats.southSunlitPctGeom.toFixed(1)}%</strong>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-slate-300">
                <span className="text-slate-400">Polar Cap Boundary</span>
                <span>
                  ±{stats.polarCircleLatDeg.toFixed(1)}°
                  <span className="text-slate-600 mx-1">·</span>
                  <span className="text-slate-200">
                    N:{' '}
                    {stats.northPolarStatus === 'polar-day'
                      ? '24h Day'
                      : stats.northPolarStatus === 'polar-night'
                        ? '0h Night'
                        : 'Eq'}{' '}
                    / S:{' '}
                    {stats.southPolarStatus === 'polar-day'
                      ? '24h Day'
                      : stats.southPolarStatus === 'polar-night'
                        ? '0h Night'
                        : 'Eq'}
                  </span>
                </span>
              </div>
            </div>
          </section>

          {/* Seasonal Event Presets & Stepping */}
          <section className="p-2 rounded-lg bg-[#080f1b] border border-slate-800/80 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <Calendar className="w-3 h-3 text-sky-400" />
                <span>Seasonal Events ({date.getUTCFullYear()})</span>
              </span>
              <button
                type="button"
                onClick={onReturnToLive}
                className="text-[9.5px] text-sky-300 hover:text-sky-200 flex items-center gap-0.5 cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Live</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1">
              {seasonalEvents.map((ev) => {
                const isSol = ev.type === 'solstice';
                const active = Math.abs(ev.date.getTime() - date.getTime()) < 18 * 3600_000;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSetDate(ev.date)}
                    className={`h-6 px-2 rounded border text-left text-[10px] font-medium truncate cursor-pointer transition-colors ${
                      active
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                        : isSol
                          ? 'bg-[#0c1424] border-slate-800 text-amber-200/90 hover:border-amber-400/40'
                          : 'bg-[#0c1424] border-slate-800 text-sky-200/90 hover:border-sky-400/40'
                    }`}
                  >
                    {ev.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-4 gap-1 pt-0.5">
              {[
                { label: '−1 mo', ms: -30 * DAY_MS },
                { label: '−1 d', ms: -DAY_MS },
                { label: '+1 d', ms: DAY_MS },
                { label: '+1 mo', ms: 30 * DAY_MS },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => onStepMs(s.ms)}
                  className="h-6 rounded bg-[#0c1424] border border-slate-800 hover:border-slate-600 text-[10px] font-mono-tabular text-slate-300 cursor-pointer transition-colors"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </section>

          {/* Subsolar Point Live Telemetry */}
          <section className="px-2 py-1.5 rounded-lg bg-[#080f1b] border border-slate-800/80 space-y-1 text-[10px]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 font-medium text-amber-200">
                <Sun className="w-3 h-3 text-amber-300" />
                <span>Subsolar Point</span>
              </span>
              <span className="font-mono-tabular text-slate-100">
                {Math.abs(solar.subsolarLatDeg).toFixed(2)}°
                {solar.subsolarLatDeg >= 0 ? 'N' : 'S'},{' '}
                {Math.abs(solar.subsolarLonDeg).toFixed(2)}°
                {solar.subsolarLonDeg >= 0 ? 'E' : 'W'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[9.5px] font-mono-tabular text-slate-400">
              <span>{solar.activeSeasonNorthern}</span>
              <span>{date.toISOString().slice(11, 19)} UTC</span>
            </div>
          </section>

          {/* Camera Focus Presets */}
          <section className="space-y-1">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <Compass className="w-3 h-3 text-sky-400" />
              <span>Globe Camera Presets</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {CAMERA_SHORTCUTS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onApplyPreset(p.id)}
                  className="h-6 px-1.5 rounded bg-[#0c1320] border border-slate-800 hover:border-sky-400/50 text-[10px] text-slate-200 truncate cursor-pointer transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </section>

          {/* Illumination & Reference Overlay Toggles */}
          <section className="pt-1.5 border-t border-slate-800/80 space-y-1">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <Eye className="w-3 h-3 text-sky-400" />
              <span>Illumination &amp; Reference Layers</span>
            </div>
            <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10.5px]">
              {[
                {
                  label: 'Terminator Line',
                  checked: layers.terminatorHighlight,
                  toggle: () => onToggleLayer('terminatorHighlight'),
                },
                {
                  label: 'Twilight Bands',
                  checked: daylightViz.twilightBands,
                  toggle: () =>
                    onUpdateDaylightViz((p) => ({ ...p, twilightBands: !p.twilightBands })),
                },
                {
                  label: 'Polar Regions',
                  checked: daylightViz.polarShading,
                  toggle: () =>
                    onUpdateDaylightViz((p) => ({ ...p, polarShading: !p.polarShading })),
                },
                {
                  label: 'Subsolar Marker',
                  checked: layers.subsolarMarker,
                  toggle: () => onToggleLayer('subsolarMarker'),
                },
                {
                  label: 'Subsolar Parallel',
                  checked: daylightViz.subsolarLatLine,
                  toggle: () =>
                    onUpdateDaylightViz((p) => ({ ...p, subsolarLatLine: !p.subsolarLatLine })),
                },
                {
                  label: 'Axial Tilt & Poles',
                  checked: layers.axialTiltGizmo,
                  toggle: () => onToggleLayer('axialTiltGizmo'),
                },
                {
                  label: 'Ecliptic Plane',
                  checked: layers.eclipticPlane,
                  toggle: () => onToggleLayer('eclipticPlane'),
                },
                {
                  label: 'Sunlight Rays',
                  checked: layers.sunRay,
                  toggle: () => onToggleLayer('sunRay'),
                },
                {
                  label: 'Equator & Tropics',
                  checked: layers.equator && layers.tropics,
                  toggle: () => {
                    const next = !(layers.equator && layers.tropics);
                    if (layers.equator !== next) onToggleLayer('equator');
                    if (layers.tropics !== next) onToggleLayer('tropics');
                  },
                },
                {
                  label: 'Polar Circles',
                  checked: layers.polarCircles,
                  toggle: () => onToggleLayer('polarCircles'),
                },
                {
                  label: 'Clouds',
                  checked: layers.clouds,
                  toggle: () => onToggleLayer('clouds'),
                },
                {
                  label: 'City Lights',
                  checked: layers.cityLights,
                  toggle: () => onToggleLayer('cityLights'),
                },
              ].map((item) => (
                <label
                  key={item.label}
                  className="min-h-[24px] flex items-center justify-between gap-1.5 px-1 rounded hover:bg-slate-800/40 text-slate-300 cursor-pointer"
                >
                  <span className="truncate">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={item.toggle}
                    className="w-3 h-3 accent-sky-400 cursor-pointer shrink-0"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Compact Axial Tilt Explorer */}
          <section className="pt-1.5 border-t border-slate-800/80 space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-400">Axial Tilt (Obliquity)</span>
              <div className="flex items-center gap-1.5 font-mono-tabular">
                <span className="text-amber-300">{stats.effectiveObliquityDeg.toFixed(2)}°</span>
                {overrides.axialTiltDeg !== null && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOverrides({
                        ...overrides,
                        active:
                          overrides.rotationRateMultiplier !== 1 ||
                          overrides.forceCircularOrbit ||
                          overrides.exaggeratePrecession,
                        label: null,
                        axialTiltDeg: null,
                      })
                    }
                    className="text-[9px] text-sky-300 hover:underline cursor-pointer"
                  >
                    Reset 23.4°
                  </button>
                )}
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={65}
              step={0.5}
              value={stats.effectiveObliquityDeg}
              aria-label="Axial tilt angle degrees"
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdateOverrides({
                  ...overrides,
                  active: true,
                  label: `Custom Tilt ${v.toFixed(1)}°`,
                  axialTiltDeg: v,
                });
              }}
              className="obs-slider obs-slider-amber"
            />
          </section>
        </div>
      )}
    </div>
  );
}
