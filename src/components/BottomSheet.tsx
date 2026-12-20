import { useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Maximize2, Minimize2, X } from 'lucide-react';

export type SheetSnap = 'compact' | 'expanded' | 'fullscreen';

interface BottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  snap?: SheetSnap;
  onSnapChange?: (snap: SheetSnap) => void;
  onClose: () => void;
  children: ReactNode;
  allowFullScreen?: boolean;
  /** Offset from bottom (e.g. above mobile bottom nav bar) */
  bottomOffsetPx?: number;
  className?: string;
}

const SNAP_MAX_HEIGHT: Record<SheetSnap, string> = {
  compact: '38dvh',
  expanded: '64dvh',
  fullscreen: 'calc(100dvh - var(--header-h) - var(--safe-top) - 8px)',
};

export function BottomSheet({
  open,
  title,
  subtitle,
  snap = 'expanded',
  onSnapChange,
  onClose,
  children,
  allowFullScreen = true,
  bottomOffsetPx = 0,
  className = '',
}: BottomSheetProps) {
  const dragStartYRef = useRef<number | null>(null);
  const [dragOffset, setDragOffset] = useState(0);

  if (!open) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.clientY;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = e.clientY - dragStartYRef.current;
    // Allow downward pull smoothly and slight upward resistance
    setDragOffset(dy > 0 ? dy : Math.max(-48, dy * 0.35));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = e.clientY - dragStartYRef.current;
    dragStartYRef.current = null;
    setDragOffset(0);

    if (dy > 90) {
      if (snap === 'fullscreen' && onSnapChange) onSnapChange('expanded');
      else if (snap === 'expanded' && onSnapChange) onSnapChange('compact');
      else onClose();
    } else if (dy < -42 && onSnapChange) {
      if (snap === 'compact') onSnapChange('expanded');
      else if (snap === 'expanded' && allowFullScreen) onSnapChange('fullscreen');
    }
  };

  const cycleSnap = () => {
    if (!onSnapChange) return;
    if (snap === 'compact') onSnapChange('expanded');
    else if (snap === 'expanded') onSnapChange(allowFullScreen ? 'fullscreen' : 'compact');
    else onSnapChange('compact');
  };

  return (
    <>
      {/* Dim scrim only on fullscreen or expanded modal state */}
      {snap === 'fullscreen' && (
        <div
          className={`fixed inset-0 z-40 bg-black/60 ${className}`}
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <div
        style={{ bottom: `${bottomOffsetPx}px` }}
        className={`pointer-events-none fixed inset-x-0 z-40 flex justify-center ${className}`}
      >
        <section
          role="dialog"
          aria-modal={snap === 'fullscreen'}
          aria-label={title}
          style={{
            maxHeight: SNAP_MAX_HEIGHT[snap],
            transform: `translate3d(0, ${Math.max(0, dragOffset)}px, 0)`,
          }}
          className="obs-sheet-panel pointer-events-auto w-full lg:max-w-md flex flex-col bg-[#080d16] border-t lg:border-x border-slate-700/60 rounded-t-[12px] shadow-[0_-10px_28px_rgba(0,0,0,0.55)] overflow-hidden"
        >
        {/* Drag handle zone */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="flex flex-col items-center pt-1.5 pb-1 px-3 cursor-grab active:cursor-grabbing select-none shrink-0 touch-none"
        >
          <span className="w-8 h-[3px] rounded-full bg-slate-600/70" aria-hidden="true" />
        </div>

        {/* Sheet Header */}
        <header className="flex items-center justify-between gap-1.5 px-3 pb-1.5 border-b border-slate-800/80 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-xs font-semibold text-slate-100 truncate leading-tight">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[10px] text-slate-400 truncate leading-tight">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            {onSnapChange && (
              <button
                type="button"
                onClick={cycleSnap}
                aria-label={snap === 'fullscreen' ? 'Minimize panel' : 'Expand panel'}
                className="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 cursor-pointer"
              >
                {snap === 'fullscreen' ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : snap === 'expanded' ? (
                  allowFullScreen ? <Maximize2 className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Scrollable Sheet Content */}
        <div className="flex-1 min-h-0 overflow-y-auto obs-scroll px-3 py-2.5 pb-[calc(0.625rem+var(--safe-bottom))]">
          {children}
        </div>
        </section>
      </div>
    </>
  );
}
