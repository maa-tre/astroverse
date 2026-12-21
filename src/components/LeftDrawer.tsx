import { ChevronDown, RotateCcw, Sparkles, Sun, Volume2, VolumeX } from 'lucide-react';
import type {
  BodyId,
  LayerToggles,
  QualityLevel,
  ReferenceFrame,
} from '../app/types';
import { BODIES, BODY_ORDER } from '../app/constants';
import { MEMORIAL_DEDICATION } from '../memorial/memorialTypes';

export interface ViewSettingsContentProps {
  selectedBody: BodyId;
  onSelectBody: (id: BodyId, focus?: boolean) => void;
  frame: ReferenceFrame;
  onChangeFrame: (f: ReferenceFrame) => void;
  layers: LayerToggles;
  onToggleLayer: (k: Exclude<keyof LayerToggles, 'cloudOpacity'>) => void;
  onChangeCloudOpacity: (opacity: number) => void;
  quality: QualityLevel;
  onChangeQuality: (q: QualityLevel) => void;
  onReplayEarthIntro?: () => void;
  onStartMemorial?: () => void;
  onStartSolsticeSweep?: () => void;
  memorialParticlesEnabled?: boolean;
  onToggleMemorialParticles?: () => void;
  memorialSoundEnabled?: boolean;
  onToggleMemorialSound?: () => void;
  memorialSoundVolume?: number;
  onChangeMemorialSoundVolume?: (v: number) => void;
  onCloseAfterSelect?: () => void;
}

const FRAME_OPTIONS: Array<{ id: ReferenceFrame; label: string; note: string }> = [
  { id: 'heliocentric', label: 'Heliocentric', note: 'Sun-centered J2000 Ecliptic' },
  { id: 'barycentric', label: 'Barycentric', note: 'Solar System center of mass' },
  { id: 'geocentric', label: 'Geocentric', note: 'Earth-centered reference frame' },
  { id: 'topocentric', label: 'Topocentric', note: 'Centered on observer site' },
];

const ESSENTIAL_LAYERS: Array<{
  key: Exclude<keyof LayerToggles, 'cloudOpacity'>;
  label: string;
}> = [
  { key: 'orbits', label: 'Orbital path' },
  { key: 'orbitalDirection', label: 'Orbital direction arrow' },
  { key: 'axialTiltGizmo', label: 'Axial tilt & poles' },
  { key: 'rotationArrow', label: 'Earth rotation arrow' },
  { key: 'equator', label: 'Equator (0°)' },
  { key: 'tropics', label: 'Tropics (±23.44°)' },
  { key: 'polarCircles', label: 'Polar circles (±66.56°)' },
  { key: 'subsolarMarker', label: 'Subsolar point' },
  { key: 'subsolarCoordinates', label: 'Subsolar coordinates' },
  { key: 'labels', label: 'Labels' },
  { key: 'sunRay', label: 'Sunlight ray' },
];

const SURFACE_LAYERS: Array<{
  key: Exclude<keyof LayerToggles, 'cloudOpacity'>;
  label: string;
}> = [
  { key: 'dayNightShading', label: 'Day/night shading' },
  { key: 'clouds', label: 'Cloud layer' },
  { key: 'cityLights', label: 'City lights' },
  { key: 'atmosphere', label: 'Atmosphere' },
  { key: 'terminatorHighlight', label: 'Terminator highlight' },
];

const ADVANCED_GUIDE_LAYERS: Array<{
  key: Exclude<keyof LayerToggles, 'cloudOpacity'>;
  label: string;
}> = [
  { key: 'latLonGrid', label: 'Celestial / lat-lon grid' },
  { key: 'meridians', label: 'Prime Meridian & Date Line' },
  { key: 'equatorialPlane', label: 'Equatorial plane disc' },
  { key: 'eclipticPlane', label: 'Ecliptic plane grid' },
  { key: 'vectors', label: 'Velocity & Sun–Earth vector' },
];

