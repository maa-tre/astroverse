import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  Rewind,
  RotateCcw,
  SlidersHorizontal,
  StepBack,
  StepForward,
} from 'lucide-react';
import type { AnnualEvent, CameraPreset, ScaleMode } from '../app/types';
import { SIDEREAL_DAY_HOURS, SPEED_OPTIONS } from '../app/constants';
import { formatUTC } from '../astronomy/JulianDate';

interface CompactTimeControlProps {
  mode: 'sky' | 'solar-system';
  date: Date;
  playing: boolean;
  direction: 1 | -1;
  speedIndex: number;
  isCloseToLive?: boolean;
  /** Displayed compactly in the primary row */
  displayDateLabel: string;
  displayTimeLabel: string;
  /** For sky 24-hour scrubber */
  dayMinutes?: number;
  onDayMinutesChange?: (minutes: number) => void;
  /** For sky local date/time pickers */
  dateInputValue: string;
  timeInputValue?: string;
  onDateInputChange: (val: string) => void;
  onTimeInputChange?: (val: string) => void;
  /** For solar-system annual scrubber & extra controls */
  events?: AnnualEvent[];
  scaleMode?: ScaleMode;
  onChangeScaleMode?: (m: ScaleMode) => void;
  onApplyPreset?: (p: CameraPreset) => void;
  onJumpDec2026?: () => void;
  /** Shared playback handlers */
  onTogglePlay: () => void;
  onToggleReverse: () => void;
  onSelectSpeed: (idx: number) => void;
  onStepMs: (ms: number) => void;
  onSetDate: (d: Date) => void;
  onReturnToLive: () => void;
  /** Optional Daylight Visualization annual cycle & seasonal shortcuts */
  daylightQuickBar?: boolean;
  showHourlyQuickSteps?: boolean;
  playFullYearActive?: boolean;
  onTogglePlayFullYear?: () => void;
}

const CAMERA_PRESETS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'system-overview', label: 'Overview' },
  { id: 'inner-system', label: 'Inner' },
  { id: 'earth-orbit', label: 'Earth Orbit' },
  { id: 'earth-focus', label: 'Earth' },
  { id: 'earth-tilt-side', label: 'Tilt Side' },
  { id: 'earth-day-side', label: 'Daylit' },
  { id: 'earth-night-side', label: 'Night' },
  { id: 'earth-north-pole', label: 'N. Pole' },
  { id: 'earth-south-pole', label: 'S. Pole' },
  { id: 'earth-moon', label: 'Moon' },
  { id: 'ecliptic-edge', label: 'Ecliptic' },
];

