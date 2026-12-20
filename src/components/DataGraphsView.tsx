import { useMemo, useState } from 'react';
import { CheckCircle2, Download, X, XCircle } from 'lucide-react';
import type { AnnualEvent, ObserverLocation } from '../app/types';
import { getBodyState } from '../astronomy/EphemerisEngine';
import { computeSolarIllumination } from '../astronomy/SolarPosition';
import { computeDaylightHoursAnalytic, solarAltitudeAtHourAngle } from '../astronomy/ObserverMath';
import { runValidationSuite } from '../astronomy/validationSuite';

interface DataGraphsViewProps {
  year: number;
  activeDate: Date;
  observer: ObserverLocation;
  events: AnnualEvent[];
  tiltOverrideDeg: number | null;
  onClose: () => void;
}

interface PlotSeries {
  id: string;
  title: string;
  subtitle: string;
  unit: string;
  color: string;
  xLabel: string;
  points: Array<{ x: number; y: number; label: string }>;
  yMin: number;
  yMax: number;
  refLines?: Array<{ y: number; label: string; color: string }>;
  secondary?: Array<{ x: number; y: number }>;
  secondaryColor?: string;
}

function InteractiveSVGPlot({ series }: { series: PlotSeries }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const W = 440;
  const H = 175;
  const padL = 44;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const iw = W - padL - padR;
  const ih = H - padT - padB;

  const mapX = (i: number) => padL + (i / Math.max(1, series.points.length - 1)) * iw;
  const mapY = (v: number) =>
    padT + (1 - (v - series.yMin) / Math.max(1e-6, series.yMax - series.yMin)) * ih;

  const path = series.points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.y).toFixed(1)}`)
    .join(' ');

  const secPath = series.secondary
    ? series.secondary
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.y).toFixed(1)}`)
        .join(' ')
    : null;

  const hoverPt = hoverIdx !== null ? series.points[hoverIdx] : null;

  return (
    <div className="p-2.5 rounded-md bg-slate-900/50 border border-slate-800">
      <div className="flex items-start justify-between gap-2 mb-0.5">
        <div>
          <h4 className="font-display text-[11px] font-semibold text-slate-100 leading-tight">{series.title}</h4>
          <p className="text-[9.5px] text-slate-400 leading-tight">{series.subtitle}</p>
        </div>
        {hoverPt && (
          <div className="text-[9.5px] font-mono-tabular text-sky-200 text-right shrink-0">
            <div>{hoverPt.label}</div>
            <div>
              {hoverPt.y.toFixed(series.unit === 'AU' ? 5 : 2)} {series.unit}
            </div>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-32 cursor-crosshair"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const xNorm = (e.clientX - rect.left) / rect.width;
          const svgX = xNorm * W;
          const frac = Math.max(0, Math.min(1, (svgX - padL) / iw));
          setHoverIdx(Math.round(frac * (series.points.length - 1)));
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Horizontal grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const yVal = series.yMin + (series.yMax - series.yMin) * t;
          const py = mapY(yVal);
          return (
            <g key={t}>
              <line x1={padL} y1={py} x2={W - padR} y2={py} stroke="#1e293b" strokeWidth="1" />
              <text
                x={padL - 5}
                y={py + 3}
                textAnchor="end"
                fontSize="8.5"
                fill="#64748b"
                fontFamily="IBM Plex Mono, monospace"
              >
                {series.unit === 'AU' ? yVal.toFixed(3) : yVal.toFixed(0)}
              </text>
            </g>
          );
        })}

        {/* Reference lines (e.g. 0° equator/horizon, -6° civil twilight) */}
        {series.refLines?.map((rl) => (
          <line
            key={rl.label}
            x1={padL}
            y1={mapY(rl.y)}
            x2={W - padR}
            y2={mapY(rl.y)}
            stroke={rl.color}
            strokeWidth="1"
            strokeDasharray="3 3"
            strokeOpacity="0.65"
          />
        ))}

        {/* Curves */}
        {secPath && (
          <path
            d={secPath}
            fill="none"
            stroke={series.secondaryColor || '#38bdf8'}
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
        )}
        <path d={path} fill="none" stroke={series.color} strokeWidth="2" />

        {/* Crosshair hover */}
        {hoverIdx !== null && (
          <>
            <line
              x1={mapX(hoverIdx)}
              y1={padT}
              x2={mapX(hoverIdx)}
              y2={H - padB}
              stroke="#94a3b8"
              strokeWidth="0.9"
              strokeDasharray="2 2"
            />
            <circle
              cx={mapX(hoverIdx)}
              cy={mapY(series.points[hoverIdx].y)}
              r="3.2"
              fill={series.color}
              stroke="#04060b"
              strokeWidth="1"
            />
          </>
        )}

        {/* Axis labels */}
        <text
          x={padL + iw / 2}
          y={H - 6}
          textAnchor="middle"
          fontSize="8.5"
          fill="#64748b"
          fontFamily="IBM Plex Mono, monospace"
        >
          {series.xLabel}
        </text>
      </svg>
    </div>
  );
}

