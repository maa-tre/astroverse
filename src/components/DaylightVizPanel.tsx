import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Compass, Crosshair, Eye, Layers, MapPin, RotateCcw, Sun } from 'lucide-react';
import type {
  AnnualEvent,
  DaylightCameraMode,
  DaylightTemporalMode,
  DaylightVizSettings,
  ExperimentOverrides,
  LayerToggles,
  ObserverLocation,
} from '../app/types';
import { computeSurfaceIncidence } from '../astronomy/SurfaceIncidence';
import { LatitudeDaylightGraphs } from './LatitudeDaylightGraphs';

interface DaylightVizPanelProps {
  date: Date;
  observer: ObserverLocation;
  savedLocation: ObserverLocation | null;
  events: AnnualEvent[];
  layers: LayerToggles;
  overrides: ExperimentOverrides;
  daylightViz: DaylightVizSettings;
  onUpdateDaylightViz: (updater: (prev: DaylightVizSettings) => DaylightVizSettings) => void;
  onSelectCameraMode: (mode: DaylightCameraMode) => void;
  onSelectTemporalMode: (mode: DaylightTemporalMode) => void;
  onSelectCoordinates: (latDeg: number, lonDeg: number, label?: string) => void;
  onToggleLayer: (k: Exclude<keyof LayerToggles, 'cloudOpacity'>) => void;
  onUpdateOverrides: (next: ExperimentOverrides) => void;
  onSetDate: (d: Date) => void;
}

const CAMERA_MODES: Array<{ id: DaylightCameraMode; label: string; desc: string }> = [
  { id: 'side-on', label: 'Side-On Sunlight', desc: '90° perpendicular to incoming sunlight' },
  { id: 'sun-facing', label: 'Sun-Facing View', desc: 'Looking along sunlight at illuminated globe' },
  { id: 'orbital-free', label: 'Orbital Observer', desc: 'Inertial frame · free 3D rotation' },
];

const BENCHMARK_LOCATIONS: Array<{ label: string; lat: number; lon: number }> = [
  { label: 'Equator (0°)', lat: 0, lon: 0 },
  { label: 'Cancer (23.4°N)', lat: 23.44, lon: 0 },
  { label: 'Mid-Lat (45°N)', lat: 45, lon: 0 },
  { label: 'Arctic (66.6°N)', lat: 66.56, lon: 0 },
  { label: 'Capricorn (23.4°S)', lat: -23.44, lon: 0 },
];

