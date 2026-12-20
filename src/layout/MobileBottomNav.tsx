import { Globe, Home, Menu, Moon, Sun } from 'lucide-react';
import type { AppSection } from '../app/types';

interface MobileBottomNavProps {
  section: AppSection;
  moreOpen: boolean;
  onSelectSection: (s: AppSection) => void;
  onOpenMore: () => void;
}

const SECONDARY_SECTIONS: AppSection[] = [
  'daylight',
  'combined-sky',
  'solar-system',
  'seasons',
  'data',
  'observer',
  'moon',
];

export function MobileBottomNav({
  section,
  moreOpen,
  onSelectSection,
  onOpenMore,
}: MobileBottomNavProps) {
  const isMoreActive = moreOpen || SECONDARY_SECTIONS.includes(section);

  const items: Array<{
    id: string;
    label: string;
    active: boolean;
    icon: typeof Home;
    onClick: () => void;
  }> = [
    {
      id: 'home',
      label: 'Home',
      active: !moreOpen && section === 'home',
      icon: Home,
      onClick: () => onSelectSection('home'),
    },
    {
      id: 'earth',
      label: 'Earth',
      active: !moreOpen && section === 'earth',
      icon: Globe,
      onClick: () => onSelectSection('earth'),
    },
    {
      id: 'sun-sky',
      label: 'Sun',
      active: !moreOpen && section === 'sun-sky',
      icon: Sun,
      onClick: () => onSelectSection('sun-sky'),
    },
    {
      id: 'moon-sky',
      label: 'Moon',
      active: !moreOpen && section === 'moon-sky',
      icon: Moon,
      onClick: () => onSelectSection('moon-sky'),
    },
    {
      id: 'more',
      label: 'More',
      active: isMoreActive,
      icon: Menu,
      onClick: onOpenMore,
    },
  ];

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="lg:hidden shrink-0 w-full bg-[#060a11] border-t border-slate-800/80 pb-safe z-30"
    >
      <div className="grid grid-cols-5 h-[46px] items-center">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                item.active ? 'text-sky-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-[16px] h-[16px]" strokeWidth={item.active ? 2 : 1.6} />
              <span className="text-[9.5px] font-medium leading-none tracking-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
