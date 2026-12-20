/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BarChart2, Crosshair, Maximize2, Minus, Plus, Sun } from 'lucide-react';
import type {
  AppSection,
  BodyId,
  CameraPreset,
  DaylightVizSettings,
  ExperimentOverrides,
  LayerToggles,
  ObserverLocation,
  QualityLevel,
  ReferenceFrame,
  ScaleMode,
} from './app/types';
import { BODIES, DEFAULT_LAYERS, PRESET_LOCATIONS, SPEED_OPTIONS } from './app/constants';
import { clampSupportedDate, formatUTC } from './astronomy/JulianDate';
import { getAnnualEvents, getDecember2026Solstice } from './astronomy/AstronomicalEvents';
import { getScaleProfile } from './engine/ScaleManager';
import { ObservatoryEngine, type ProjectedLabel } from './scene/ObservatoryEngine';
import { TopHeader } from './layout/TopHeader';
import { DesktopSidebar } from './layout/DesktopSidebar';
import { MobileBottomNav } from './layout/MobileBottomNav';
import { MoreMenu } from './layout/MoreMenu';
import { Dashboard } from './dashboard/Dashboard';
import { SkyObservatoryView } from './components/SkyObservatoryView';
import type { SkyObservatoryMode } from './objects/SkyDomeScene';
import { ViewSettingsContent } from './components/LeftDrawer';
import { InspectorContent } from './components/RightInspector';
import { ObserverView } from './components/ObserverView';
import { SeasonsView } from './components/SeasonsView';
import { DataGraphsView } from './components/DataGraphsView';
import { CompactTimeControl } from './components/CompactTimeControl';
import { CollapsiblePanel } from './components/CollapsiblePanel';
import { BottomSheet, type SheetSnap } from './components/BottomSheet';
import { DaylightNightBar } from './components/DaylightNightBar';
import { DaylightVizPanel } from './components/DaylightVizPanel';
import { clearSavedLocation, loadSavedLocation, saveLocation } from './utils/geocoding';

