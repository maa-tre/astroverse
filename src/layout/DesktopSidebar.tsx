import {
  BarChart3,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Compass,
  Globe,
  Home,
  Moon,
  Orbit,
  Sparkles,
  Sun,
  Sunrise,
} from 'lucide-react';
import type { AppSection } from '../app/types';

interface DesktopSidebarProps {
  section: AppSection;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectSection: (s: AppSection) => void;
}

const PRIMARY_ITEMS: Array<{ id: AppSection; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'earth', label: 'Earth', icon: Globe },
  { id: 'sun-sky', label: 'Sun Sky', icon: Sun },
  { id: 'moon-sky', label: 'Moon Sky', icon: Moon },
  { id: 'combined-sky', label: 'Combined', icon: Sparkles },
];

const SECONDARY_ITEMS: Array<{ id: AppSection; label: string; icon: typeof Home }> = [
  { id: 'daylight', label: 'Daylight Viz', icon: Sunrise },
  { id: 'solar-system', label: 'Solar System', icon: Orbit },
  { id: 'observer', label: 'Observer', icon: Compass },
  { id: 'seasons', label: 'Seasons', icon: CalendarRange },
  { id: 'data', label: 'Data & Plots', icon: BarChart3 },
];

export function DesktopSidebar({
  section,
  collapsed,
  onToggleCollapse,
  onSelectSection,
}: DesktopSidebarProps) {
  return (
    <aside
      aria-label="Observatory navigation"
      className={`hidden lg:flex flex-col shrink-0 h-full bg-[#060a11] border-r border-slate-800/80 transition-[width] duration-150 select-none ${
        collapsed ? 'w-[46px]' : 'w-[164px]'
      }`}
    >
      <div className="flex-1 overflow-y-auto obs-scroll py-2 px-1.5 space-y-3">
        <div className="space-y-0.5">
          {!collapsed && (
            <div className="px-2 pb-1 text-[9.5px] font-medium text-slate-500">
              Observe
            </div>
          )}
          {PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={collapsed ? item.label : undefined}
                onClick={() => onSelectSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full h-8 px-2 rounded-md flex items-center gap-2 text-[11.5px] font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-500/15 text-sky-200'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                } ${collapsed ? 'justify-center px-0' : ''}`}
              >
                <Icon className="w-[15px] h-[15px] shrink-0" strokeWidth={active ? 2 : 1.6} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-slate-800/70 space-y-0.5">
          {!collapsed && (
            <div className="px-2 pb-1 text-[9.5px] font-medium text-slate-500">
              Explore
            </div>
          )}
          {SECONDARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              section === item.id || (item.id === 'solar-system' && section === 'moon');
            return (
              <button
                key={item.id}
                type="button"
                title={collapsed ? item.label : undefined}
                onClick={() => onSelectSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full h-8 px-2 rounded-md flex items-center gap-2 text-[11.5px] font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-500/15 text-sky-200'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                } ${collapsed ? 'justify-center px-0' : ''}`}
              >
                <Icon className="w-[15px] h-[15px] shrink-0" strokeWidth={active ? 2 : 1.6} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sidebar Collapse Toggle */}
      <div className="p-1.5 border-t border-slate-800/70 shrink-0">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          className={`w-full h-7 rounded-md flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 cursor-pointer transition-colors ${
            collapsed ? 'justify-center px-0' : 'px-2'
          }`}
        >
          {collapsed ? (
            <ChevronRight className="w-3.5 h-3.5" />
          ) : (
            <>
              <ChevronLeft className="w-3.5 h-3.5" />
              <span className="truncate">Collapse</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