export function DaylightVizPanel({
  date,
  observer,
  savedLocation,
  events,
  layers,
  overrides,
  daylightViz,
  onUpdateDaylightViz,
  onSelectCameraMode,
  onSelectTemporalMode,
  onSelectCoordinates,
  onToggleLayer,
  onUpdateOverrides,
  onSetDate,
}: DaylightVizPanelProps) {
  const inc = useMemo(
    () => computeSurfaceIncidence(date, observer, overrides),
    [date, observer, overrides]
  );

  const [latInput, setLatInput] = useState(() => observer.latDeg.toFixed(2));
  const [lonInput, setLonInput] = useState(() => observer.lonDeg.toFixed(2));

  useEffect(() => {
    setLatInput(observer.latDeg.toFixed(2));
    setLonInput(observer.lonDeg.toFixed(2));
  }, [observer.latDeg, observer.lonDeg]);

  const handleApplyCoords = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number.parseFloat(latInput);
    const lon = Number.parseFloat(lonInput);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const clampedLat = Math.max(-90, Math.min(90, lat));
    const normalizedLon = ((((lon + 180) % 360) + 360) % 360) - 180;
    onSelectCoordinates(clampedLat, normalizedLon);
  };

  return (
    <div className="space-y-3 text-[11px]">
      {/* Temporal Mode Selector */}
      <section className="space-y-1">
        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <Sun className="w-3 h-3 text-amber-300" />
          <span>Temporal Observation Mode</span>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onSelectTemporalMode('daily')}
            className={`px-2 py-1.5 rounded-md border text-left cursor-pointer transition-colors ${
              daylightViz.temporalMode === 'daily'
                ? 'bg-sky-500/15 border-sky-400/50 text-sky-100'
                : 'bg-[#080f1b] border-slate-800/80 text-slate-300 hover:border-slate-600'
            }`}
          >
            <div className="text-[10.5px] font-medium">Daily Rotation</div>
            <div className="text-[9px] text-slate-400 mt-0.5">24h spin vs. Sun</div>
          </button>
          <button
            type="button"
            onClick={() => onSelectTemporalMode('annual-seasonal')}
            className={`px-2 py-1.5 rounded-md border text-left cursor-pointer transition-colors ${
              daylightViz.temporalMode === 'annual-seasonal'
                ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
                : 'bg-[#080f1b] border-slate-800/80 text-slate-300 hover:border-slate-600'
            }`}
          >
            <div className="text-[10.5px] font-medium">Annual Seasonal</div>
            <div className="text-[9px] text-slate-400 mt-0.5">Locked to Solar Noon</div>
          </button>
        </div>
      </section>

      {/* Selectable Surface Point (Manual Lat/Lon + Saved Observer + Benchmarks) */}
      <section className="p-2 rounded-lg bg-[#080f1b] border border-slate-800/80 space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
            <MapPin className="w-3 h-3" />
            <span>Surface Location</span>
          </div>
          {savedLocation && (
            <button
              type="button"
              onClick={() =>
                onSelectCoordinates(
                  savedLocation.latDeg,
                  savedLocation.lonDeg,
                  savedLocation.name
                )
              }
              className="text-[9.5px] text-sky-300 hover:underline cursor-pointer"
            >
              Use {savedLocation.name}
            </button>
          )}
        </div>
        <div className="text-[9.5px] text-slate-400">
          Click anywhere on Earth, or enter geodetic coordinates:
        </div>
        <form onSubmit={handleApplyCoords} className="grid grid-cols-[1fr_1fr_auto] gap-1 items-end">
          <label className="space-y-0.5">
            <span className="text-[9px] text-slate-400">Lat (°)</span>
            <input
              type="number"
              step="0.01"
              min={-90}
              max={90}
              value={latInput}
              onChange={(e) => setLatInput(e.target.value)}
              className="w-full h-6 px-1.5 rounded bg-[#0d1421] border border-slate-700/75 text-[10.5px] font-mono-tabular text-slate-100"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[9px] text-slate-400">Lon (°)</span>
            <input
              type="number"
              step="0.01"
              min={-180}
              max={180}
              value={lonInput}
              onChange={(e) => setLonInput(e.target.value)}
              className="w-full h-6 px-1.5 rounded bg-[#0d1421] border border-slate-700/75 text-[10.5px] font-mono-tabular text-slate-100"
            />
          </label>
          <button
            type="submit"
            className="h-6 px-2 rounded bg-sky-500/20 border border-sky-400/50 text-sky-200 text-[10px] font-medium hover:bg-sky-500/30 cursor-pointer"
          >
            Set
          </button>
        </form>
        <div className="flex flex-wrap gap-1 pt-0.5">
          {BENCHMARK_LOCATIONS.map((b) => (
            <button
              key={b.label}
              type="button"
              onClick={() => onSelectCoordinates(b.lat, b.lon, b.label)}
              className="px-1.5 py-0.5 rounded bg-[#0d1421] border border-slate-700/70 hover:border-sky-400/50 text-[9.5px] text-slate-300 cursor-pointer"
            >
              {b.label}
            </button>
          ))}
        </div>
      </section>

      {/* WGS84 Ellipsoid & Surface Normal Geometry */}
      <section className="p-2 rounded-lg bg-[#080f1b] border border-slate-800/80 space-y-1">
        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-300 mb-0.5">
          <Crosshair className="w-3 h-3" />
          <span>WGS84 Geodetic Normal</span>
        </div>
        <div className="flex justify-between py-0.5 border-b border-slate-800/60">
          <span className="text-slate-400">Geodetic Latitude</span>
          <span className="font-mono-tabular text-slate-100">
            {inc.wgs84.geodeticLatDeg.toFixed(4)}°
          </span>
        </div>
        <div className="flex justify-between py-0.5 border-b border-slate-800/60">
          <span className="text-slate-400">Geocentric Latitude</span>
          <span className="font-mono-tabular text-slate-200">
            {inc.wgs84.geocentricLatDeg.toFixed(4)}°
          </span>
        </div>
        <div className="flex justify-between py-0.5 border-b border-slate-800/60">
          <span className="text-slate-400">Normal Deflection (φ − φc)</span>
          <span className="font-mono-tabular text-sky-200">
            {inc.wgs84.normalDeflectionDeg.toFixed(4)}°
          </span>
        </div>
        <div className="flex justify-between py-0.5 border-b border-slate-800/60">
          <span className="text-slate-400">Normal n (ECEF)</span>
          <span className="font-mono-tabular text-[10px] text-slate-200">
            ({inc.wgs84.normalLocal.x.toFixed(3)}, {(-inc.wgs84.normalLocal.z).toFixed(3)},{' '}
            {inc.wgs84.normalLocal.y.toFixed(3)})
          </span>
        </div>
        <div className="flex justify-between py-0.5 border-b border-slate-800/60">
          <span className="text-slate-400">Normal n (World)</span>
          <span className="font-mono-tabular text-[10px] text-slate-200">
            ({inc.normalWorld.x.toFixed(3)}, {inc.normalWorld.y.toFixed(3)},{' '}
            {inc.normalWorld.z.toFixed(3)})
          </span>
        </div>
        <div className="flex justify-between py-0.5">
          <span className="text-slate-400">Sun Azimuth / Local Solar Time</span>
          <span className="font-mono-tabular text-slate-200">
            {inc.solarAzimuthDeg.toFixed(1)}° ·{' '}
            {String(Math.floor(inc.localSolarTimeHours)).padStart(2, '0')}:
            {String(Math.floor((inc.localSolarTimeHours % 1) * 60)).padStart(2, '0')}
          </span>
        </div>
      </section>

      {/* Camera Mode Selection */}
      <section className="space-y-1">
        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <Compass className="w-3 h-3 text-sky-400" />
          <span>Spacecraft Viewing Angle</span>
        </div>
        <div className="space-y-1">
          {CAMERA_MODES.map((m) => {
            const active = !daylightViz.comparisonMode && daylightViz.cameraMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectCameraMode(m.id)}
                className={`w-full text-left px-2 py-1.5 rounded-md border cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-100'
                    : 'bg-[#080f1b] border-slate-800/80 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="text-[10.5px] font-medium leading-tight">{m.label}</div>
                <div className="text-[9.5px] text-slate-400 leading-tight mt-0.5">{m.desc}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Physical Geometry & Surface Layers */}
      <section className="pt-1 border-t border-slate-800/80 space-y-1.5">
        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <Eye className="w-3 h-3 text-sky-400" />
          <span>3D Geometry &amp; Overlays</span>
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10.5px]">
          {[
            {
              label: 'Incidence Map',
              checked: daylightViz.incidenceMap,
              toggle: () =>
                onUpdateDaylightViz((p) => ({ ...p, incidenceMap: !p.incidenceMap })),
            },
            {
              label: 'Parallel Sun Rays',
              checked: daylightViz.parallelRays,
              toggle: () =>
                onUpdateDaylightViz((p) => ({ ...p, parallelRays: !p.parallelRays })),
            },
            {
              label: 'Axial Tilt & Poles',
              checked: layers.axialTiltGizmo,
              toggle: () => onToggleLayer('axialTiltGizmo'),
            },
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
              label: 'Subsolar Marker',
              checked: layers.subsolarMarker,
              toggle: () => onToggleLayer('subsolarMarker'),
            },
            {
              label: 'Tropics & Circles',
              checked: layers.tropics && layers.polarCircles,
              toggle: () => {
                const next = !(layers.tropics && layers.polarCircles);
                if (layers.equator !== next) onToggleLayer('equator');
                if (layers.tropics !== next) onToggleLayer('tropics');
                if (layers.polarCircles !== next) onToggleLayer('polarCircles');
              },
            },
            {
              label: 'Clouds & Lights',
              checked: layers.clouds,
              toggle: () => onToggleLayer('clouds'),
            },
          ].map((item) => (
            <label
              key={item.label}
              className="min-h-[24px] flex items-center justify-between gap-1 px-1 rounded hover:bg-slate-800/40 text-slate-300 cursor-pointer"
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

      {/* Hypothetical Obliquity Explorer */}
      <section className="pt-1.5 border-t border-slate-800/80 space-y-1">
        <div className="flex items-center justify-between text-[10px]">
          <span className="flex items-center gap-1 text-slate-400">
            <Layers className="w-3 h-3 text-amber-300" />
            <span>Axial Tilt Experiment</span>
          </span>
          <div className="flex items-center gap-1.5 font-mono-tabular">
            <span className="text-amber-300">{inc.axialTiltDeg.toFixed(2)}°</span>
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
                className="text-[9px] text-sky-300 hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>23.4°</span>
              </button>
            )}
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={65}
          step={0.5}
          value={inc.axialTiltDeg}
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

      {/* Optional Progressive-Disclosure Latitude & Annual Charts */}
      <details className="obs-details pt-1.5 border-t border-slate-800/80">
        <summary className="py-1 flex items-center justify-between text-[10.5px] font-medium text-slate-300 hover:text-slate-100 cursor-pointer">
          <span>Latitude &amp; Annual Daylight Curves</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </summary>
        <div className="pt-2">
          <LatitudeDaylightGraphs
            date={date}
            year={date.getUTCFullYear()}
            observer={observer}
            events={events}
            effectiveObliquityDeg={inc.axialTiltDeg}
            tiltOverrideDeg={overrides.axialTiltDeg}
            highlightedLatDeg={daylightViz.highlightedLatDeg}
            onSelectLatitude={(lat) =>
              onUpdateDaylightViz((prev) => ({ ...prev, highlightedLatDeg: lat }))
            }
            onJumpToDate={onSetDate}
          />
        </div>
      </details>
    </div>
  );
}
