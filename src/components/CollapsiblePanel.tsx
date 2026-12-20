import type { ReactNode } from 'react';
import { ChevronRight, X } from 'lucide-react';

interface CollapsiblePanelProps {
  title: string;
  subtitle?: string;
  accentColor?: string;
  onClose?: () => void;
  children: ReactNode;
  widthClass?: string;
  className?: string;
}

export function CollapsiblePanel({
  title,
  subtitle,
  accentColor,
  onClose,
  children,
  widthClass = 'w-[248px] xl:w-[264px]',
  className = '',
}: CollapsiblePanelProps) {
  return (
    <aside
      aria-label={title}
      className={`flex flex-col h-full min-h-0 shrink-0 ${widthClass} bg-[#080d16] border-l border-slate-800/90 overflow-hidden ${className}`}
    >
      <header className="flex items-center justify-between gap-1.5 px-3 py-2 border-b border-slate-800/80 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {accentColor && (
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: accentColor }}
              aria-hidden="true"
            />
          )}
          <div className="min-w-0">
            <h2 className="font-display text-[11.5px] font-semibold text-slate-100 truncate leading-tight">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[10px] text-slate-400 truncate leading-tight">{subtitle}</p>
            )}
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={`Collapse ${title}`}
            className="w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 cursor-pointer shrink-0 transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5 hidden lg:block" />
            <X className="w-3.5 h-3.5 lg:hidden" />
          </button>
        )}
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto obs-scroll px-3 py-2.5 space-y-2.5">
        {children}
      </div>
    </aside>
  );
}