export function CompactTimeControl({
  mode,
  date,
  playing,
  direction,
  speedIndex,
  isCloseToLive = false,
  displayDateLabel,
  displayTimeLabel,
  dayMinutes = 0,
  onDayMinutesChange,
  dateInputValue,
  timeInputValue,
  onDateInputChange,
  onTimeInputChange,
  events = [],
  scaleMode = 'exploration',
  onChangeScaleMode,
  onApplyPreset,
  onJumpDec2026,
  onTogglePlay,
  onToggleReverse,
  onSelectSpeed,
  onStepMs,
  onSetDate,
  onReturnToLive,
  daylightQuickBar = false,
  showHourlyQuickSteps = false,
  playFullYearActive = false,
  onTogglePlayFullYear,
}: CompactTimeControlProps) {
  const [expanded, setExpanded] = useState(false);

  const year = date.getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1, 0, 0, 0);
  const yearEnd = Date.UTC(year + 1, 0, 1, 0, 0, 0);
  const yearProgress = Math.max(0, Math.min(1, (date.getTime() - yearStart) / (yearEnd - yearStart)));

  const juneSolstice = events.find((e) => e.id.includes('june') || e.shortLabel.toLowerCase().includes('jun'));
  const decSolstice = events.find((e) => e.id.includes('dec') || e.shortLabel.toLowerCase().includes('dec'));
  const marchEquinox = events.find((e) => e.id.includes('mar') || e.shortLabel.toLowerCase().includes('mar'));
  const sepEquinox = events.find((e) => e.id.includes('sep') || e.shortLabel.toLowerCase().includes('sep'));

  return (
    <div className="shrink-0 w-full bg-[#070b12] border-t border-slate-800/90 z-20">
      {/* Expandable secondary controls tray (hidden by default for minimal UI) */}
      {expanded && (
        <div className="px-2.5 md:px-4 pt-2 pb-2 border-b border-slate-800/70 bg-[#09101b] space-y-2">
          {/* Timeline Scrubber */}
          {mode === 'sky' && onDayMinutesChange ? (
            <div className="flex items-center gap-2">
              <span className="font-mono-tabular text-[10px] text-slate-500 shrink-0">00:00</span>
              <input
                type="range"
                min={0}
                max={1439}
                step={5}
                value={dayMinutes}
                onChange={(e) => onDayMinutesChange(Number(e.target.value))}
                aria-label="Observation time of day"
                className="obs-slider flex-1"
              />
              <span className="font-mono-tabular text-[10px] text-slate-500 shrink-0">24:00</span>
            </div>
          ) : (
            <div className="space-y-1">
              <input
                type="range"
                min={0}
                max={1000}
                value={Math.round(yearProgress * 1000)}
                aria-label="Annual orbital timeline"
                onChange={(e) => {
                  const frac = Number(e.target.value) / 1000;
                  onSetDate(new Date(yearStart + frac * (yearEnd - yearStart)));
                }}
                className="obs-slider"
              />
              {events.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {events.map((ev) => {
                    const colorClass =
                      ev.type === 'solstice'
                        ? 'text-amber-300'
                        : ev.type === 'equinox'
                          ? 'text-sky-300'
                          : 'text-slate-300';
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onSetDate(ev.date)}
                        title={`${ev.label}: ${formatUTC(ev.date)}`}
                        className={`text-[10px] font-mono-tabular whitespace-nowrap shrink-0 px-1 py-0.5 rounded hover:bg-slate-800 cursor-pointer ${colorClass}`}
                      >
                        {ev.shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Step & Jump Actions + Date/Time Pickers */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={onToggleReverse}
                title="Reverse playback"
                className={`h-7 px-2 rounded-md text-[10.5px] font-medium border flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  direction === -1
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'border-slate-700/70 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Rewind className="w-3 h-3" />
                <span>{direction === -1 ? 'Reverse' : 'Forward'}</span>
              </button>
              <button
                type="button"
                onClick={() => onStepMs(-30 * 86_400_000)}
                title="Step back 1 month"
                className="h-7 px-1.5 rounded-md text-[10.5px] font-mono-tabular text-slate-300 border border-slate-700/70 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                -1mo
              </button>
              <button
                type="button"
                onClick={() => onStepMs(-86_400_000)}
                title="Step back 1 day"
                className="h-7 px-1.5 rounded-md text-[10.5px] font-mono-tabular text-slate-300 border border-slate-700/70 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                -1d
              </button>
              <button
                type="button"
                onClick={() => onStepMs(-3600_000)}
                title="Step back 1 hour"
                className="h-7 px-1.5 rounded-md text-[10.5px] font-mono-tabular text-slate-300 border border-slate-700/70 hover:bg-slate-800 flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <StepBack className="w-3 h-3" />
                <span>-1h</span>
              </button>
              <button
                type="button"
                onClick={() => onStepMs(60_000)}
                title="Step forward 1 minute"
                className="h-7 px-1.5 rounded-md text-[10.5px] font-mono-tabular text-slate-300 border border-slate-700/70 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                +1m
              </button>
              <button
                type="button"
                onClick={() => onStepMs(3600_000)}
                title="Step forward 1 hour"
                className="h-7 px-1.5 rounded-md text-[10.5px] font-mono-tabular text-slate-300 border border-slate-700/70 hover:bg-slate-800 flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>+1h</span>
                <StepForward className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onStepMs(86_400_000)}
                title="Step forward 1 day"
                className="h-7 px-1.5 rounded-md text-[10.5px] font-mono-tabular text-slate-300 border border-slate-700/70 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                +1d
              </button>
              <button
                type="button"
                onClick={() => onStepMs(30 * 86_400_000)}
                title="Step forward 1 month"
                className="h-7 px-1.5 rounded-md text-[10.5px] font-mono-tabular text-slate-300 border border-slate-700/70 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                +1mo
              </button>
              {mode === 'solar-system' && (
                <button
                  type="button"
                  onClick={() => onStepMs(SIDEREAL_DAY_HOURS * 3600_000)}
                  title="Advance 1 sidereal rotation (23h 56m 4s)"
                  className="h-7 px-1.5 rounded-md text-[10.5px] font-mono-tabular text-slate-300 border border-slate-700/70 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  +Sidereal
                </button>
              )}
              {marchEquinox && (
                <button
                  type="button"
                  onClick={() => onSetDate(marchEquinox.date)}
                  className="h-7 px-2 rounded-md text-[10.5px] text-sky-200 border border-slate-700/70 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Mar Eq
                </button>
              )}
              {juneSolstice && (
                <button
                  type="button"
                  onClick={() => onSetDate(juneSolstice.date)}
                  className="h-7 px-2 rounded-md text-[10.5px] text-slate-300 border border-slate-700/70 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Jun Sol
                </button>
              )}
              {sepEquinox && (
                <button
                  type="button"
                  onClick={() => onSetDate(sepEquinox.date)}
                  className="h-7 px-2 rounded-md text-[10.5px] text-sky-200 border border-slate-700/70 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sep Eq
                </button>
              )}
              {onJumpDec2026 ? (
                <button
                  type="button"
                  onClick={onJumpDec2026}
                  className="h-7 px-2 rounded-md text-[10.5px] text-amber-200 border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Dec Sol
                </button>
              ) : (
                decSolstice && (
                  <button
                    type="button"
                    onClick={() => onSetDate(decSolstice.date)}
                    className="h-7 px-2 rounded-md text-[10.5px] text-amber-200 border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Dec Sol
                  </button>
                )
              )}
            </div>

            {/* Explicit Date & Time Inputs */}
            <div className="flex items-center gap-1.5 font-mono-tabular text-[10.5px]">
              <input
                type={mode === 'sky' ? 'date' : 'datetime-local'}
                value={dateInputValue}
                onChange={(e) => onDateInputChange(e.target.value)}
                aria-label={mode === 'sky' ? 'Observation date' : 'Simulation UTC date and time'}
                className="h-7 px-2 rounded-md bg-[#0d1421] border border-slate-700/70 text-slate-200 text-[10.5px]"
              />
              {mode === 'sky' && timeInputValue && onTimeInputChange && (
                <input
                  type="time"
                  value={timeInputValue}
                  onChange={(e) => onTimeInputChange(e.target.value)}
                  aria-label="Observation time"
                  className="h-7 px-2 rounded-md bg-[#0d1421] border border-slate-700/70 text-slate-200 text-[10.5px]"
                />
              )}
            </div>
          </div>

          {/* Solar System Scale & Camera Presets (kept inside expandable tray) */}
          {mode === 'solar-system' && (onChangeScaleMode || onApplyPreset) && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-slate-800/60">
              {onApplyPreset && (
                <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
                  <span className="text-[10px] text-slate-500 mr-1 shrink-0">View</span>
                  {CAMERA_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onApplyPreset(p.id)}
                      className="h-6 px-2 rounded text-[10.5px] text-slate-300 hover:bg-slate-800 hover:text-sky-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
              {onChangeScaleMode && (
                <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#0d1421] border border-slate-700/60 shrink-0">
                  {([
                    ['exploration', 'Exploration'],
                    ['true-scale', 'True Scale'],
                    ['educational', 'Educational'],
                  ] as Array<[ScaleMode, string]>).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChangeScaleMode(m)}
                      className={`h-6 px-2 rounded text-[10px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        scaleMode === m
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Ultra-compact Daylight seasonal quick-jump bar (single sleek 28px row) */}
      {daylightQuickBar && mode === 'solar-system' && (
        <div className="px-2 sm:px-3 h-7 border-b border-slate-800/60 bg-[#080d17] flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 shrink-0">
            {showHourlyQuickSteps && (
              <>
                <button
                  type="button"
                  onClick={() => onStepMs(-3600_000)}
                  title="Step backward 1 hour"
                  className="h-5 px-1.5 rounded text-[10px] font-mono-tabular text-sky-200 border border-sky-400/35 hover:border-sky-400/60 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  −1h
                </button>
                <button
                  type="button"
                  onClick={() => onStepMs(3600_000)}
                  title="Step forward 1 hour"
                  className="h-5 px-1.5 rounded text-[10px] font-mono-tabular text-sky-200 border border-sky-400/35 hover:border-sky-400/60 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  +1h
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onStepMs(-86_400_000)}
              title="Step backward 1 day"
              className="h-5 px-1.5 rounded text-[10px] font-mono-tabular text-slate-300 border border-slate-700/70 hover:border-sky-400/50 hover:text-white cursor-pointer whitespace-nowrap"
            >
              −1d
            </button>
            <button
              type="button"
              onClick={() => onStepMs(86_400_000)}
              title="Step forward 1 day"
              className="h-5 px-1.5 rounded text-[10px] font-mono-tabular text-slate-300 border border-slate-700/70 hover:border-sky-400/50 hover:text-white cursor-pointer whitespace-nowrap"
            >
              +1d
            </button>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {decSolstice && (
              <button
                type="button"
                onClick={() => onSetDate(decSolstice.date)}
                className="h-5 px-2 rounded text-[10px] font-medium text-amber-200 border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap"
              >
                Dec Solstice
              </button>
            )}
            {marchEquinox && (
              <button
                type="button"
                onClick={() => onSetDate(marchEquinox.date)}
                className="h-5 px-2 rounded text-[10px] font-medium text-sky-200 border border-sky-400/30 bg-sky-500/10 hover:bg-sky-500/20 cursor-pointer whitespace-nowrap"
              >
                Mar Equinox
              </button>
            )}
            {juneSolstice && (
              <button
                type="button"
                onClick={() => onSetDate(juneSolstice.date)}
                className="h-5 px-2 rounded text-[10px] font-medium text-amber-200 border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap"
              >
                Jun Solstice
              </button>
            )}
            {sepEquinox && (
              <button
                type="button"
                onClick={() => onSetDate(sepEquinox.date)}
                className="h-5 px-2 rounded text-[10px] font-medium text-sky-200 border border-sky-400/30 bg-sky-500/10 hover:bg-sky-500/20 cursor-pointer whitespace-nowrap"
              >
                Sep Equinox
              </button>
            )}
          </div>
        </div>
      )}

      {/* Primary compact control row (always fits cleanly from 320px to 1920px) */}
      <div className="px-2 sm:px-3 h-9 flex items-center justify-between gap-1.5">
        {/* Left: Play / Pause + Optional Play Full Year + Speed */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playing ? 'Pause simulation' : 'Play simulation'}
            className="h-7 min-w-[32px] px-2 sm:px-2.5 rounded-md bg-sky-500 text-slate-950 hover:bg-sky-400 flex items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors shrink-0"
          >
            {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span className="hidden sm:inline">{playing ? 'Pause' : 'Play'}</span>
          </button>

          {onTogglePlayFullYear && (
            <button
              type="button"
              onClick={onTogglePlayFullYear}
              title="Continuously animate Earth's annual revolution around the Sun"
              className={`h-7 px-2 rounded-md border text-[10.5px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                playFullYearActive && playing
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                  : 'border-amber-400/35 bg-[#0d1421] text-amber-200/90 hover:border-amber-400/70'
              }`}
            >
              <span>{playFullYearActive && playing ? 'Year Playing' : 'Play Full Year'}</span>
            </button>
          )}

          <select
            aria-label="Simulation speed"
            value={speedIndex}
            onChange={(e) => onSelectSpeed(Number(e.target.value))}
            className="h-7 px-1 sm:px-2 rounded-md bg-[#0d1421] border border-slate-700/70 text-[10.5px] font-mono-tabular text-slate-200 cursor-pointer shrink-0 max-w-[82px] sm:max-w-none"
          >
            {SPEED_OPTIONS.map((opt, idx) => (
              <option key={opt.label} value={idx}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Center: Clean Observation Time Readout (click opens date/time controls) */}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex flex-col items-center justify-center min-w-0 px-1.5 py-0.5 rounded-md hover:bg-slate-800/60 cursor-pointer transition-colors"
          title="Adjust date, time, and timeline"
        >
          <span className="font-mono-tabular text-[11px] font-medium text-slate-100 leading-none truncate max-w-full">
            {displayTimeLabel}
          </span>
          <span className="font-mono-tabular text-[9.5px] text-slate-400 leading-tight truncate max-w-full">
            {displayDateLabel}
          </span>
        </button>

        {/* Right: Now / Live button + Expand More controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onReturnToLive}
            disabled={isCloseToLive && !playing}
            title="Return to live time"
            className="h-7 px-1.5 sm:px-2 rounded-md border border-slate-700/70 hover:border-sky-400/60 disabled:opacity-40 text-[10.5px] text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden md:inline">Now</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={expanded ? 'Hide time controls' : 'More time controls'}
            className={`h-7 px-1.5 sm:px-2 rounded-md border flex items-center gap-1 text-[10.5px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              expanded
                ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                : 'border-slate-700/70 text-slate-300 hover:text-slate-100 hover:bg-slate-800/70'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span className="hidden sm:inline">Controls</span>
            {expanded ? <ChevronDown className="w-3 h-3 hidden sm:inline" /> : <ChevronUp className="w-3 h-3 hidden sm:inline" />}
          </button>
        </div>
      </div>
    </div>
  );
}
