import {
  BarChart3,
  CalendarRange,
  ChevronRight,
  Compass,
  Info,
  Orbit,
  RotateCcw,
  Sparkles,
  Sun,
  Sunrise,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AppSection, QualityLevel } from '../app/types';
import { BottomSheet } from '../components/BottomSheet';
import { MEMORIAL_DEDICATION } from '../memorial/memorialTypes';

interface MoreMenuProps {
  open: boolean;
  section: AppSection;
  quality: QualityLevel;
  onSelectQuality: (q: QualityLevel) => void;
  onSelectSection: (s: AppSection) => void;
  onReplayEarthIntro?: () => void;
  onStartMemorial?: () => void;
  onStartSolsticeSweep?: () => void;
  memorialParticlesEnabled?: boolean;
  onToggleMemorialParticles?: () => void;
  memorialSoundEnabled?: boolean;
  onToggleMemorialSound?: () => void;
  memorialSoundVolume?: number;
  onChangeMemorialSoundVolume?: (v: number) => void;
  onClose: () => void;
}

const MENU_ITEMS: Array<{
  id: AppSection;
  title: string;
  desc: string;
  icon: typeof Orbit;
}> = [
  {
    id: 'daylight',
    title: 'Daylight Visualization',
    desc: 'Seasonal illumination, terminator, and hemispheric daylight',
    icon: Sunrise,
  },
  {
    id: 'combined-sky',
    title: 'Combined Sky',
    desc: 'Sun and Moon together from your horizon',
    icon: Sparkles,
  },
  {
    id: 'solar-system',
    title: 'Solar System',
    desc: '3D planetary orbits and scale modes',
    icon: Orbit,
  },
  {
    id: 'seasons',
    title: 'Seasonal Comparison',
    desc: 'Solstices, equinoxes, and axial tilt diagrams',
    icon: CalendarRange,
  },
  {
    id: 'data',
    title: 'Astronomical Data & Graphs',
    desc: 'Declination, daylight curves, and checks',
    icon: BarChart3,
  },
  {
    id: 'observer',
    title: 'Geographic Observer',
    desc: 'Switch sites and inspect local twilight',
    icon: Compass,
  },
];

const QUALITY_OPTIONS: Array<{ id: QualityLevel; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Battery Saver' },
  { id: 'high', label: 'High Quality' },
];

export function MoreMenu({
  open,
  section,
  quality,
  onSelectQuality,
  onSelectSection,
  onReplayEarthIntro,
  onStartMemorial,
  onStartSolsticeSweep,
  memorialParticlesEnabled = false,
  onToggleMemorialParticles,
  memorialSoundEnabled = false,
  onToggleMemorialSound,
  memorialSoundVolume = 0.28,
  onChangeMemorialSoundVolume,
  onClose,
}: MoreMenuProps) {
  return (
    <BottomSheet
      open={open}
      title="More"
      subtitle="Views, quality, and data sources"
      snap="expanded"
      allowFullScreen={false}
      bottomOffsetPx={46}
      onClose={onClose}
    >
      <div className="space-y-3">
        <div className="divide-y divide-slate-800/60">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  onClose();
                }}
                className={`w-full min-h-[42px] py-1.5 flex items-center justify-between gap-2.5 text-left cursor-pointer transition-colors ${
                  active ? 'text-sky-200' : 'text-slate-100 hover:text-sky-200'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                      active ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-800/70 text-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium truncate leading-tight">{item.title}</div>
                    <div className="text-[10px] text-slate-400 truncate leading-tight">{item.desc}</div>
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>
            );
          })}
        </div>

        <section className="pt-2.5 border-t border-slate-800/70 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-300">Rendering Quality</div>
          <div className="grid grid-cols-3 gap-1">
            {QUALITY_OPTIONS.map((opt) => {
              const selected =
                quality === opt.id || (opt.id === 'high' && quality === 'ultra');
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectQuality(opt.id)}
                  className={`h-7 px-1.5 rounded border text-center text-[10.5px] font-medium cursor-pointer transition-colors ${
                    selected
                      ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                      : 'bg-[#0c1320] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {(onReplayEarthIntro || onStartMemorial || onStartSolsticeSweep || onToggleMemorialParticles || onToggleMemorialSound) && (
          <section className="pt-2.5 border-t border-slate-800/70 space-y-1.5">
            {onReplayEarthIntro && (
              <button
                type="button"
                onClick={() => {
                  onReplayEarthIntro();
                  onClose();
                }}
                className="w-full h-9 px-3 rounded-md border border-slate-700/75 hover:border-sky-400/60 bg-[#0c1320] text-slate-200 text-[11.5px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
                <span>Replay Earth Introduction</span>
              </button>
            )}

            {onStartSolsticeSweep && (
              <button
                type="button"
                onClick={() => {
                  onStartSolsticeSweep();
                  onClose();
                }}
                className="w-full h-9 px-3 rounded-md border border-slate-700/75 hover:border-amber-400/50 bg-[#0c1320] text-slate-200 text-[11.5px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Sun className="w-3.5 h-3.5 text-amber-300" />
                <span>December Solstice Light</span>
              </button>
            )}

            {onStartMemorial && (
              <button
                type="button"
                onClick={() => {
                  onStartMemorial();
                  onClose();
                }}
                className="w-full h-9 px-3 rounded-md border border-slate-700/75 hover:border-slate-500 bg-[#0c1320] text-slate-200 text-[11.5px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-slate-300" />
                <span>{MEMORIAL_DEDICATION.modeLabel}</span>
              </button>
            )}

            {onToggleMemorialParticles && (
              <label className="min-h-[32px] flex items-center justify-between gap-2 px-1.5 rounded-md text-[11px] text-slate-300 hover:bg-slate-800/50 cursor-pointer">
                <span>Deep-space particles</span>
                <input
                  type="checkbox"
                  checked={memorialParticlesEnabled}
                  onChange={onToggleMemorialParticles}
                  className="w-3.5 h-3.5 accent-sky-400 cursor-pointer"
                />
              </label>
            )}

            {onToggleMemorialSound && (
              <div className="space-y-1">
                <label className="min-h-[32px] flex items-center justify-between gap-2 px-1.5 rounded-md text-[11px] text-slate-300 hover:bg-slate-800/50 cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    {memorialSoundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5 text-amber-200" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <span>Ambient sound</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={memorialSoundEnabled}
                    onChange={onToggleMemorialSound}
                    className="w-3.5 h-3.5 accent-amber-300 cursor-pointer"
                  />
                </label>
                {memorialSoundEnabled && onChangeMemorialSoundVolume && (
                  <div className="px-1.5 pb-1 flex items-center gap-2">
                    <span className="text-[10px] text-slate-400 shrink-0">Volume</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={memorialSoundVolume}
                      onChange={(e) => onChangeMemorialSoundVolume(Number(e.target.value))}
                      aria-label="Ambient sound volume"
                      className="obs-slider flex-1"
                    />
                    <span className="font-mono-tabular text-[10px] text-amber-200 w-8 text-right">
                      {Math.round(memorialSoundVolume * 100)}%
                    </span>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        <section className="pt-2 border-t border-slate-800/70 flex items-start gap-2 text-[10px] text-slate-400 leading-snug">
          <Info className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div>
              Astronomy Engine (VSOP87/ELP2000) · Open-Meteo Geocoding · NASA Blue/Black Marble textures.
            </div>
            <div className="text-slate-500">{MEMORIAL_DEDICATION.footerLabel}</div>
          </div>
        </section>
      </div>
    </BottomSheet>
  );
}
