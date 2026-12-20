import {
  BarChart3,
  CalendarRange,
  ChevronRight,
  Compass,
  Info,
  Orbit,
  Sparkles,
  Sunrise,
} from 'lucide-react';
import type { AppSection, QualityLevel } from '../app/types';
import { BottomSheet } from '../components/BottomSheet';

interface MoreMenuProps {
  open: boolean;
  section: AppSection;
  quality: QualityLevel;
  onSelectQuality: (q: QualityLevel) => void;
  onSelectSection: (s: AppSection) => void;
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

        <section className="pt-2 border-t border-slate-800/70 flex items-start gap-2 text-[10px] text-slate-400 leading-snug">
          <Info className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
          <div>
            Astronomy Engine (VSOP87/ELP2000) · Open-Meteo Geocoding · NASA Blue/Black Marble textures.
          </div>
        </section>
      </div>
    </BottomSheet>
  );
}
