import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { AnnualEvent } from '../app/types';
import { computeSolarIllumination } from '../astronomy/SolarPosition';
import { computeDaylightHoursAnalytic } from '../astronomy/ObserverMath';
import { formatDurationHM, formatUTC } from '../astronomy/JulianDate';

interface SeasonsViewProps {
  year: number;
  events: AnnualEvent[];
  activeDate: Date;
  tiltOverrideDeg: number | null;
  onJumpToEvent: (date: Date) => void;
  onClose: () => void;
}

/**
 * Clean geometric Earth cross-section SVG keeping the rotational axis identically
 * oriented at +23.44° (or overridden hypothetical tilt) across all 4 turning points!
 */
function SeasonDiagramSVG({
  declinationDeg,
  tiltDeg,
  sunFromLeft,
}: {
  declinationDeg: number;
  tiltDeg: number;
  sunFromLeft: boolean;
}) {
  const cx = 64;
  const cy = 54;
  const r = 30;
  // Tilted axis angle from vertical (tilts top toward right when sun is left on Dec Solstice!)
  // Wait: keep axis IDENTICALLY tilted right (+tiltDeg) in every panel; vary Sun direction!
  const axisRad = (tiltDeg * Math.PI) / 180;
  const ax = Math.sin(axisRad);
  const ay = -Math.cos(axisRad);
  const decRad = (declinationDeg * Math.PI) / 180;
  void decRad;

  // Sun ray shading direction: at June solstice sun comes from right (+X -> lights top N Pole),
  // at Dec solstice sun comes from left (-X -> lights bottom S Pole),
  // at Equinoxes sun comes perpendicular to tilt plane (face-on symmetric terminator).
  const isEquinox = Math.abs(declinationDeg) < 1;

  return (
    <svg viewBox="0 0 128 108" className="w-full h-20">
      <defs>
        <clipPath id={`clip-${Math.round(declinationDeg)}-${sunFromLeft ? 'l' : 'r'}`}>
          <circle cx={cx} cy={cy} r={r} />
        </clipPath>
      </defs>

      {/* Incoming sun rays */}
      {!isEquinox &&
        [-20, 0, 20].map((dy) => (
          <line
            key={dy}
            x1={sunFromLeft ? 4 : 124}
            y1={cy + dy}
            x2={sunFromLeft ? 28 : 100}
            y2={cy + dy}
            stroke="#f59e0b"
            strokeWidth="1.2"
            strokeOpacity="0.85"
          />
        ))}
      {isEquinox && (
        <text
          x={cx}
          y={12}
          textAnchor="middle"
          fontSize="8.5"
          fill="#f59e0b"
          fontFamily="IBM Plex Mono, monospace"
        >
          Sun perpendicular to axis
        </text>
      )}

      {/* Earth base (night side) */}
      <circle cx={cx} cy={cy} r={r} fill="#141e33" stroke="#475569" strokeWidth="1" />

      {/* Sunlit hemisphere */}
      <g clipPath={`url(#clip-${Math.round(declinationDeg)}-${sunFromLeft ? 'l' : 'r'})`}>
        {isEquinox ? (
          <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} fill="#2563eb" fillOpacity="0.6" />
        ) : sunFromLeft ? (
          <rect x={cx - r} y={cy - r} width={r} height={r * 2} fill="#3b82f6" fillOpacity="0.82" />
        ) : (
          <rect x={cx} y={cy - r} width={r} height={r * 2} fill="#3b82f6" fillOpacity="0.82" />
        )}

        {/* Equator tilted perpendicular to axis */}
        <line
          x1={cx - ay * r * 1.1}
          y1={cy + ax * r * 1.1}
          x2={cx + ay * r * 1.1}
          y2={cy - ax * r * 1.1}
          stroke="#38bdf8"
          strokeWidth="1.2"
          strokeDasharray="3 2"
        />
      </g>

      {/* Fixed ecliptic normal vertical dashed line */}
      <line
        x1={cx}
        y1={cy - r - 12}
        x2={cx}
        y2={cy + r + 12}
        stroke="#f59e0b"
        strokeWidth="0.9"
        strokeDasharray="2 3"
        strokeOpacity="0.6"
      />

      {/* Rotational axis kept CONSTANT in all 4 panels */}
      <line
        x1={cx - ax * (r + 14)}
        y1={cy - ay * (r + 14)}
        x2={cx + ax * (r + 14)}
        y2={cy + ay * (r + 14)}
        stroke="#f8fafc"
        strokeWidth="1.6"
      />
      <circle cx={cx + ax * (r + 14)} cy={cy + ay * (r + 14)} r="2.2" fill="#38bdf8" />
    </svg>
  );
}

