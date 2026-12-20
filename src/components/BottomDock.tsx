import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  StepBack,
  StepForward,
} from 'lucide-react';
import type { AnnualEvent, CameraPreset, ScaleMode } from '../app/types';
import { SIDEREAL_DAY_HOURS, SPEED_OPTIONS } from '../app/constants';
import { formatUTC } from '../astronomy/JulianDate';

interface BottomDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  date: Date;
  playing: boolean;
  direction: 1 | -1;
  speedIndex: number;
  events: AnnualEvent[];
  scaleMode: ScaleMode;
  onTogglePlay: () => void;
  onToggleReverse: () => void;
  onSelectSpeed: (idx: number) => void;
  onStepMs: (ms: number) => void;
  onSetDate: (d: Date) => void;
  onJumpDec2026: () => void;
  onChangeScaleMode: (m: ScaleMode) => void;
  onApplyPreset: (p: CameraPreset) => void;
}

const CAMERA_PRESETS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'system-overview', label: 'Overview' },
  { id: 'inner-system', label: 'Inner' },
  { id: 'earth-orbit', label: 'Earth Orbit' },
  { id: 'earth-focus', label: 'Earth' },
  { id: 'earth-tilt-side', label: 'Tilt Side' },
  { id: 'earth-north-pole', label: 'N. Pole' },
  { id: 'earth-moon', label: 'Moon' },
  { id: 'ecliptic-edge', label: 'Ecliptic' },
];

