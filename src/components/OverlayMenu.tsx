import { useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import type { LayerToggles } from '../app/types';

type ToggleKey = Exclude<keyof LayerToggles, 'cloudOpacity'>;

interface OverlayMenuProps {
  layers: LayerToggles;
  onToggleLayer: (key: ToggleKey) => void;
  hidden?: boolean;
}

const OVERLAY_ITEMS: Array<{ key: ToggleKey; label: string; dotColor: string }> = [
  { key: 'orbits', label: "Earth's orbital path", dotColor: '#38bdf8' },
  { key: 'orbitalDirection', label: 'Orbital direction arrow', dotColor: '#22d3ee' },
  { key: 'axialTiltGizmo', label: 'Axial tilt & poles', dotColor: '#f59e0b' },
  { key: 'rotationArrow', label: 'Earth rotation arrow', dotColor: '#38bdf8' },
  { key: 'equator', label: 'Equator', dotColor: '#7dd3fc' },
  { key: 'tropics', label: 'Tropic lines', dotColor: '#e8b85a' },
  { key: 'polarCircles', label: 'Polar circles', dotColor: '#93c5fd' },
  { key: 'subsolarMarker', label: 'Subsolar point', dotColor: '#fbbf24' },
  { key: 'subsolarCoordinates', label: 'Subsolar coordinates', dotColor: '#fde68a' },
  { key: 'terminatorHighlight', label: 'Day-night terminator', dotColor: '#f59e0b' },
  { key: 'sunRay', label: 'Sunlight direction ray', dotColor: '#fbbf24' },
];

export function OverlayMenu({ layers, onToggleLayer, hidden = false }: OverlayMenuProps) {
  const [open, setOpen] = useState(false);

  if (hidden) return null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed left-4 bottom-28 z-20 flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#080d16]/92 border border-slate-700/50 rounded hover:border-sky-400/60 hover:text-sky-200 cursor-pointer transition-colors"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span>Overlays</span>
      </button>
    );
  }

  return (
    <div className="fixed left-4 bottom-28 z-20 w-[228px] bg-[#080d16]/95 border border-slate-700/50 rounded-md overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800/90">
        <span className="font-display text-[11px] font-semibold text-slate-100">
          Globe Overlays
        </span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close overlays menu"
          className="p-0.5 text-slate-400 hover:text-slate-100 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="p-2 space-y-0.5">
        {OVERLAY_ITEMS.map((item) => {
          const disabled = item.key === 'subsolarCoordinates' && !layers.subsolarMarker;
          return (
            <label
              key={item.key}
              className={`flex items-center justify-between gap-2 px-2 py-1 rounded text-[11px] transition-colors ${
                disabled
                  ? 'text-slate-500 cursor-not-allowed'
                  : 'text-slate-200 hover:bg-slate-800/60 cursor-pointer'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: item.dotColor,
                    opacity: layers[item.key] && !disabled ? 0.95 : 0.28,
                  }}
                />
                <span className="truncate">{item.label}</span>
              </span>
              <input
                type="checkbox"
                checked={layers[item.key]}
                disabled={disabled}
                onChange={() => onToggleLayer(item.key)}
                className="accent-sky-400 cursor-pointer disabled:cursor-not-allowed"
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}
