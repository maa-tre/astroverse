import { useMemo, useState } from 'react';
import { Compass, Globe } from 'lucide-react';
import type { ObserverLocation } from '../app/types';
import { PRESET_LOCATIONS } from '../app/constants';
import { computeObserverSky } from '../astronomy/ObserverMath';
import { formatDurationHM, formatHMS, formatLocalTime } from '../astronomy/JulianDate';

interface ObserverViewProps {
  date: Date;
  observer: ObserverLocation;
  standOnEarthMode: boolean;
  tiltOverrideDeg: number | null;
  onChangeObserver: (loc: ObserverLocation) => void;
  onToggleStandOnEarth: (on: boolean) => void;
  onClose: () => void;
}

export function ObserverView({
  date,
  observer,
  standOnEarthMode,
  tiltOverrideDeg,
  onChangeObserver,
  onToggleStandOnEarth,
}: ObserverViewProps) {
  const [search, setSearch] = useState('');
  const sky = useMemo(
    () => computeObserverSky(date, observer, tiltOverrideDeg),
    [date, observer, tiltOverrideDeg]
  );

  const filteredCities = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return PRESET_LOCATIONS;
    return PRESET_LOCATIONS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.country && c.country.toLowerCase().includes(q))
    );
  }, [search]);

  const fmtOptTime = (d: Date | null) =>
    d ? formatLocalTime(d, observer.timeZoneOffsetHours).slice(11, 19) : '—';

  return (
    <div className="space-y-2.5">
      {/* Stand on Earth vs Space View Toggle */}
      <div className="grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => onToggleStandOnEarth(false)}
          className={`h-8 flex items-center justify-center gap-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
            !standOnEarthMode
              ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
              : 'text-slate-300 border-slate-700/60 hover:bg-slate-800'
          }`}
        >
          <Globe className="w-3 h-3" />
          <span>Globe View</span>
        </button>
        <button
          type="button"
          onClick={() => onToggleStandOnEarth(true)}
          className={`h-8 flex items-center justify-center gap-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
            standOnEarthMode
              ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
              : 'text-slate-300 border-slate-700/60 hover:bg-slate-800'
          }`}
        >
          <Compass className="w-3 h-3" />
          <span>Stand on Earth</span>
        </button>
      </div>

      {/* Live Sky Metrics */}
        <section className="p-2 rounded-md bg-slate-900/60 border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-100 truncate">{observer.name}</span>
            <span className="text-[9.5px] text-amber-300">{sky.twilightStage}</span>
          </div>

          {sky.polarState !== 'normal' && (
            <div className="px-2 py-1 rounded bg-sky-500/15 border border-sky-400/40 text-[10px] text-sky-200">
              {sky.polarState === 'polar-day'
                ? 'Polar Day (Midnight Sun) — Sun remains above the horizon.'
                : 'Polar Night — Sun remains below the horizon all day.'}
            </div>
          )}

          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 pt-1 text-[10.5px]">
            <div className="text-slate-400">Elevation</div>
            <div className="font-mono-tabular text-right text-slate-100">
              {sky.altitudeDeg.toFixed(2)}°
            </div>
            <div className="text-slate-400">Azimuth</div>
            <div className="font-mono-tabular text-right text-slate-100">
              {sky.azimuthDeg.toFixed(1)}°
            </div>
            <div className="text-slate-400">Solar Noon Alt</div>
            <div className="font-mono-tabular text-right text-amber-300">
              {sky.solarNoonAltitudeDeg.toFixed(1)}°
            </div>
            <div className="text-slate-400">Local Solar Time</div>
            <div className="font-mono-tabular text-right text-sky-300">
              {formatHMS(sky.localSolarTimeHours)}
            </div>
            <div className="text-slate-400">Daylight</div>
            <div className="font-mono-tabular text-right text-slate-100">
              {formatDurationHM(sky.daylightHours)}
            </div>
            <div className="text-slate-400">Sunrise / Sunset</div>
            <div className="font-mono-tabular text-right text-slate-200">
              {sky.polarState !== 'normal'
                ? sky.polarState === 'polar-day'
                  ? 'No set'
                  : 'No rise'
                : `${fmtOptTime(sky.sunriseUTC).slice(0, 5)} / ${fmtOptTime(sky.sunsetUTC).slice(0, 5)}`}
            </div>
            <div className="text-slate-400">Civil Twilight</div>
            <div className="font-mono-tabular text-right text-slate-300">
              {fmtOptTime(sky.civilDawnUTC).slice(0, 5)} / {fmtOptTime(sky.civilDuskUTC).slice(0, 5)}
            </div>
            <div className="text-slate-400">Nautical Twi.</div>
            <div className="font-mono-tabular text-right text-slate-300">
              {fmtOptTime(sky.nauticalDawnUTC).slice(0, 5)} / {fmtOptTime(sky.nauticalDuskUTC).slice(0, 5)}
            </div>
            <div className="text-slate-400">Astro Twi.</div>
            <div className="font-mono-tabular text-right text-slate-300">
              {fmtOptTime(sky.astroDawnUTC).slice(0, 5)} / {fmtOptTime(sky.astroDuskUTC).slice(0, 5)}
            </div>
          </div>
        </section>

        {/* Manual Lat/Lon/Elevation/TZ */}
        <section className="space-y-1.5 pt-2 border-t border-slate-800/80">
          <h3 className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
            Coordinates (or click Earth globe)
          </h3>
          <div className="grid grid-cols-2 gap-1.5">
            <label className="text-[9.5px] text-slate-400">
              Latitude (°)
              <input
                type="number"
                step="0.1"
                min={-89.9}
                max={89.9}
                value={Number(observer.latDeg.toFixed(2))}
                onChange={(e) => {
                  const v = Math.max(-89.9, Math.min(89.9, Number(e.target.value) || 0));
                  onChangeObserver({ ...observer, name: 'Custom Location', latDeg: v });
                }}
                className="mt-0.5 w-full px-2 py-1 rounded text-[11px] font-mono-tabular bg-slate-900 text-slate-100 border border-slate-700/60"
              />
            </label>
            <label className="text-[9.5px] text-slate-400">
              Longitude (°)
              <input
                type="number"
                step="0.1"
                min={-180}
                max={180}
                value={Number(observer.lonDeg.toFixed(2))}
                onChange={(e) => {
                  const v = Math.max(-180, Math.min(180, Number(e.target.value) || 0));
                  onChangeObserver({ ...observer, name: 'Custom Location', lonDeg: v });
                }}
                className="mt-0.5 w-full px-2 py-1 rounded text-[11px] font-mono-tabular bg-slate-900 text-slate-100 border border-slate-700/60"
              />
            </label>
            <label className="text-[9.5px] text-slate-400">
              Elevation (m)
              <input
                type="number"
                step="10"
                min={0}
                max={9000}
                value={observer.elevationM}
                onChange={(e) =>
                  onChangeObserver({ ...observer, elevationM: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-0.5 w-full px-2 py-1 rounded text-[11px] font-mono-tabular bg-slate-900 text-slate-100 border border-slate-700/60"
              />
            </label>
            <label className="text-[9.5px] text-slate-400">
              UTC Offset (h)
              <input
                type="number"
                step="0.5"
                min={-12}
                max={14}
                value={observer.timeZoneOffsetHours}
                onChange={(e) =>
                  onChangeObserver({
                    ...observer,
                    timeZoneOffsetHours: Math.max(-12, Math.min(14, Number(e.target.value) || 0)),
                  })
                }
                className="mt-0.5 w-full px-2 py-1 rounded text-[11px] font-mono-tabular bg-slate-900 text-slate-100 border border-slate-700/60"
              />
            </label>
          </div>
        </section>

        {/* Preset Locations & Search */}
        <section className="space-y-1.5 pt-2 border-t border-slate-800/80">
          <input
            type="text"
            placeholder="Filter preset locations..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-2 py-1 rounded text-[11px] bg-slate-900 text-slate-100 border border-slate-700/60 placeholder:text-slate-500"
          />
          <div className="space-y-0.5 max-h-36 overflow-y-auto obs-scroll pr-0.5">
            {filteredCities.map((c) => {
              const active = observer.name === c.name;
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => onChangeObserver(c)}
                  className={`w-full flex items-center justify-between px-2 py-1 rounded text-[10.5px] cursor-pointer text-left transition-colors ${
                    active
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-400/45'
                      : 'text-slate-300 border border-transparent hover:bg-slate-800/60'
                  }`}
                >
                  <span className="truncate">{c.name}</span>
                  <span className="font-mono-tabular text-[9.5px] text-slate-400 shrink-0 ml-1.5">
                    {c.latDeg.toFixed(1)}°, {c.lonDeg.toFixed(1)}°
                  </span>
                </button>
              );
            })}
          </div>
        </section>
    </div>
  );
}