export function BottomDock({
  collapsed,
  onToggleCollapse,
  date,
  playing,
  direction,
  speedIndex,
  events,
  scaleMode,
  onTogglePlay,
  onToggleReverse,
  onSelectSpeed,
  onStepMs,
  onSetDate,
  onJumpDec2026,
  onChangeScaleMode,
  onApplyPreset,
}: BottomDockProps) {
  const year = date.getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1, 0, 0, 0);
  const yearEnd = Date.UTC(year + 1, 0, 1, 0, 0, 0);
  const progress = Math.max(0, Math.min(1, (date.getTime() - yearStart) / (yearEnd - yearStart)));

  const isoDateInput = date.toISOString().slice(0, 16);

  return (
    <div className="fixed bottom-0 inset-x-0 z-30 flex flex-col items-center pointer-events-none px-3 pb-2.5">
      {/* Collapse/Expand Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium text-slate-300 bg-[#080d16]/95 border border-b-0 border-slate-700/50 rounded-t hover:text-sky-300 cursor-pointer"
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
      </button>

      {!collapsed && (
        <div className="pointer-events-auto w-full max-w-[1140px] bg-[#080d16]/95 border border-slate-700/50 rounded-md px-3.5 py-2.5 space-y-2">
          {/* Row 1: Annual Revolution Scrubber + Dynamic Event Markers */}
          <div className="relative pt-1 pb-3">
            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(progress * 1000)}
              aria-label="Annual orbital timeline"
              onChange={(e) => {
                const frac = Number(e.target.value) / 1000;
                onSetDate(new Date(yearStart + frac * (yearEnd - yearStart)));
              }}
              className="obs-slider"
            />
            <div className="relative h-3 mt-1">
              {events.map((ev) => {
                const frac = Math.max(
                  0,
                  Math.min(1, (ev.date.getTime() - yearStart) / (yearEnd - yearStart))
                );
                const colorClass =
                  ev.type === 'solstice'
                    ? 'text-amber-300'
                    : ev.type === 'equinox'
                    ? 'text-sky-300'
                    : 'text-violet-300';
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSetDate(ev.date)}
                    title={`${ev.label}: ${formatUTC(ev.date)}`}
                    style={{ left: `${frac * 100}%` }}
                    className={`absolute -translate-x-1/2 text-[10px] font-mono-tabular whitespace-nowrap cursor-pointer hover:underline ${colorClass}`}
                  >
                    {ev.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: Playback, Speed, Date Picker, Scale Mode, Camera Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
            {/* Playback & Step */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleReverse}
                title="Reverse playback direction"
                className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer whitespace-nowrap shrink-0 ${
                  direction === -1
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                    : 'text-slate-300 border-slate-700/60 hover:bg-slate-800'
                }`}
              >
                {direction === -1 ? 'Rev' : 'Fwd'}
              </button>
              <button
                type="button"
                onClick={() => onStepMs(-3600_000)}
                title="Step back 1 hour"
                className="p-1.5 rounded text-slate-300 border border-slate-700/60 hover:bg-slate-800 cursor-pointer"
              >
                <StepBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={playing ? 'Pause simulation' : 'Play simulation'}
                className="flex items-center gap-1 px-3 py-1 rounded text-xs font-medium bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer whitespace-nowrap shrink-0"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{playing ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => onStepMs(3600_000)}
                title="Step forward 1 hour"
                className="p-1.5 rounded text-slate-300 border border-slate-700/60 hover:bg-slate-800 cursor-pointer"
              >
                <StepForward className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onStepMs(SIDEREAL_DAY_HOURS * 3600_000)}
                title="Advance exactly 1 sidereal rotation (23h 56m 4s)"
                className="px-2 py-1 rounded text-[11px] font-mono-tabular text-slate-300 border border-slate-700/60 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0 hidden sm:inline-block"
              >
                +Sidereal
              </button>
              <button
                type="button"
                onClick={() => onStepMs(86400_000)}
                title="Advance 1 mean solar day (24h)"
                className="px-2 py-1 rounded text-[11px] font-mono-tabular text-slate-300 border border-slate-700/60 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0 hidden sm:inline-block"
              >
                +1d
              </button>
              <button
                type="button"
                onClick={onJumpDec2026}
                title="Jump to exact December 2026 Winter Solstice"
                className="px-2 py-1 rounded text-[11px] text-amber-300 border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap shrink-0"
              >
                Dec 2026 Solstice
              </button>
              <button
                type="button"
                onClick={() => onSetDate(new Date())}
                title="Reset to current UTC time"
                className="p-1.5 rounded text-slate-300 border border-slate-700/60 hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Speed & Date Input */}
            <div className="flex items-center gap-2">
              <select
                value={speedIndex}
                aria-label="Simulation speed"
                onChange={(e) => onSelectSpeed(Number(e.target.value))}
                className="px-2 py-1 rounded text-[11px] font-mono-tabular bg-slate-900 text-slate-200 border border-slate-700/60 cursor-pointer"
              >
                {SPEED_OPTIONS.map((opt, idx) => (
                  <option key={opt.label} value={idx}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <input
                type="datetime-local"
                value={isoDateInput}
                aria-label="Simulation UTC date and time"
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) {
                    const parsed = new Date(`${val}:00.000Z`);
                    if (Number.isFinite(parsed.getTime())) onSetDate(parsed);
                  }
                }}
                className="px-2 py-1 rounded text-[11px] font-mono-tabular bg-slate-900 text-slate-200 border border-slate-700/60"
              />
            </div>

            {/* Scale Mode Switcher */}
            <div className="flex items-center gap-0.5 p-0.5 rounded bg-slate-900 border border-slate-700/60">
              {([
                ['exploration', 'Exploration'],
                ['true-scale', 'True Scale'],
                ['educational', 'Educational'],
              ] as Array<[ScaleMode, string]>).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChangeScaleMode(m)}
                  className={`px-2 py-0.5 rounded text-[11px] cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    scaleMode === m
                      ? 'bg-sky-500/25 text-sky-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Row 3: Quick Camera Presets */}
          <div className="flex items-center gap-1 overflow-x-auto obs-scroll pt-1 border-t border-slate-800/60">
            <span className="text-[10px] text-slate-500 mr-1 whitespace-nowrap shrink-0">
              View:
            </span>
            {CAMERA_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onApplyPreset(p.id)}
                className="px-2 py-0.5 rounded text-[11px] text-slate-300 border border-transparent hover:border-slate-600 hover:bg-slate-800/60 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