export function DataGraphsView({
  year,
  activeDate,
  observer,
  events,
  tiltOverrideDeg,
  onClose,
}: DataGraphsViewProps) {
  const [tab, setTab] = useState<'plots' | 'validation'>('plots');
  const [plotLat, setPlotLat] = useState(observer.latDeg);

  const plots = useMemo<PlotSeries[]>(() => {
    const distPts: PlotSeries['points'] = [];
    const speedPts: PlotSeries['points'] = [];
    const dayPts: PlotSeries['points'] = [];
    const decPts: PlotSeries['points'] = [];
    const irrToaPts: PlotSeries['points'] = [];
    const irrSurfPts: Array<{ x: number; y: number }> = [];

    for (let d = 0; d < 365; d += 4) {
      const dt = new Date(Date.UTC(year, 0, 1 + d, 12, 0, 0));
      const label = dt.toISOString().slice(0, 10);
      const st = getBodyState('earth', dt, 'heliocentric');
      const sol = computeSolarIllumination(dt, { axialTiltDeg: tiltOverrideDeg });
      const dh = computeDaylightHoursAnalytic(plotLat, sol.solarDeclinationDeg);
      const noonAlt = Math.max(0, 90 - Math.abs(plotLat - sol.solarDeclinationDeg));
      const surfIrr = sol.irradianceWM2 * Math.sin((noonAlt * Math.PI) / 180);

      distPts.push({ x: d, y: st.distanceAU, label });
      speedPts.push({ x: d, y: st.speedKmS, label });
      dayPts.push({ x: d, y: dh, label });
      decPts.push({ x: d, y: sol.solarDeclinationDeg, label });
      irrToaPts.push({ x: d, y: sol.irradianceWM2, label });
      irrSurfPts.push({ x: d, y: surfIrr });
    }

    // Graph E: Solar altitude vs local solar time for active date
    const activeSol = computeSolarIllumination(activeDate, { axialTiltDeg: tiltOverrideDeg });
    const altPts: PlotSeries['points'] = [];
    for (let h = 0; h <= 24; h += 0.5) {
      const H = (h - 12) * 15;
      altPts.push({
        x: h,
        y: solarAltitudeAtHourAngle(plotLat, activeSol.solarDeclinationDeg, H),
        label: `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 === 0 ? '00' : '30'} LST`,
      });
    }

    return [
      {
        id: 'dist',
        title: 'A. Earth–Sun Distance (1 Year)',
        subtitle: `Perihelion minimum near Jan, Aphelion maximum near Jul (${year})`,
        unit: 'AU',
        color: '#38bdf8',
        xLabel: `Date (${year})`,
        points: distPts,
        yMin: 0.98,
        yMax: 1.02,
        refLines: [{ y: 1.0, label: '1 AU', color: '#64748b' }],
      },
      {
        id: 'speed',
        title: 'B. Earth Orbital Velocity',
        subtitle: 'Demonstrates Kepler’s 2nd Law — faster near perihelion',
        unit: 'km/s',
        color: '#22d3ee',
        xLabel: `Date (${year})`,
        points: speedPts,
        yMin: 29.0,
        yMax: 30.6,
      },
      {
        id: 'daylight',
        title: `C. Daylight Duration at ${plotLat.toFixed(1)}°`,
        subtitle: 'Includes atmospheric refraction & polar day/night clamping',
        unit: 'hr',
        color: '#f59e0b',
        xLabel: `Date (${year})`,
        points: dayPts,
        yMin: 0,
        yMax: 24,
        refLines: [{ y: 12, label: '12h', color: '#64748b' }],
      },
      {
        id: 'declination',
        title: 'D. Solar Declination',
        subtitle: 'Zero at equinoxes, ±23.44° at solstices (or custom tilt)',
        unit: '°',
        color: '#fbbf24',
        xLabel: `Date (${year})`,
        points: decPts,
        yMin: Math.min(-30, -Math.abs(tiltOverrideDeg ?? 23.44) - 5),
        yMax: Math.max(30, Math.abs(tiltOverrideDeg ?? 23.44) + 5),
        refLines: [{ y: 0, label: '0°', color: '#38bdf8' }],
      },
      {
        id: 'altitude',
        title: `E. Solar Altitude on ${activeDate.toISOString().slice(0, 10)}`,
        subtitle: `Diurnal elevation curve at ${plotLat.toFixed(1)}° with twilight bands`,
        unit: '°',
        color: '#fb923c',
        xLabel: 'Local Solar Time (0h – 24h)',
        points: altPts,
        yMin: -90,
        yMax: 90,
        refLines: [
          { y: 0, label: 'Horizon', color: '#e2e8f0' },
          { y: -6, label: 'Civil', color: '#38bdf8' },
          { y: -18, label: 'Astro', color: '#6366f1' },
        ],
      },
      {
        id: 'irradiance',
        title: 'F. Solar Irradiance: Distance vs Elevation',
        subtitle: 'Solid: TOA 1/r² flux · Dashed: Local noon cosine insolation',
        unit: 'W/m²',
        color: '#a78bfa',
        xLabel: `Date (${year})`,
        points: irrToaPts,
        secondary: irrSurfPts,
        secondaryColor: '#f59e0b',
        yMin: 0,
        yMax: 1500,
      },
    ];
  }, [year, activeDate, plotLat, tiltOverrideDeg]);

  const validationResults = useMemo(() => runValidationSuite(year), [year]);
  const passCount = validationResults.filter((r) => r.passed).length;

  const exportCSV = () => {
    const header = 'date,distance_AU,speed_km_s,declination_deg,daylight_hours,toa_irradiance_Wm2\n';
    const rows = plots[0].points
      .map((p, i) =>
        [
          p.label,
          p.y.toFixed(6),
          plots[1].points[i].y.toFixed(4),
          plots[3].points[i].y.toFixed(3),
          plots[2].points[i].y.toFixed(3),
          plots[5].points[i].y.toFixed(2),
        ].join(',')
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `solar-system-ephemeris-${year}-lat${plotLat.toFixed(1)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  void events;

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-[#04060b] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-slate-800/90 bg-[#070b12] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="font-display text-xs sm:text-sm font-semibold text-slate-100">
            Scientific Data &amp; Plots ({year})
          </h2>
          <div className="flex items-center gap-0.5 p-0.5 rounded bg-slate-900 border border-slate-700/60">
            <button
              type="button"
              onClick={() => setTab('plots')}
              className={`px-2 py-0.5 rounded text-[10.5px] cursor-pointer ${
                tab === 'plots' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              6 Ephemeris Plots
            </button>
            <button
              type="button"
              onClick={() => setTab('validation')}
              className={`px-2 py-0.5 rounded text-[10.5px] cursor-pointer ${
                tab === 'validation' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Validation ({passCount}/{validationResults.length})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'plots' && (
            <>
              <div className="flex items-center gap-1.5 text-[10.5px]">
                <span className="text-slate-400">Latitude:</span>
                <input
                  type="range"
                  min={-89}
                  max={89}
                  value={plotLat}
                  onChange={(e) => setPlotLat(Number(e.target.value))}
                  className="obs-slider w-20"
                />
                <span className="font-mono-tabular text-sky-300 w-10">
                  {plotLat.toFixed(0)}°
                </span>
              </div>
              <button
                type="button"
                onClick={exportCSV}
                className="h-7 flex items-center gap-1 px-2 rounded text-[10.5px] text-slate-200 border border-slate-700/60 hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>CSV</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-7 flex items-center gap-1 px-2 rounded text-[10.5px] text-slate-300 border border-slate-700/60 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Close</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto obs-scroll p-3">
        {tab === 'plots' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {plots.map((s) => (
              <InteractiveSVGPlot key={s.id} series={s} />
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-[11px] text-slate-400">
              Automated live mathematical checks executed directly against Astronomy Engine, EarthOrientation, SolarPosition, and ObserverMath for {year}.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {validationResults.map((res) => (
                <div
                  key={res.id}
                  className="flex items-start justify-between gap-2 p-2.5 rounded-md bg-slate-900/50 border border-slate-800 text-[11px]"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {res.passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium text-slate-100 leading-tight">
                        {res.id}. {res.name}
                      </div>
                      <div className="font-mono-tabular text-[10px] text-slate-300 mt-0.5">
                        {res.measured}
                      </div>
                      <div className="text-[9.5px] text-slate-500">
                        Expected: {res.expected} · Tol: {res.tolerance}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[9.5px] font-mono-tabular shrink-0 ${
                      res.passed ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {res.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
