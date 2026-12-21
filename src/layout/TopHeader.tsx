import { ArrowLeft, Info, MapPin, SlidersHorizontal } from 'lucide-react';
import type { AppSection, ObserverLocation } from '../app/types';
import { formatLocalTime12, resolveTimeZone } from '../utils/timeZone';
import { MEMORIAL_DEDICATION } from '../memorial/memorialTypes';

interface TopHeaderProps {
  section: AppSection;
  location: ObserverLocation | null;
  liveNowMs: number;
  inspectorOpen: boolean;
  onSelectSection: (s: AppSection) => void;
  onOpenLocationPicker: () => void;
  onToggleInspector?: () => void;
  onOpenViewSettings?: () => void;
}

const SECTION_TITLES: Record<AppSection, string> = {
  home: 'Observatory',
  'sun-sky': 'Sun',
  'moon-sky': 'Moon',
  'combined-sky': 'Combined Sky',
  'solar-system': 'Solar System',
  earth: 'Earth',
  daylight: 'Daylight Visualization',
  moon: 'Earth–Moon',
  seasons: 'Seasons',
  observer: 'Observer',
  data: 'Data & Plots',
};

export function TopHeader({
  section,
  location,
  liveNowMs,
  inspectorOpen,
  onSelectSection,
  onOpenLocationPicker,
  onToggleInspector,
  onOpenViewSettings,
}: TopHeaderProps) {
  const isHome = section === 'home';
  const showSolarInspector =
    section === 'solar-system' ||
    section === 'earth' ||
    section === 'daylight' ||
    section === 'moon' ||
    section === 'observer';
  const showSkyControls =
    section === 'sun-sky' || section === 'moon-sky' || section === 'combined-sky';

  const tz = location ? resolveTimeZone(location.ianaTimeZone, location.lonDeg) : null;
  const liveClockShort = tz ? formatLocalTime12(new Date(liveNowMs), tz, false) : null;

  return (
    <header className="shrink-0 w-full bg-[#060a11] border-b border-slate-800/80 pt-safe z-30">
      <div className="h-[40px] px-2.5 sm:px-3.5 flex items-center justify-between gap-2">
        {/* Left Zone */}
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          {!isHome && (
            <button
              type="button"
              onClick={() => onSelectSection('home')}
              aria-label="Back to Observatory home"
              className="lg:hidden w-8 h-8 -ml-1 flex items-center justify-center rounded text-slate-300 hover:text-slate-100 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectSection('home')}
            className={`font-display font-semibold tracking-tight text-slate-100 hover:text-sky-300 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              isHome ? 'text-[13px] lg:text-[13.5px]' : 'hidden lg:inline-block text-[13.5px]'
            }`}
          >
            Living Solar System
          </button>
          {!isHome && (
            <span className="lg:hidden font-display text-[13px] font-semibold text-slate-100 truncate">
              {SECTION_TITLES[section]}
            </span>
          )}
        </div>

        {/* Center Zone (Desktop): Location & Live Clock */}
        <div className="hidden lg:flex items-center justify-center min-w-0">
          {location && liveClockShort ? (
            <button
              type="button"
              onClick={onOpenLocationPicker}
              className="h-7 flex items-center gap-1.5 px-2 rounded text-[11px] text-slate-300 hover:bg-slate-800/60 hover:text-slate-100 cursor-pointer transition-colors max-w-md min-w-0"
              title="Change observation location"
            >
              <MapPin className="w-3 h-3 text-sky-400 shrink-0" />
              <span className="truncate font-medium">{location.name}</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-mono-tabular text-slate-200 whitespace-nowrap shrink-0">
                {liveClockShort}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenLocationPicker}
              className="h-7 flex items-center gap-1 px-2 rounded text-[11px] text-slate-400 hover:text-sky-200 hover:bg-slate-800/60 cursor-pointer transition-colors whitespace-nowrap"
            >
              <MapPin className="w-3 h-3 shrink-0" />
              <span>Set location</span>
            </button>
          )}
        </div>

        {/* Right Zone */}
        <div className="flex items-center justify-end gap-1 shrink-0">
          {showSolarInspector && (
            <>
              {onOpenViewSettings && (
                <button
                  type="button"
                  onClick={onOpenViewSettings}
                  aria-label="View settings"
                  className="h-7 px-2 rounded border border-slate-700/65 text-[11px] font-medium text-slate-200 hover:border-slate-500 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span className="hidden sm:inline">View</span>
                </button>
              )}
              {onToggleInspector && (
                <button
                  type="button"
                  onClick={onToggleInspector}
                  aria-expanded={inspectorOpen}
                  className={`h-7 px-2 rounded border text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    inspectorOpen
                      ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                      : 'border-slate-700/65 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <Info className="w-3 h-3 lg:hidden" />
                  <span className="hidden lg:inline">
                    {inspectorOpen ? 'Hide Info' : 'Inspector'}
                  </span>
                </button>
              )}
            </>
          )}

          {showSkyControls && onOpenViewSettings && (
            <button
              type="button"
              onClick={onOpenViewSettings}
              className="h-7 px-2 rounded border border-slate-700/65 text-[11px] font-medium text-slate-200 hover:border-slate-500 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          )}

          {isHome && location && (
            <button
              type="button"
              onClick={onOpenLocationPicker}
              className="lg:hidden h-7 px-2 rounded border border-slate-700/65 text-[11px] text-slate-200 flex items-center gap-1 cursor-pointer max-w-[132px] min-w-0"
              aria-label="Change observation location"
            >
              <MapPin className="w-3 h-3 text-sky-400 shrink-0" />
              <span className="truncate">{location.name}</span>
            </button>
          )}
        </div>
      </div>
      <div className="h-[19px] px-3 bg-[#04070d] border-t border-slate-800/50 flex items-center justify-center">
        <span className="text-[9.5px] sm:text-[10px] font-light tracking-[0.12em] text-slate-400/90 truncate">
          {MEMORIAL_DEDICATION.footerLabel}
        </span>
      </div>
    </header>
  );
}