const QUALITY_OPTIONS: Array<{ id: QualityLevel; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Battery Saver' },
  { id: 'high', label: 'High Quality' },
];

/**
 * Reusable View Settings & Object Selector content organized with progressive disclosure.
 * Renders cleanly inside a BottomSheet on mobile or CollapsiblePanel on desktop.
 */
export function ViewSettingsContent({
  selectedBody,
  onSelectBody,
  frame,
  onChangeFrame,
  layers,
  onToggleLayer,
  onChangeCloudOpacity,
  quality,
  onChangeQuality,
  onReplayEarthIntro,
  onStartMemorial,
  onStartSolsticeSweep,
  memorialParticlesEnabled = false,
  onToggleMemorialParticles,
  memorialSoundEnabled = false,
  onToggleMemorialSound,
  memorialSoundVolume = 0.28,
  onChangeMemorialSoundVolume,
  onCloseAfterSelect,
}: ViewSettingsContentProps) {
  return (
    <div className="space-y-2.5">
      {/* Celestial Object Focus */}
      <section>
        <h3 className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mb-1.5">Focus object</h3>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-1">
          {BODY_ORDER.map((id) => {
            const b = BODIES[id];
            const active = selectedBody === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSelectBody(id, true);
                  onCloseAfterSelect?.();
                }}
                className={`min-h-[28px] px-2 rounded-md flex items-center gap-1.5 text-left text-[10.5px] cursor-pointer transition-colors border ${
                  active
                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                    : 'bg-[#0c1320] border-slate-800/80 text-slate-300 hover:border-slate-600'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: b.color }}
                />
                <span className="truncate">{b.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Essential Overlays */}
      <section className="pt-2 border-t border-slate-800/80">
        <h3 className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mb-1">View overlays</h3>
        <div className="space-y-0.5">
          {ESSENTIAL_LAYERS.map((item) => {
            const disabled = item.key === 'subsolarCoordinates' && !layers.subsolarMarker;
            return (
              <label
                key={item.key}
                className={`min-h-[28px] flex items-center justify-between gap-2 px-1.5 rounded-md text-[11px] ${
                  disabled
                    ? 'text-slate-500 cursor-not-allowed'
                    : 'text-slate-200 hover:bg-slate-800/50 cursor-pointer'
                }`}
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={layers[item.key]}
                  disabled={disabled}
                  onChange={() => onToggleLayer(item.key)}
                  className="w-3.5 h-3.5 accent-sky-400 cursor-pointer disabled:cursor-not-allowed"
                />
              </label>
            );
          })}
        </div>
      </section>

      {/* Atmosphere & Surface */}
      <details className="obs-details pt-1.5 border-t border-slate-800/80">
        <summary className="py-1 flex items-center justify-between text-[11px] font-medium text-slate-300 hover:text-slate-100">
          <span>Atmosphere &amp; surface</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </summary>
        <div className="pt-0.5 space-y-0.5">
          {SURFACE_LAYERS.map((item) => {
            const checked = layers[item.key];
            return (
              <div key={item.key}>
                <label className="min-h-[28px] flex items-center justify-between gap-2 px-1.5 rounded-md text-[11px] text-slate-200 hover:bg-slate-800/50 cursor-pointer">
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleLayer(item.key)}
                    className="w-3.5 h-3.5 accent-sky-400 cursor-pointer"
                  />
                </label>
                {item.key === 'clouds' && checked && (
                  <div className="px-1.5 pt-0.5 pb-1.5 flex items-center gap-2">
                    <span className="text-[10px] text-slate-400 shrink-0">Opacity</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={layers.cloudOpacity}
                      onChange={(e) => onChangeCloudOpacity(Number(e.target.value))}
                      aria-label="Cloud layer opacity"
                      className="obs-slider flex-1"
                    />
                    <span className="font-mono-tabular text-[10px] text-sky-300 w-8 text-right">
                      {Math.round(layers.cloudOpacity * 100)}%
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </details>

      {/* Advanced Astronomical Guides & Rendering Quality */}
      <details className="obs-details pt-1.5 border-t border-slate-800/80">
        <summary className="py-1 flex items-center justify-between text-[11px] font-medium text-slate-400 hover:text-slate-200">
          <span>Advanced settings</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
        </summary>
        <div className="pt-1.5 space-y-2.5">
          {/* Reference Frame */}
          <div className="space-y-1">
            <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">Reference frame</div>
            {FRAME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeFrame(opt.id)}
                className={`w-full text-left px-2 py-1.5 rounded-md text-[11px] cursor-pointer border transition-colors ${
                  frame === opt.id
                    ? 'bg-amber-500/15 border-amber-400/45 text-amber-200'
                    : 'border-slate-800 text-slate-300 hover:bg-slate-800/60'
                }`}
              >
                <div className="font-medium leading-tight">{opt.label}</div>
                <div className="text-[10px] text-slate-400 leading-tight">{opt.note}</div>
              </button>
            ))}
          </div>

          {/* Extra Reference Grids */}
          <div className="space-y-0.5">
            <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mb-0.5">Additional guides</div>
            {ADVANCED_GUIDE_LAYERS.map((item) => (
              <label
                key={item.key}
                className="min-h-[28px] flex items-center justify-between gap-2 px-1.5 rounded-md text-[11px] text-slate-300 hover:bg-slate-800/50 cursor-pointer"
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={layers[item.key]}
                  onChange={() => onToggleLayer(item.key)}
                  className="w-3.5 h-3.5 accent-sky-400 cursor-pointer"
                />
              </label>
            ))}
          </div>

          {/* Rendering Quality */}
          <div className="space-y-1">
            <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">Rendering quality</div>
            <div className="grid grid-cols-3 gap-1">
              {QUALITY_OPTIONS.map((opt) => {
                const selected =
                  quality === opt.id || (opt.id === 'high' && quality === 'ultra');
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeQuality(opt.id)}
                    className={`h-7 px-1.5 rounded-md text-[10.5px] font-medium cursor-pointer border transition-colors ${
                      selected
                        ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                        : 'border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {onReplayEarthIntro && (
            <button
              type="button"
              onClick={() => {
                onReplayEarthIntro();
                onCloseAfterSelect?.();
              }}
              className="w-full h-8 px-2.5 rounded-md border border-slate-700/75 hover:border-sky-400/60 bg-[#0c1320] text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
              <span>Replay Earth Introduction</span>
            </button>
          )}

          {(onStartMemorial || onStartSolsticeSweep || onToggleMemorialParticles || onToggleMemorialSound) && (
            <div className="pt-2 border-t border-slate-800/75 space-y-1.5">
              <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                Dedication &amp; solstice light
              </div>

              {onStartSolsticeSweep && (
                <button
                  type="button"
                  onClick={() => {
                    onStartSolsticeSweep();
                    onCloseAfterSelect?.();
                  }}
                  className="w-full h-8 px-2.5 rounded-md border border-slate-700/75 hover:border-amber-400/50 bg-[#0c1320] text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
                    onCloseAfterSelect?.();
                  }}
                  className="w-full h-8 px-2.5 rounded-md border border-slate-700/75 hover:border-slate-500 bg-[#0c1320] text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-slate-300" />
                  <span>{MEMORIAL_DEDICATION.replayLabel}</span>
                </button>
              )}

              {onToggleMemorialParticles && (
                <label className="min-h-[28px] flex items-center justify-between gap-2 px-1.5 rounded-md text-[11px] text-slate-300 hover:bg-slate-800/50 cursor-pointer">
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
                  <label className="min-h-[28px] flex items-center justify-between gap-2 px-1.5 rounded-md text-[11px] text-slate-300 hover:bg-slate-800/50 cursor-pointer">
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

              <p className="pt-1 px-1.5 text-[10px] text-slate-500 leading-snug">
                {MEMORIAL_DEDICATION.footerLabel}
              </p>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
