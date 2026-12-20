import type { AppSection } from '../app/types';

interface TopBarProps {
  section: AppSection;
  onSelectSection: (s: AppSection) => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
}

const NAV_ITEMS: Array<{ id: AppSection; label: string }> = [
  { id: 'home', label: 'Observatory' },
  { id: 'sun-sky', label: 'Sun' },
  { id: 'moon-sky', label: 'Moon' },
  { id: 'combined-sky', label: 'Sky' },
  { id: 'solar-system', label: 'Solar System' },
  { id: 'earth', label: 'Earth' },
  { id: 'seasons', label: 'Seasons' },
  { id: 'data', label: 'Data' },
];

export function TopBar({
  section,
  onSelectSection,
  inspectorOpen,
  onToggleInspector,
}: TopBarProps) {
  const showInspectorButton =
    section === 'solar-system' ||
    section === 'earth' ||
    section === 'moon' ||
    section === 'observer';

  return (
    <header className="fixed top-0 inset-x-0 z-30 h-11 px-4 md:px-6 flex items-center justify-between gap-4 bg-[#070b12]/95 border-b border-slate-700/40">
      {/* Zone 1: Single-line brand wordmark */}
      <button
        type="button"
        onClick={() => onSelectSection('home')}
        className="font-display text-sm md:text-[15px] font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0 cursor-pointer hover:text-sky-300 transition-colors"
      >
        The Living Solar System
      </button>

      {/* Zone 2: Concise single-line navigation tabs */}
      <nav
        aria-label="Observatory views"
        className="flex items-center gap-1 md:gap-3.5 overflow-x-auto obs-scroll"
      >
        {NAV_ITEMS.map((item) => {
          const active =
            section === item.id || (item.id === 'solar-system' && section === 'moon');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`px-1.5 md:px-2 py-1 text-xs md:text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors ${
                active
                  ? 'text-sky-300 border-sky-400'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary action button */}
      {showInspectorButton ? (
        <button
          type="button"
          onClick={onToggleInspector}
          aria-expanded={inspectorOpen}
          className={`px-3 py-1.5 text-xs font-medium rounded border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            inspectorOpen
              ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
              : 'bg-slate-900/90 text-slate-200 border-slate-700/60 hover:border-slate-500'
          }`}
        >
          {inspectorOpen ? 'Hide Inspector' : 'Inspector'}
        </button>
      ) : (
        <div className="w-[78px] shrink-0 hidden sm:block" aria-hidden="true" />
      )}
    </header>
  );
}