const LAT_SAMPLE = [
  { label: 'North Pole', lat: 89.9 },
  { label: 'Arctic Circle (66.6°N)', lat: 66.56 },
  { label: 'London (51.5°N)', lat: 51.51 },
  { label: 'New York (40.7°N)', lat: 40.71 },
  { label: 'Tropic of Cancer (23.4°N)', lat: 23.44 },
  { label: 'Equator (0°)', lat: 0 },
  { label: 'Tropic of Capricorn (23.4°S)', lat: -23.44 },
  { label: 'Sydney (33.9°S)', lat: -33.87 },
  { label: 'Antarctic Circle (66.6°S)', lat: -66.56 },
  { label: 'South Pole', lat: -89.9 },
];

export function SeasonsView({
  year,
  events,
  activeDate,
  tiltOverrideDeg,
  onJumpToEvent,
  onClose,
}: SeasonsViewProps) {
  const [lagWeeks, setLagWeeks] = useState(5); // Illustrative ocean thermal inertia lag

  const seasonalEvents = useMemo(
    () => events.filter((e) => e.type === 'equinox' || e.type === 'solstice'),
    [events]
  );

  const effectiveTilt = tiltOverrideDeg !== null ? tiltOverrideDeg : 23.44;
  const activeSolar = computeSolarIllumination(activeDate, { axialTiltDeg: tiltOverrideDeg });

  // Illustrative seasonal temperature lag curve (45°N Northern Hemisphere)
  const lagCurve = useMemo(() => {
    const ins: number[] = [];
    const temp: number[] = [];
    for (let d = 0; d < 365; d += 5) {
      const date = new Date(Date.UTC(year, 0, 1 + d));
      const sol = computeSolarIllumination(date, { axialTiltDeg: tiltOverrideDeg });
      const dh = computeDaylightHoursAnalytic(45, sol.solarDeclinationDeg);
      const noonAlt = Math.max(0, 90 - Math.abs(45 - sol.solarDeclinationDeg));
      // Normalized astronomical proxy (0..1)
      const insolationNorm = Math.sin((noonAlt * Math.PI) / 180) * (dh / 24);
      ins.push(insolationNorm);

      // Phase-lagged thermal response (illustrative only!)
      const lagDays = lagWeeks * 7;
      const lagDate = new Date(Date.UTC(year, 0, 1 + d - lagDays));
      const lagSol = computeSolarIllumination(lagDate, { axialTiltDeg: tiltOverrideDeg });
      const lagDh = computeDaylightHoursAnalytic(45, lagSol.solarDeclinationDeg);
      const lagAlt = Math.max(0, 90 - Math.abs(45 - lagSol.solarDeclinationDeg));
      temp.push(Math.sin((lagAlt * Math.PI) / 180) * (lagDh / 24));
    }
    return { ins, temp };
  }, [year, lagWeeks, tiltOverrideDeg]);

  const toPolyline = (vals: number[], w: number, h: number) => {
    const max = Math.max(...vals, 0.01);
    const min = Math.min(...vals, 0);
    return vals
      .map((v, i) => {
        const x = (i / (vals.length - 1)) * w;
        const y = h - 10 - ((v - min) / (max - min || 1)) * (h - 20);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-[#04060b] overflow-hidden">
      <div className="flex items-start sm:items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-slate-800/90 bg-[#070b12] shrink-0">
        <div className="min-w-0">
          <h2 className="font-display text-xs sm:text-sm font-semibold text-slate-100 truncate">
            Seasons of Earth — {year}
          </h2>
          <p className="text-[10.5px] text-slate-400 line-clamp-1">
            Axial tilt stays fixed at {effectiveTilt.toFixed(2)}° — seasons come from tilt, not distance from the Sun.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-7 px-2.5 rounded-md text-[11px] font-medium text-slate-200 border border-slate-700/70 hover:bg-slate-800 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <X className="w-3 h-3" />
          <span className="hidden sm:inline">Back to 3D</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto obs-scroll p-3 sm:p-4 pb-6 space-y-3">
        <div className="mx-auto max-w-5xl space-y-3">
        {/* Four-panel seasonal geometry comparison */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {seasonalEvents.map((ev) => {
            const isDec = ev.id.startsWith('dec-');
            const isJun = ev.id.startsWith('jun-');
            const isActive = Math.abs(activeDate.getTime() - ev.date.getTime()) < 86400_000 * 3;
            const sol = computeSolarIllumination(ev.date, { axialTiltDeg: tiltOverrideDeg });
            const nhNoon = 90 - Math.abs(40.71 - sol.solarDeclinationDeg);

            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => onJumpToEvent(ev.date)}
                className={`text-left p-2.5 rounded-md border cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-amber-500/12 border-amber-400/55'
                    : 'bg-slate-900/50 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 mb-0.5">
                  <span className="font-display text-[11.5px] font-semibold text-slate-100">
                    {ev.shortLabel === 'Dec Sol'
                      ? 'December Solstice'
                      : ev.shortLabel === 'Jun Sol'
                      ? 'June Solstice'
                      : ev.shortLabel === 'Mar Eq'
                      ? 'March Equinox'
                      : 'September Equinox'}
                  </span>
                </div>
                <div className="text-[9.5px] font-mono-tabular text-slate-400 mb-1">
                  {formatUTC(ev.date)}
                </div>

                <SeasonDiagramSVG
                  declinationDeg={sol.solarDeclinationDeg}
                  tiltDeg={effectiveTilt}
                  sunFromLeft={isDec}
                />

                <div className="space-y-0.5 text-[10.5px] pt-1.5 border-t border-slate-800/80">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Declination</span>
                    <span className="font-mono-tabular text-amber-300">
                      {sol.solarDeclinationDeg >= 0 ? '+' : ''}
                      {sol.solarDeclinationDeg.toFixed(2)}°
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Distance</span>
                    <span className="font-mono-tabular text-slate-200">
                      {sol.sunEarthDistanceAU.toFixed(4)} AU
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">40.7°N Noon Alt</span>
                    <span className="font-mono-tabular text-sky-300">{nhNoon.toFixed(1)}°</span>
                  </div>
                  <p className="text-[9.5px] text-slate-400 pt-0.5 leading-snug">
                    {isDec
                      ? 'N. Hemisphere tilted away (shortest day). Sun overhead Tropic of Capricorn.'
                      : isJun
                      ? 'N. Hemisphere tilted toward Sun (longest day). Sun overhead Tropic of Cancer.'
                      : 'Equal geometric day/night terminator passing through both geographic poles.'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom 2-column: Daylight table & Experiment 8 Temperature Lag */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Daylight Comparison Table */}
          <div className="p-3 rounded-md bg-slate-900/45 border border-slate-800">
            <h3 className="font-display text-[11.5px] font-semibold text-slate-100 mb-0.5">
              Daylight Duration Across Latitudes (Active Date)
            </h3>
            <p className="text-[9.5px] text-slate-400 mb-2 font-mono-tabular">
              {formatUTC(activeDate)} · δ = {activeSolar.solarDeclinationDeg >= 0 ? '+' : ''}
              {activeSolar.solarDeclinationDeg.toFixed(2)}°
            </p>
            <div className="space-y-1">
              {LAT_SAMPLE.map((row) => {
                const dh = computeDaylightHoursAnalytic(row.lat, activeSolar.solarDeclinationDeg);
                const pct = (dh / 24) * 100;
                return (
                  <div key={row.label} className="grid grid-cols-[135px_1fr_58px] items-center gap-1.5 text-[10.5px]">
                    <span className="text-slate-300 truncate">{row.label}</span>
                    <div className="h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-amber-400/85 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono-tabular text-right text-slate-200 text-[10px]">
                      {dh >= 24 ? '24h (Polar)' : dh <= 0 ? '0h (Night)' : formatDurationHM(dh)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Experiment 8: Seasonal Temperature Lag */}
          <div className="p-3 rounded-md bg-slate-900/45 border border-slate-800 flex flex-col">
            <div className="flex items-start justify-between gap-2 mb-0.5">
              <h3 className="font-display text-[11.5px] font-semibold text-slate-100">
                Experiment 8: Why Isn’t the Shortest Day the Coldest?
              </h3>
              <span className="text-[9.5px] text-amber-300 whitespace-nowrap shrink-0">
                Illustrative Model
              </span>
            </div>
            <p className="text-[10.5px] text-slate-400 mb-2 leading-snug">
              Oceans, continents, and atmosphere store thermal energy. Even after solar input stops dropping on the winter solstice, outgoing heat exceeds incoming sunlight for several weeks (seasonal lag).
            </p>

            <svg viewBox="0 0 420 150" className="w-full h-28 bg-[#05080f] border border-slate-800 rounded">
              <polyline
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2"
                points={toPolyline(lagCurve.ins, 420, 150)}
              />
              <polyline
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2"
                strokeDasharray="5 3"
                points={toPolyline(lagCurve.temp, 420, 150)}
              />
            </svg>

            <div className="flex items-center justify-between text-[9.5px] text-slate-400 mt-1.5">
              <div className="flex items-center gap-2.5">
                <span className="text-amber-300">── Astronomical Insolation (45°N)</span>
                <span className="text-sky-300">-- Lagged Surface Temp Proxy</span>
              </div>
            </div>

            <div className="mt-2 pt-1.5 border-t border-slate-800/80">
              <div className="flex justify-between text-[10.5px] mb-1">
                <span className="text-slate-400">Thermal Inertia Lag (weeks)</span>
                <span className="font-mono-tabular text-sky-300">{lagWeeks} weeks</span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={lagWeeks}
                onChange={(e) => setLagWeeks(Number(e.target.value))}
                className="obs-slider"
              />
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