const DEFAULT_OVERRIDES: ExperimentOverrides = {
  active: false,
  label: null,
  axialTiltDeg: null,
  rotationRateMultiplier: 1,
  forceCircularOrbit: false,
  exaggeratePrecession: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ObservatoryEngine | null>(null);
  const pendingPresetRef = useRef<CameraPreset | null>(null);

  const initialNowRef = useRef<number>(Date.now());
  const initialSavedLocationRef = useRef<ObserverLocation | null>(loadSavedLocation());

  // Authoritative double-precision Observation Time independent of frame rate
  const simTimeMsRef = useRef<number>(initialNowRef.current);

  const [location, setLocation] = useState<ObserverLocation | null>(initialSavedLocationRef.current);
  const [changingLocation, setChangingLocation] = useState<boolean>(false);

  const [section, setSection] = useState<AppSection>('home');
  const [selectedBody, setSelectedBody] = useState<BodyId>('earth');
  const [frame, setFrame] = useState<ReferenceFrame>('heliocentric');
  const [scaleMode, setScaleMode] = useState<ScaleMode>('exploration');
  const [quality, setQuality] = useState<QualityLevel>('auto');
  const [layers, setLayers] = useState<LayerToggles>(DEFAULT_LAYERS);
  const [observer, setObserver] = useState<ObserverLocation>(
    initialSavedLocationRef.current ?? PRESET_LOCATIONS[0]
  );
  const [overrides, setOverrides] = useState<ExperimentOverrides>(DEFAULT_OVERRIDES);

  // Live real-world clock strictly decoupled from Observation Time playback
  const [liveNowMs, setLiveNowMs] = useState<number>(initialNowRef.current);

  const [uiDateMs, setUiDateMs] = useState<number>(initialNowRef.current);
  const [playing, setPlaying] = useState<boolean>(false);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [speedIndex, setSpeedIndex] = useState<number>(3); // 1 day/s default when user hits Play

  // Responsive navigation & panel states
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [moreOpen, setMoreOpen] = useState<boolean>(false);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState<boolean>(false);
  const [mobileInspectorSnap, setMobileInspectorSnap] = useState<SheetSnap>('expanded');
  const [viewSettingsOpen, setViewSettingsOpen] = useState<boolean>(false);
  const [skyViewSettingsOpen, setSkyViewSettingsOpen] = useState<boolean>(false);
  const [standOnEarthMode, setStandOnEarthMode] = useState<boolean>(false);
  const [daylightViz, setDaylightViz] = useState<DaylightVizSettings>({
    daylightOverlay: false,
    twilightBands: true,
    polarShading: true,
    subsolarLatLine: true,
    watchMoveActive: false,
    highlightedLatDeg: null,
  });
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const isSkySection =
    section === 'sun-sky' || section === 'moon-sky' || section === 'combined-sky';
  const showSolarEngine = section !== 'home' && !isSkySection;
  const showOverlayModal = section === 'seasons' || section === 'data';

  // Keep refs synced for playback loop without re-initializing WebGL
  const playingRef = useRef(playing);
  const dirRef = useRef(direction);
  const speedRef = useRef(SPEED_OPTIONS[speedIndex].secondsPerSec);
  const latestStateRef = useRef({
    selectedBody,
    frame,
    scaleMode,
    quality,
    layers,
    observer,
    overrides,
    standOnEarthMode,
    showObserverPin: section === 'observer',
    isolatedEarthMode: section === 'daylight',
    daylightViz,
  });

  useEffect(() => {
    playingRef.current = playing;
    dirRef.current = direction;
    speedRef.current = SPEED_OPTIONS[speedIndex].secondsPerSec;
  }, [playing, direction, speedIndex]);

  useEffect(() => {
    latestStateRef.current = {
      selectedBody,
      frame,
      scaleMode,
      quality,
      layers,
      observer,
      overrides,
      standOnEarthMode,
      showObserverPin: section === 'observer',
      isolatedEarthMode: section === 'daylight',
      daylightViz,
    };
  }, [
    selectedBody,
    frame,
    scaleMode,
    quality,
    layers,
    observer,
    overrides,
    standOnEarthMode,
    section,
    daylightViz,
  ]);

  // Independent real-world 1Hz clock for Local Clock and Solstice Countdown
  useEffect(() => {
    const id = window.setInterval(() => {
      setLiveNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const activeDate = useMemo(() => new Date(uiDateMs), [uiDateMs]);
  const activeYear = activeDate.getUTCFullYear();
  const annualEvents = useMemo(() => getAnnualEvents(activeYear), [activeYear]);
  const scaleProfile = useMemo(() => getScaleProfile(scaleMode), [scaleMode]);

  // Mount Three.js ObservatoryEngine only when a Solar System 3D section is active (single active WebGL context)
  useEffect(() => {
    if (!showSolarEngine) return;
    const container = mountRef.current;
    if (!container) return;

    const snap = latestStateRef.current;
    setContextLost(false);

    const engine = new ObservatoryEngine(
      container,
      {
        dateMs: simTimeMsRef.current,
        selectedBody: snap.selectedBody,
        frame: snap.frame,
        scaleMode: snap.scaleMode,
        quality: snap.quality,
        layers: snap.layers,
        observer: snap.observer,
        overrides: snap.overrides,
        standOnEarthMode: snap.standOnEarthMode,
        showObserverPin: snap.showObserverPin,
        isolatedEarthMode: snap.isolatedEarthMode,
        daylightViz: snap.daylightViz,
      },
      () => simTimeMsRef.current,
      {
        onSelectBody: (id) => {
          if (!id) return;
          setSelectedBody(id);
          if (window.innerWidth >= 1024) setInspectorOpen(true);
          else {
            setMobileInspectorSnap('compact');
            setMobileInspectorOpen(true);
          }
        },
        onPickLocation: (latDeg, lonDeg) => {
          const approxTz = Math.round(lonDeg / 15);
          setObserver({
            name: `Picked (${latDeg.toFixed(1)}°, ${lonDeg.toFixed(1)}°)`,
            latDeg,
            lonDeg,
            elevationM: 0,
            timeZoneOffsetHours: approxTz,
          });
          if (window.innerWidth >= 1024) setInspectorOpen(true);
          else {
            setMobileInspectorSnap('expanded');
            setMobileInspectorOpen(true);
          }
        },
        onLabelsUpdate: (nextLabels) => {
          setLabels(nextLabels);
        },
        onContextLost: (lost) => setContextLost(lost),
      }
    );

    engineRef.current = engine;

    if (pendingPresetRef.current) {
      engine.applyCameraPreset(pendingPresetRef.current);
      pendingPresetRef.current = null;
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
      setLabels([]);
    };
  }, [showSolarEngine]);

  // Push reactive state snapshot into engine without recreating WebGL context
  useEffect(() => {
    if (!showSolarEngine) return;
    engineRef.current?.updateState({
      dateMs: uiDateMs,
      selectedBody,
      frame,
      scaleMode,
      quality,
      layers,
      observer,
      overrides,
      standOnEarthMode,
      showObserverPin: section === 'observer',
      isolatedEarthMode: section === 'daylight',
      daylightViz,
    });
  }, [
    showSolarEngine,
    uiDateMs,
    selectedBody,
    frame,
    scaleMode,
    quality,
    layers,
    observer,
    overrides,
    standOnEarthMode,
    section,
    daylightViz,
  ]);

  // Independent simulation time clock (10Hz throttled React HUD updates)
  useEffect(() => {
    let raf = 0;
    let lastNow = performance.now();
    let lastUiSync = lastNow;

    const advance = () => {
      const now = performance.now();
      const dtSec = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;

      if (playingRef.current) {
        const nextMs = simTimeMsRef.current + dtSec * speedRef.current * dirRef.current * 1000;
        const clamped = clampSupportedDate(new Date(nextMs)).getTime();
        simTimeMsRef.current = clamped;
        if (now - lastUiSync > 90) {
          lastUiSync = now;
          setUiDateMs(clamped);
        }
      }
      raf = requestAnimationFrame(advance);
    };
    raf = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleSetDate = useCallback((d: Date) => {
    const safe = clampSupportedDate(d);
    simTimeMsRef.current = safe.getTime();
    setUiDateMs(safe.getTime());
  }, []);

  const handleStepMs = useCallback((ms: number) => {
    const next = clampSupportedDate(new Date(simTimeMsRef.current + ms));
    simTimeMsRef.current = next.getTime();
    setUiDateMs(next.getTime());
  }, []);

  const handleReturnToLive = useCallback(() => {
    setPlaying(false);
    const now = Date.now();
    simTimeMsRef.current = now;
    setUiDateMs(now);
  }, []);

  const handleConfirmLocation = useCallback((loc: ObserverLocation) => {
    saveLocation(loc);
    setLocation(loc);
    setObserver(loc);
    setChangingLocation(false);
  }, []);

  const handleClearLocation = useCallback(() => {
    clearSavedLocation();
    setLocation(null);
    setChangingLocation(false);
  }, []);

  const handleOpenLocationPicker = useCallback(() => {
    setMoreOpen(false);
    setChangingLocation(true);
    setSection('home');
  }, []);

  const handleJumpDec2026 = useCallback(() => {
    setPlaying(false);
    const dec = getDecember2026Solstice();
    simTimeMsRef.current = dec.getTime();
    setUiDateMs(dec.getTime());
    setSelectedBody('earth');
    if (engineRef.current) {
      engineRef.current.applyCameraPreset('earth-tilt-side');
    } else {
      pendingPresetRef.current = 'earth-tilt-side';
    }
  }, []);

  const handleApplyPreset = useCallback((preset: CameraPreset) => {
    setStandOnEarthMode(false);
      if (
        preset === 'earth-focus' ||
        preset === 'earth-day-side' ||
        preset === 'earth-night-side' ||
        preset === 'earth-tilt-side' ||
        preset === 'earth-north-pole' ||
        preset === 'earth-south-pole'
      ) {
        setSelectedBody('earth');
      }
      if (engineRef.current) {
        engineRef.current.applyCameraPreset(preset);
      } else {
        pendingPresetRef.current = preset;
      }
    },
    []
  );

  const handleToggleWatchMove = useCallback(() => {
    setDaylightViz((prev) => {
      const nextActive = !prev.watchMoveActive;
      if (nextActive) {
        setSpeedIndex(2); // 1 hr / s smooth Earth rotation sweep
        setDirection(1);
        setPlaying(true);
      } else {
        setPlaying(false);
      }
      return { ...prev, watchMoveActive: nextActive };
    });
  }, []);

  const handleSelectSection = useCallback(
    (s: AppSection) => {
      setMoreOpen(false);
      setViewSettingsOpen(false);
      setSkyViewSettingsOpen(false);

      const targetIsSky = s === 'sun-sky' || s === 'moon-sky' || s === 'combined-sky';
      if (targetIsSky && !location) {
        setChangingLocation(false);
        setSection('home');
        return;
      }

      if (s !== 'daylight') {
        setDaylightViz((prev) => (prev.watchMoveActive ? { ...prev, watchMoveActive: false } : prev));
      }

      setSection(s);
      if (s === 'solar-system') {
        setStandOnEarthMode(false);
        if (engineRef.current) engineRef.current.applyCameraPreset('system-overview');
        else pendingPresetRef.current = 'system-overview';
      } else if (s === 'earth') {
        setStandOnEarthMode(false);
        setSelectedBody('earth');
        if (engineRef.current) engineRef.current.applyCameraPreset('earth-tilt-side');
        else pendingPresetRef.current = 'earth-tilt-side';
      } else if (s === 'daylight') {
        setStandOnEarthMode(false);
        setSelectedBody('earth');
        setLayers((prev) => ({
          ...prev,
          dayNightShading: true,
          terminatorHighlight: true,
          axialTiltGizmo: true,
          subsolarMarker: true,
          sunRay: true,
          eclipticPlane: true,
        }));
        if (engineRef.current) engineRef.current.applyCameraPreset('earth-tilt-side');
        else pendingPresetRef.current = 'earth-tilt-side';
      } else if (s === 'moon') {
        setStandOnEarthMode(false);
        setSelectedBody('moon');
        if (engineRef.current) engineRef.current.applyCameraPreset('earth-moon');
        else pendingPresetRef.current = 'earth-moon';
      } else if (s === 'observer') {
        setSelectedBody('earth');
        setMobileInspectorOpen(false);
      } else {
        setStandOnEarthMode(false);
      }
    },
    [location]
  );

  const handleChangeSkyMode = useCallback((mode: SkyObservatoryMode) => {
    if (mode === 'sun') setSection('sun-sky');
    else if (mode === 'moon') setSection('moon-sky');
    else setSection('combined-sky');
  }, []);

  const handleSelectBody = useCallback((id: BodyId, focus = false) => {
    setSelectedBody(id);
    setStandOnEarthMode(false);
    if (focus) engineRef.current?.focusOnBody(id);
  }, []);

  const handleToggleLayer = useCallback((k: Exclude<keyof LayerToggles, 'cloudOpacity'>) => {
    setLayers((prev) => ({ ...prev, [k]: !prev[k] }));
  }, []);

  const handleChangeCloudOpacity = useCallback((opacity: number) => {
    setLayers((prev) => ({ ...prev, cloudOpacity: opacity }));
  }, []);

  const handleToggleInspector = useCallback(() => {
    if (window.innerWidth >= 1024) {
      setInspectorOpen((o) => !o);
    } else {
      setViewSettingsOpen(false);
      setMobileInspectorSnap('expanded');
      setMobileInspectorOpen((o) => !o);
    }
  }, []);

  const handleOpenViewSettings = useCallback(() => {
    if (isSkySection) {
      setSkyViewSettingsOpen((v) => !v);
    } else {
      setMobileInspectorOpen(false);
      setViewSettingsOpen((v) => !v);
    }
  }, [isSkySection]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && (showSolarEngine || isSkySection)) {
        e.preventDefault();
        setPlaying((p) => !p);
        return;
      }
      if (!showSolarEngine) return;
      if (e.key === 'i' || e.key === 'I') {
        handleToggleInspector();
      } else if (e.key === 'r' || e.key === 'R') {
        handleApplyPreset('system-overview');
      } else if (e.key === 'e' || e.key === 'E') {
        handleApplyPreset('earth-focus');
      } else if (e.key === 't' || e.key === 'T') {
        handleApplyPreset('earth-tilt-side');
      } else if (e.key === 'm' || e.key === 'M') {
        handleApplyPreset('earth-moon');
      } else if (e.key === '+' || e.key === '=') {
        engineRef.current?.zoomBy(0.8);
      } else if (e.key === '-' || e.key === '_') {
        engineRef.current?.zoomBy(1.25);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleApplyPreset, handleToggleInspector, showSolarEngine, isSkySection]);

  const activeSkyMode: SkyObservatoryMode =
    section === 'moon-sky' ? 'moon' : section === 'combined-sky' ? 'combined' : 'sun';
  const activeBodyData = BODIES[selectedBody];
  const isCloseToLive = Math.abs(uiDateMs - liveNowMs) < 90_000;
  const isoDateInput = activeDate.toISOString().slice(0, 16);

  return (
    <div className="w-full h-[100dvh] flex flex-col bg-[#04060b] text-slate-100 overflow-hidden select-none">
      {/* Unified Responsive Top Header */}
      <TopHeader
        section={section}
        location={location}
        liveNowMs={liveNowMs}
        inspectorOpen={inspectorOpen || mobileInspectorOpen}
        onSelectSection={handleSelectSection}
        onOpenLocationPicker={handleOpenLocationPicker}
        onToggleInspector={handleToggleInspector}
        onOpenViewSettings={handleOpenViewSettings}
      />

      {/* Middle Workspace Row: Desktop Sidebar + Main Viewport + Desktop Right Inspector */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <DesktopSidebar
          section={section}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onSelectSection={handleSelectSection}
        />

        {/* Primary Viewport Area */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col relative overflow-hidden">
          {/* Home Dashboard */}
          {(section === 'home' || (isSkySection && !location)) && (
            <Dashboard
              location={location}
              changingLocation={changingLocation}
              liveNowMs={liveNowMs}
              onConfirmLocation={handleConfirmLocation}
              onStartChangeLocation={() => setChangingLocation(true)}
              onCancelChangeLocation={() => setChangingLocation(false)}
              onClearLocation={handleClearLocation}
              onNavigate={handleSelectSection}
            />
          )}

          {/* Location-Based 3D Sky Observatory (Sun / Moon / Combined) */}
          {isSkySection && location && (
            <SkyObservatoryView
              mode={activeSkyMode}
              onChangeMode={handleChangeSkyMode}
              location={location}
              quality={quality}
              observationTimeMs={uiDateMs}
              liveNowMs={liveNowMs}
              playing={playing}
              direction={direction}
              speedIndex={speedIndex}
              viewSettingsOpen={skyViewSettingsOpen}
              onCloseViewSettings={() => setSkyViewSettingsOpen(false)}
              onTogglePlay={() => setPlaying((p) => !p)}
              onToggleReverse={() => setDirection((d) => (d === 1 ? -1 : 1))}
              onSelectSpeed={setSpeedIndex}
              onStepMs={handleStepMs}
              onSetObservationDate={handleSetDate}
              onReturnToLive={handleReturnToLive}
            />
          )}

          {/* Solar System / Earth / Daylight Visualization / Observer / Seasons / Data */}
          {showSolarEngine && (
            <div className="flex-1 min-h-0 flex flex-col relative overflow-hidden">
              {(section === 'earth' || section === 'observer' || section === 'daylight') &&
                !showOverlayModal && (
                  <DaylightNightBar
                    date={activeDate}
                    location={observer}
                    tiltOverrideDeg={overrides.axialTiltDeg}
                  />
                )}

              <div className="flex-1 min-h-0 flex relative overflow-hidden">
                {/* 3D Canvas Container */}
                <div className="flex-1 min-w-0 min-h-0 relative overflow-hidden">
                  <div ref={mountRef} className="w-full h-full" />

                  {/* Compact Entry / Exit Action for DAYLIGHT VISUALIZATION inside Earth Explorer */}
                  {!showOverlayModal && section === 'earth' && (
                    <button
                      type="button"
                      onClick={() => handleSelectSection('daylight')}
                      className="absolute top-2 left-2 z-20 h-7 px-2.5 rounded-md bg-[#08101e]/92 border border-amber-400/45 hover:border-amber-300/80 hover:bg-[#0d182d] text-amber-200 text-[10.5px] font-semibold tracking-wide flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
                      title="Open Seasonal Illumination & Hemispheric Daylight Simulator"
                    >
                      <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>DAYLIGHT VISUALIZATION</span>
                    </button>
                  )}

                  {!showOverlayModal && section === 'daylight' && (
                    <div className="absolute top-2 left-2 z-20 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSelectSection('earth')}
                        className="h-7 px-2 rounded-md bg-[#08101e]/92 border border-slate-700/75 hover:border-sky-400/60 text-slate-200 text-[10.5px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                        title="Return to Earth Explorer"
                      >
                        <ArrowLeft className="w-3 h-3 text-sky-400" />
                        <span>Earth Explorer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setViewSettingsOpen(false);
                          setMobileInspectorSnap('expanded');
                          setMobileInspectorOpen(true);
                        }}
                        className="lg:hidden h-7 px-2 rounded-md bg-[#08101e]/92 border border-sky-400/45 text-sky-200 text-[10.5px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <BarChart2 className="w-3 h-3 text-sky-300" />
                        <span>Hemispheres &amp; Graphs</span>
                      </button>
                    </div>
                  )}

                  {/* Projected 3D Labels */}
                  {!showOverlayModal && !standOnEarthMode && labels.length > 0 && (
                    <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden">
                      {labels.map((lbl) => {
                        if (lbl.kind === 'subsolar') {
                          return (
                            <div
                              key={lbl.id}
                              style={{
                                transform: `translate3d(${lbl.x}px, ${lbl.y - 6}px, 0) translate(-50%, -100%)`,
                              }}
                              className="absolute top-0 left-0 px-1.5 py-0.5 rounded bg-[#060b14]/90 border border-amber-400/40 whitespace-nowrap"
                            >
                              <div className="flex items-center gap-1 text-[9px] font-mono-tabular font-semibold tracking-wide text-amber-200 leading-tight">
                                <span className="w-1 h-1 rounded-full bg-amber-300 shrink-0" />
                                <span>{lbl.text}</span>
                              </div>
                              {lbl.detailLines && lbl.detailLines.length > 0 && (
                                <div className="mt-0.5 text-[8.5px] font-mono-tabular text-slate-200/90 leading-tight">
                                  {lbl.detailLines.map((line, i) => (
                                    <div key={i}>{line}</div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        }
                        if (lbl.kind === 'circle') {
                          return (
                            <div
                              key={lbl.id}
                              style={{
                                transform: `translate3d(${lbl.x}px, ${lbl.y - 4}px, 0) translate(-50%, -100%)`,
                                color: lbl.color,
                              }}
                              className="absolute top-0 left-0 text-[9px] font-mono-tabular tracking-[0.05em] font-medium whitespace-nowrap opacity-90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                            >
                              {lbl.text}
                            </div>
                          );
                        }
                        return (
                          <div
                            key={lbl.id}
                            style={{
                              transform: `translate3d(${lbl.x}px, ${lbl.y - 10}px, 0) translate(-50%, -100%)`,
                              color: lbl.color,
                            }}
                            className="absolute top-0 left-0 text-[9.5px] font-mono-tabular font-medium whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                          >
                            <span>{lbl.text}</span>
                            {lbl.sub ? <span className="text-slate-300/85 ml-1">({lbl.sub})</span> : null}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Minimal subtle context readout (top-center of 3D view) */}
                  {!showOverlayModal && (
                    <div className="hidden sm:flex pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-10 items-center gap-1.5 text-[9.5px] font-mono-tabular text-slate-400/90 whitespace-nowrap">
                      <span>
                        {section === 'daylight' ? 'Isolated Earth Orbit' : scaleProfile.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {standOnEarthMode
                          ? `Stand on Earth: ${observer.name}`
                          : section === 'daylight'
                            ? 'Daylight Visualization'
                            : frame.charAt(0).toUpperCase() + frame.slice(1)}
                      </span>
                      {overrides.active && overrides.label && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300">{overrides.label}</span>
                        </>
                      )}
                    </div>
                  )}

                  {/* Compact floating camera controls (bottom-right of 3D canvas) */}
                  {!showOverlayModal && (
                    <div className="absolute right-2 bottom-2 z-20 flex flex-col gap-1">
                      <button
                        type="button"
                        title="Zoom in (+)"
                        aria-label="Zoom in"
                        onClick={() => engineRef.current?.zoomBy(0.78)}
                        className="w-8 h-8 rounded-md bg-[#060a11]/88 border border-slate-700/60 text-slate-200 hover:border-sky-400/60 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Zoom out (−)"
                        aria-label="Zoom out"
                        onClick={() => engineRef.current?.zoomBy(1.28)}
                        className="w-8 h-8 rounded-md bg-[#060a11]/88 border border-slate-700/60 text-slate-200 hover:border-sky-400/60 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Focus Earth (E)"
                        aria-label="Focus Earth"
                        onClick={() =>
                          handleApplyPreset(
                            section === 'daylight' ? 'earth-tilt-side' : 'earth-focus'
                          )
                        }
                        className="w-8 h-8 rounded-md bg-[#060a11]/88 border border-slate-700/60 text-slate-200 hover:border-sky-400/60 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                      </button>
                      {section !== 'daylight' && (
                        <button
                          type="button"
                          title="Reset Solar System overview (R)"
                          aria-label="Reset camera overview"
                          onClick={() => handleApplyPreset('system-overview')}
                          className="w-8 h-8 rounded-md bg-[#060a11]/88 border border-slate-700/60 text-slate-200 hover:border-sky-400/60 flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  {/* WebGL context loss fallback notice */}
                  {contextLost && (
                    <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#04060b]/95 text-center p-6">
                      <div className="max-w-md space-y-2 border border-slate-700 p-5 rounded-2xl bg-[#080d16]">
                        <h2 className="font-display text-sm font-semibold text-slate-100">
                          WebGL Context Interrupted
                        </h2>
                        <p className="text-xs text-slate-400">
                          Your graphics driver reset the 3D canvas. Refresh the page if it does not recover automatically.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Seasons Comparison Overlay */}
                  {section === 'seasons' && (
                    <SeasonsView
                      year={activeYear}
                      events={annualEvents}
                      activeDate={activeDate}
                      tiltOverrideDeg={overrides.axialTiltDeg}
                      onJumpToEvent={(d) => {
                        handleSetDate(d);
                        setPlaying(false);
                        setSection('earth');
                        if (engineRef.current) engineRef.current.applyCameraPreset('earth-tilt-side');
                        else pendingPresetRef.current = 'earth-tilt-side';
                      }}
                      onClose={() => setSection('earth')}
                    />
                  )}

                  {/* Scientific Data & Validation Plots Overlay */}
                  {section === 'data' && (
                    <DataGraphsView
                      year={activeYear}
                      activeDate={activeDate}
                      observer={observer}
                      events={annualEvents}
                      tiltOverrideDeg={overrides.axialTiltDeg}
                      onClose={() => setSection('earth')}
                    />
                  )}
                </div>

                {/* Desktop Contextual Right Panel (Inspector OR Daylight Viz OR Observer) */}
                {!showOverlayModal && inspectorOpen && section !== 'observer' && (
                  <CollapsiblePanel
                    title={section === 'daylight' ? 'Daylight Visualization' : activeBodyData.name}
                    subtitle={
                      section === 'daylight'
                        ? 'Seasonal Illumination & Hemispheres'
                        : frame.charAt(0).toUpperCase() + frame.slice(1)
                    }
                    accentColor={section === 'daylight' ? '#fbbf24' : activeBodyData.color}
                    onClose={() => setInspectorOpen(false)}
                    className="hidden lg:flex"
                  >
                    {section === 'daylight' ? (
                      <DaylightVizPanel
                        date={activeDate}
                        observer={observer}
                        events={annualEvents}
                        layers={layers}
                        overrides={overrides}
                        daylightViz={daylightViz}
                        onUpdateDaylightViz={setDaylightViz}
                        onToggleLayer={handleToggleLayer}
                        onUpdateOverrides={setOverrides}
                        onApplyPreset={handleApplyPreset}
                        onSetDate={handleSetDate}
                        onStepMs={handleStepMs}
                        onReturnToLive={handleReturnToLive}
                        onToggleWatchMove={handleToggleWatchMove}
                      />
                    ) : (
                      <InspectorContent
                        date={activeDate}
                        selectedBody={selectedBody}
                        frame={frame}
                        observer={observer}
                        overrides={overrides}
                        onUpdateOverrides={setOverrides}
                        onApplyPreset={handleApplyPreset}
                      />
                    )}
                  </CollapsiblePanel>
                )}

                {section === 'observer' && (
                  <CollapsiblePanel
                    title="Geographic Observer"
                    subtitle={observer.name}
                    accentColor="#38bdf8"
                    onClose={() => {
                      setStandOnEarthMode(false);
                      setSection('earth');
                    }}
                    className="hidden lg:flex"
                  >
                    <ObserverView
                      date={activeDate}
                      observer={observer}
                      standOnEarthMode={standOnEarthMode}
                      tiltOverrideDeg={overrides.axialTiltDeg}
                      onChangeObserver={setObserver}
                      onToggleStandOnEarth={setStandOnEarthMode}
                      onClose={() => {
                        setStandOnEarthMode(false);
                        setSection('earth');
                      }}
                    />
                  </CollapsiblePanel>
                )}
              </div>

              {/* Compact Unified Time Controller (Solar System / Earth / Daylight / Observer) */}
              {!showOverlayModal && (
                <CompactTimeControl
                  mode="solar-system"
                  date={activeDate}
                  playing={playing}
                  direction={direction}
                  speedIndex={speedIndex}
                  isCloseToLive={isCloseToLive}
                  displayTimeLabel={formatUTC(activeDate).slice(11, 16) + ' UTC'}
                  displayDateLabel={formatUTC(activeDate).slice(0, 10)}
                  dateInputValue={isoDateInput}
                  onDateInputChange={(val) => {
                    if (val) {
                      const parsed = new Date(`${val}:00.000Z`);
                      if (Number.isFinite(parsed.getTime())) handleSetDate(parsed);
                    }
                  }}
                  events={annualEvents}
                  scaleMode={scaleMode}
                  onChangeScaleMode={setScaleMode}
                  onApplyPreset={handleApplyPreset}
                  onJumpDec2026={handleJumpDec2026}
                  onTogglePlay={() => {
                    setPlaying((p) => {
                      const next = !p;
                      if (!next) {
                        setDaylightViz((dv) =>
                          dv.watchMoveActive ? { ...dv, watchMoveActive: false } : dv
                        );
                      }
                      return next;
                    });
                  }}
                  onToggleReverse={() => setDirection((d) => (d === 1 ? -1 : 1))}
                  onSelectSpeed={setSpeedIndex}
                  onStepMs={handleStepMs}
                  onSetDate={handleSetDate}
                  onReturnToLive={handleReturnToLive}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Fixed Mobile Bottom Navigation (5 primary destinations, safe-area aware) */}
      <MobileBottomNav
        section={section}
        moreOpen={moreOpen}
        onSelectSection={handleSelectSection}
        onOpenMore={() => setMoreOpen(true)}
      />

      {/* Mobile More Menu Bottom Sheet */}
      <MoreMenu
        open={moreOpen}
        section={section}
        quality={quality}
        onSelectQuality={setQuality}
        onSelectSection={handleSelectSection}
        onClose={() => setMoreOpen(false)}
      />

      {/* Mobile Contextual Inspector Bottom Sheet (Solar System / Earth / Daylight) */}
      <BottomSheet
        open={showSolarEngine && !showOverlayModal && section !== 'observer' && mobileInspectorOpen}
        title={section === 'daylight' ? 'Daylight Visualization' : activeBodyData.name}
        subtitle={
          section === 'daylight'
            ? 'Hemispheric Daylight & Illumination Controls'
            : `${frame.charAt(0).toUpperCase() + frame.slice(1)} reference frame`
        }
        snap={mobileInspectorSnap}
        onSnapChange={setMobileInspectorSnap}
        bottomOffsetPx={46}
        className="lg:hidden"
        onClose={() => setMobileInspectorOpen(false)}
      >
        {section === 'daylight' ? (
          <DaylightVizPanel
            date={activeDate}
            observer={observer}
            events={annualEvents}
            layers={layers}
            overrides={overrides}
            daylightViz={daylightViz}
            onUpdateDaylightViz={setDaylightViz}
            onToggleLayer={handleToggleLayer}
            onUpdateOverrides={setOverrides}
            onApplyPreset={handleApplyPreset}
            onSetDate={handleSetDate}
            onStepMs={handleStepMs}
            onReturnToLive={handleReturnToLive}
            onToggleWatchMove={handleToggleWatchMove}
          />
        ) : (
          <InspectorContent
            date={activeDate}
            selectedBody={selectedBody}
            frame={frame}
            observer={observer}
            overrides={overrides}
            onUpdateOverrides={setOverrides}
            onApplyPreset={handleApplyPreset}
          />
        )}
      </BottomSheet>

      {/* Mobile Observer Bottom Sheet */}
      <BottomSheet
        open={showSolarEngine && section === 'observer'}
        title="Geographic Observer"
        subtitle={observer.name}
        snap="compact"
        bottomOffsetPx={46}
        className="lg:hidden"
        onClose={() => {
          setStandOnEarthMode(false);
          setSection('earth');
        }}
      >
        <ObserverView
          date={activeDate}
          observer={observer}
          standOnEarthMode={standOnEarthMode}
          tiltOverrideDeg={overrides.axialTiltDeg}
          onChangeObserver={setObserver}
          onToggleStandOnEarth={setStandOnEarthMode}
          onClose={() => {
            setStandOnEarthMode(false);
            setSection('earth');
          }}
        />
      </BottomSheet>

      {/* View Settings Bottom Sheet / Drawer (Solar System & Earth) */}
      <BottomSheet
        open={showSolarEngine && viewSettingsOpen}
        title="View Settings"
        subtitle="Objects, overlays, atmosphere, and rendering quality"
        snap="expanded"
        bottomOffsetPx={0}
        className="mb-[46px] lg:mb-0"
        onClose={() => setViewSettingsOpen(false)}
      >
        <ViewSettingsContent
          selectedBody={selectedBody}
          onSelectBody={handleSelectBody}
          frame={frame}
          onChangeFrame={setFrame}
          layers={layers}
          onToggleLayer={handleToggleLayer}
          onChangeCloudOpacity={handleChangeCloudOpacity}
          quality={quality}
          onChangeQuality={setQuality}
        />
      </BottomSheet>
    </div>
  );
}
