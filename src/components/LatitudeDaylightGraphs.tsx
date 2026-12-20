import { useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { X } from 'lucide-react';
import type { AnnualEvent, ObserverLocation } from '../app/types';
import {
  computeAnnualLocationDaylightCurve,
  computeDaylightHoursAnalytic,
  computeLatitudeDaylightProfile,
} from '../astronomy/ObserverMath';
import { computeSolarIllumination } from '../astronomy/SolarPosition';
import { formatDurationHM } from '../astronomy/JulianDate';

interface LatitudeDaylightGraphsProps {
  date: Date;
  year: number;
  observer: ObserverLocation;
  events: AnnualEvent[];
  effectiveObliquityDeg: number;
  tiltOverrideDeg: number | null;
  highlightedLatDeg: number | null;
  onSelectLatitude: (latDeg: number | null) => void;
  onJumpToDate?: (d: Date) => void;
}

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export function LatitudeDaylightGraphs({
  date,
  year,
  observer,
  events,
  effectiveObliquityDeg,
  tiltOverrideDeg,
  highlightedLatDeg,
  onSelectLatitude,
  onJumpToDate,
}: LatitudeDaylightGraphsProps) {
  const latSvgRef = useRef<SVGSVGElement | null>(null);

  const solar = useMemo(
    () => computeSolarIllumination(date, { axialTiltDeg: tiltOverrideDeg }),
    [date, tiltOverrideDeg]
  );

  const latProfile = useMemo(
    () => computeLatitudeDaylightProfile(date, tiltOverrideDeg, 2),
    [date, tiltOverrideDeg]
  );

  const graphBLat = highlightedLatDeg !== null ? highlightedLatDeg : observer.latDeg;
  const graphBLatLabel =
    highlightedLatDeg !== null
      ? `Selected Ring (${Math.abs(highlightedLatDeg).toFixed(1)}°${highlightedLatDeg >= 0 ? 'N' : 'S'})`
      : `${observer.name} (${Math.abs(observer.latDeg).toFixed(1)}°${observer.latDeg >= 0 ? 'N' : 'S'})`;

  const annualCurve = useMemo(
    () => computeAnnualLocationDaylightCurve(year, graphBLat, tiltOverrideDeg),
    [year, graphBLat, tiltOverrideDeg]
  );

  // SVG A geometry
  const W = 320;
  const H1 = 152;
  const pL = 28;
  const pR = 10;
  const pT = 12;
  const pB = 22;
  const plotW = W - pL - pR;
  const plotH1 = H1 - pT - pB;

  const latToX = (lat: number) => pL + ((lat + 90) / 180) * plotW;
  const hrsToY1 = (h: number) => pT + (1 - h / 24) * plotH1;

  const latPath = useMemo(() => {
    return latProfile
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${latToX(p.latDeg).toFixed(1)} ${hrsToY1(p.daylightHours).toFixed(1)}`)
      .join(' ');
  }, [latProfile]);

  const latAreaPath = `${latPath} L ${latToX(90).toFixed(1)} ${hrsToY1(0).toFixed(1)} L ${latToX(-90).toFixed(1)} ${hrsToY1(0).toFixed(1)} Z`;

  const pickLatFromPointer = (e: ReactPointerEvent<SVGSVGElement>) => {
    const svg = latSvgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * W;
    const clampedX = Math.max(pL, Math.min(W - pR, relX));
    const lat = ((clampedX - pL) / plotW) * 180 - 90;
    const snapped = Math.round(lat * 2) / 2;
    onSelectLatitude(Math.max(-90, Math.min(90, snapped)));
  };

  const activeLat = highlightedLatDeg !== null ? highlightedLatDeg : observer.latDeg;
  const activeLatDayHours = computeDaylightHoursAnalytic(activeLat, solar.solarDeclinationDeg, -0.833);
  const polarCircleLat = Math.max(0, 90 - Math.abs(effectiveObliquityDeg));
  const decPolarLat = Math.max(0, 90 - Math.abs(solar.solarDeclinationDeg));

  // SVG B geometry
  const H2 = 136;
  const plotH2 = H2 - pT - pB;
  const startOfYearMs = Date.UTC(year, 0, 1, 0, 0, 0);
  const endOfYearMs = Date.UTC(year + 1, 0, 1, 0, 0, 0);
  const totalYearMs = Math.max(1, endOfYearMs - startOfYearMs);
  const dateToX = (ms: number) => pL + (Math.max(0, Math.min(1, (ms - startOfYearMs) / totalYearMs))) * plotW;
  const hrsToY2 = (h: number) => pT + (1 - h / 24) * plotH2;

  const annualPath = useMemo(() => {
    return annualCurve
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${dateToX(p.dateMs).toFixed(1)} ${hrsToY2(p.daylightHours).toFixed(1)}`)
      .join(' ');
  }, [annualCurve, startOfYearMs, totalYearMs]);

  const annualAreaPath =
    annualCurve.length > 0
      ? `${annualPath} L ${dateToX(annualCurve[annualCurve.length - 1].dateMs).toFixed(1)} ${hrsToY2(0).toFixed(1)} L ${dateToX(annualCurve[0].dateMs).toFixed(1)} ${hrsToY2(0).toFixed(1)} Z`
      : '';

  const seasonalEvents = useMemo(
    () => events.filter((e) => e.type === 'equinox' || e.type === 'solstice'),
    [events]
  );

  const curYearX = dateToX(date.getTime());
  const curDayHours = computeDaylightHoursAnalytic(graphBLat, solar.solarDeclinationDeg, -0.833);

  return (
    <div className="space-y-3">
      {/* Graph A: Daylight Duration vs Latitude */}
      <section className="p-2 rounded-lg bg-[#080f1b] border border-slate-800/80 space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h4 className="text-[11px] font-semibold text-slate-100 leading-tight">
              Daylight Duration vs. Latitude
            </h4>
            <p className="text-[9.5px] text-slate-400 leading-tight mt-0.5">
              Click or drag chart to highlight that latitude ring on Earth
            </p>
          </div>
          {highlightedLatDeg !== null && (
            <button
              type="button"
              onClick={() => onSelectLatitude(null)}
              className="h-5 px-1.5 rounded bg-cyan-500/15 border border-cyan-400/40 text-[9.5px] text-cyan-200 flex items-center gap-0.5 cursor-pointer shrink-0 hover:bg-cyan-500/25"
            >
              <X className="w-2.5 h-2.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        <svg
          ref={latSvgRef}
          viewBox={`0 0 ${W} ${H1}`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pickLatFromPointer(e);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) pickLatFromPointer(e);
          }}
          className="w-full h-auto cursor-crosshair touch-none select-none"
          role="img"
          aria-label="Daylight hours across latitudes from 90 south to 90 north"
        >
          {/* Polar day / polar night threshold zones for current declination */}
          {Math.abs(solar.solarDeclinationDeg) > 0.5 && (
            <>
              <rect
                x={solar.solarDeclinationDeg > 0 ? latToX(decPolarLat) : latToX(-90)}
                y={pT}
                width={Math.max(0, latToX(90) - latToX(decPolarLat))}
                height={plotH1}
                fill={solar.solarDeclinationDeg > 0 ? 'rgba(251,191,36,0.08)' : 'rgba(56,189,248,0.06)'}
              />
              <rect
                x={solar.solarDeclinationDeg > 0 ? latToX(-90) : latToX(decPolarLat)}
                y={pT}
                width={Math.max(0, latToX(90) - latToX(decPolarLat))}
                height={plotH1}
                fill={solar.solarDeclinationDeg > 0 ? 'rgba(30,41,59,0.28)' : 'rgba(251,191,36,0.08)'}
              />
            </>
          )}

          {/* Horizontal hour grid lines */}
          {[0, 6, 12, 18, 24].map((h) => (
            <g key={h}>
              <line
                x1={pL}
                y1={hrsToY1(h)}
                x2={W - pR}
                y2={hrsToY1(h)}
                stroke={h === 12 ? '#475569' : '#1e293b'}
                strokeDasharray={h === 12 ? '3 3' : undefined}
                strokeWidth={0.8}
              />
              <text
                x={pL - 4}
                y={hrsToY1(h) + 3}
                textAnchor="end"
                fontSize="8"
                fill="#94a3b8"
                fontFamily="JetBrains Mono, monospace"
              >
                {h}h
              </text>
            </g>
          ))}

          {/* Reference Latitude verticals: Polar Circles, Tropics, Equator */}
          {[
            { lat: -polarCircleLat, color: '#60a5fa', label: 'Ant' },
            { lat: -effectiveObliquityDeg, color: '#e8b85a', label: 'Cap' },
            { lat: 0, color: '#38bdf8', label: 'Eq' },
            { lat: effectiveObliquityDeg, color: '#e8b85a', label: 'Can' },
            { lat: polarCircleLat, color: '#60a5fa', label: 'Arc' },
          ].map((m) => (
            <g key={m.label}>
              <line
                x1={latToX(m.lat)}
                y1={pT}
                x2={latToX(m.lat)}
                y2={H1 - pB}
                stroke={m.color}
                strokeOpacity={0.35}
                strokeDasharray="2 2"
                strokeWidth={0.8}
              />
            </g>
          ))}

          {/* Area + Curve */}
          <path d={latAreaPath} fill="rgba(251, 191, 36, 0.14)" />
          <path d={latPath} fill="none" stroke="#fbbf24" strokeWidth={1.8} />

          {/* Observer Latitude marker */}
          <line
            x1={latToX(observer.latDeg)}
            y1={pT}
            x2={latToX(observer.latDeg)}
            y2={H1 - pB}
            stroke="#fb7185"
            strokeOpacity={0.65}
            strokeWidth={1}
          />

          {/* Highlighted Interactive Latitude Crosshair */}
          <line
            x1={latToX(activeLat)}
            y1={pT}
            x2={latToX(activeLat)}
            y2={H1 - pB}
            stroke={highlightedLatDeg !== null ? '#22d3ee' : '#f43f5e'}
            strokeWidth={1.3}
          />
          <circle
            cx={latToX(activeLat)}
            cy={hrsToY1(activeLatDayHours)}
            r={3.5}
            fill={highlightedLatDeg !== null ? '#22d3ee' : '#fb7185'}
            stroke="#04060b"
            strokeWidth={1}
          />

          {/* X-axis ticks */}
          {[-90, -66.6, -23.4, 0, 23.4, 66.6, 90].map((lt) => (
            <text
              key={lt}
              x={latToX(lt)}
              y={H1 - 7}
              textAnchor="middle"
              fontSize="7.5"
              fill={lt === 0 ? '#7dd3fc' : '#94a3b8'}
              fontFamily="JetBrains Mono, monospace"
            >
              {lt === 0 ? '0°' : `${Math.round(Math.abs(lt))}°${lt > 0 ? 'N' : 'S'}`}
            </text>
          ))}
        </svg>

        {/* Readout & Quick Latitude Rings */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-800/70 text-[10px]">
          <div className="font-mono-tabular text-slate-200">
            <span className={highlightedLatDeg !== null ? 'text-cyan-300 font-semibold' : 'text-rose-300 font-semibold'}>
              {Math.abs(activeLat).toFixed(1)}°{activeLat >= 0 ? 'N' : 'S'}
            </span>
            <span className="text-slate-500 mx-1">·</span>
            <span className="text-amber-200">
              {activeLatDayHours >= 23.99
                ? '24h Polar Day'
                : activeLatDayHours <= 0.01
                  ? '0h Polar Night'
                  : `${formatDurationHM(activeLatDayHours)} day`}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {[
              { label: 'Eq 0°', lat: 0 },
              { label: `+${effectiveObliquityDeg.toFixed(0)}°`, lat: effectiveObliquityDeg },
              { label: `+${polarCircleLat.toFixed(0)}°`, lat: polarCircleLat },
              { label: `−${polarCircleLat.toFixed(0)}°`, lat: -polarCircleLat },
            ].map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => onSelectLatitude(Number(q.lat.toFixed(2)))}
                className="px-1.5 py-0.5 rounded bg-slate-800/70 hover:bg-cyan-500/20 text-[9px] font-mono-tabular text-slate-300 hover:text-cyan-200 cursor-pointer transition-colors"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Graph B: Annual Daylight Duration Across Year */}
      <section className="p-2 rounded-lg bg-[#080f1b] border border-slate-800/80 space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <h4 className="text-[11px] font-semibold text-slate-100 leading-tight truncate">
            Annual Daylight ({year})
          </h4>
          <span className="text-[9.5px] font-mono-tabular text-sky-300 truncate shrink-0">
            {graphBLatLabel}
          </span>
        </div>

        <svg
          viewBox={`0 0 ${W} ${H2}`}
          className="w-full h-auto select-none"
          role="img"
          aria-label="Annual daylight duration curve showing equinoxes and solstices"
        >
          {[0, 6, 12, 18, 24].map((h) => (
            <g key={h}>
              <line
                x1={pL}
                y1={hrsToY2(h)}
                x2={W - pR}
                y2={hrsToY2(h)}
                stroke={h === 12 ? '#475569' : '#1e293b'}
                strokeDasharray={h === 12 ? '3 3' : undefined}
                strokeWidth={0.8}
              />
              <text
                x={pL - 4}
                y={hrsToY2(h) + 3}
                textAnchor="end"
                fontSize="8"
                fill="#94a3b8"
                fontFamily="JetBrains Mono, monospace"
              >
                {h}h
              </text>
            </g>
          ))}

          {/* Month labels */}
          {MONTHS.map((m, idx) => {
            const x = dateToX(Date.UTC(year, idx, 15, 0, 0, 0));
            return (
              <text
                key={`${m}-${idx}`}
                x={x}
                y={H2 - 7}
                textAnchor="middle"
                fontSize="7.5"
                fill="#64748b"
                fontFamily="JetBrains Mono, monospace"
              >
                {m}
              </text>
            );
          })}

          {/* Area + Annual Curve */}
          {annualAreaPath && <path d={annualAreaPath} fill="rgba(56, 189, 248, 0.14)" />}
          {annualPath && <path d={annualPath} fill="none" stroke="#38bdf8" strokeWidth={1.7} />}

          {/* Seasonal Event Markers (clickable) */}
          {seasonalEvents.map((ev) => {
            const ex = dateToX(ev.date.getTime());
            const eh = computeDaylightHoursAnalytic(graphBLat, ev.declinationDeg, -0.833);
            const ey = hrsToY2(eh);
            const color = ev.type === 'solstice' ? '#fbbf24' : '#7dd3fc';
            return (
              <g
                key={ev.id}
                onClick={() => onJumpToDate?.(ev.date)}
                className={onJumpToDate ? 'cursor-pointer' : undefined}
              >
                <line
                  x1={ex}
                  y1={pT}
                  x2={ex}
                  y2={H2 - pB}
                  stroke={color}
                  strokeOpacity={0.35}
                  strokeDasharray="2 2"
                  strokeWidth={0.8}
                />
                <circle cx={ex} cy={ey} r={2.8} fill={color} stroke="#04060b" strokeWidth={0.8} />
                <text
                  x={ex}
                  y={pT + 7}
                  textAnchor="middle"
                  fontSize="7"
                  fill={color}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {ev.shortLabel.replace(/\s+\d+$/, '')}
                </text>
              </g>
            );
          })}

          {/* Current Date Vertical Cursor */}
          <line
            x1={curYearX}
            y1={pT}
            x2={curYearX}
            y2={H2 - pB}
            stroke="#fb7185"
            strokeWidth={1.2}
          />
          <circle
            cx={curYearX}
            cy={hrsToY2(curDayHours)}
            r={3.2}
            fill="#fb7185"
            stroke="#04060b"
            strokeWidth={1}
          />
        </svg>

        <div className="flex items-center justify-between text-[9.5px] font-mono-tabular text-slate-400 pt-0.5">
          <span>
            Current day:{' '}
            <strong className="text-slate-100">{formatDurationHM(curDayHours)}</strong>
          </span>
          <span>Click solstice/equinox dots to jump</span>
        </div>
      </section>
    </div>
  );
}
