/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Crosshair,
  LayoutGrid,
  Maximize2,
  Minus,
  Plus,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import type {
  AppSection,
  BodyId,
  CameraPreset,
  DaylightCameraMode,
  DaylightTemporalMode,
  DaylightVizSettings,
  ExperimentOverrides,
  LayerToggles,
  ObserverLocation,
  QualityLevel,
  ReferenceFrame,
  ScaleMode,
} from './app/types';
import {
  BODIES,
  DEFAULT_LAYERS,
  PRESET_LOCATIONS,
  SPEED_INDEX_ONE_DAY,
  SPEED_INDEX_ONE_HOUR,
  SPEED_INDEX_ONE_MONTH,
  SPEED_INDEX_THREE_HOURS,
  SPEED_OPTIONS,
} from './app/constants';
import { clampSupportedDate, formatUTC } from './astronomy/JulianDate';
import { getAnnualEvents, getDecember2026Solstice } from './astronomy/AstronomicalEvents';
import {
  computeSurfaceIncidence,
  snapDateToLocalSolarTime,
} from './astronomy/SurfaceIncidence';
import { getScaleProfile } from './engine/ScaleManager';
import {
  ObservatoryEngine,
  type EarthIntroPhase,
  type ProjectedLabel,
} from './scene/ObservatoryEngine';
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
import { DaylightDetailsContent, DaylightNightBar } from './components/DaylightNightBar';
import { DaylightVizPanel } from './components/DaylightVizPanel';
import { MemorialOverlay } from './components/MemorialOverlay';
import { MemorialAmbientAudio } from './memorial/MemorialAudio';
import type { MemorialStage } from './memorial/memorialTypes';
import { clearSavedLocation, loadSavedLocation, saveLocation } from './utils/geocoding';
import { preloadHighResEarthTextures } from './engine/EarthTextureLoader';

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
  // Session-only guard so Pale Blue Dot Earth reveal plays once per session (resets on reload)
  const hasPlayedEarthIntroRef = useRef<boolean>(false);
  const pendingEarthIntroRef = useRef<boolean>(false);
  const pendingMemorialRef = useRef<boolean>(false);
  const pendingSolsticeSweepRef = useRef<boolean>(false);
  const memorialAudioRef = useRef<MemorialAmbientAudio | null>(null);

  const initialNowRef = useRef<number>(Date.now());
  const initialSavedLocationRef = useRef<ObserverLocation | null>(loadSavedLocation());

  // Authoritative double-precision Observation Time independent of frame rate
  const simTimeMsRef = useRef<number>(initialNowRef.current);
  // Continuous un-snapped orbital day cursor for Annual Seasonal Mode (Solar Noon locking)
  const annualDayCursorMsRef = useRef<number>(initialNowRef.current);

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
  const [speedIndex, setSpeedIndex] = useState<number>(SPEED_INDEX_ONE_DAY); // 1 day/s default before memorial completes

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
    temporalMode: 'daily',
    cameraMode: 'side-on',
    comparisonMode: false,
    incidenceMap: false,
    twilightBands: true,
    polarShading: false,
    subsolarLatLine: true,
    parallelRays: false,
    highlightedLatDeg: null,
    playFullYear: false,
  });
  const [earthIntroPhase, setEarthIntroPhase] = useState<EarthIntroPhase>('idle');
  const [memorialStage, setMemorialStage] = useState<MemorialStage>('idle');
  const [memorialParticles, setMemorialParticles] = useState<boolean>(false);
  const [memorialSound, setMemorialSound] = useState<boolean>(false);
  const [memorialVolume, setMemorialVolume] = useState<number>(0.28);
  const [daylightDetailsOpen, setDaylightDetailsOpen] = useState<boolean>(false);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const isEarthIntroRunning = earthIntroPhase === 'dot' || earthIntroPhase === 'approach';
  const isMemorialRunning =
    memorialStage === 'scene-1-home' ||
    memorialStage === 'scene-2-journey' ||
    memorialStage === 'scene-3-distance' ||
    memorialStage === 'scene-4-distant-point' ||
    memorialStage === 'scene-5-vastness' ||
    memorialStage === 'scene-6-return-dot' ||
    memorialStage === 'scene-7-solstice' ||
    memorialStage === 'scene-8-light' ||
    memorialStage === 'scene-9-home-again' ||
    memorialStage === 'scene-10-reflection' ||
    memorialStage === 'scene-11-hope' ||
    memorialStage === 'scene-12-dedication';
  const isCinematicActive = isEarthIntroRunning || isMemorialRunning;
  const getMemorialSnapshot = useCallback(() => {
    if (engineRef.current) return engineRef.current.getMemorialSnapshot();
    return {
      active: false,
      stage: 'idle' as MemorialStage,
      elapsedSec: 0,
      stageProgress: 0,
      activeCueId: 0,
      activeCueText: '',
      activeCueOpacity: 0,
      activeCueElapsedSec: 0,
      activeCueDurationSec: 0,
      activeCueFadeInSec: 0,
      activeCueFadeOutSec: 0,
      dedicationElapsedSec: 0,
      dedicationDurationSec: 0,
      dedicationNameOpacity: 0,
      dedicationSubOpacity: 0,
      dedicationCloseOpacity: 0,
      solsticeBadgeOpacity: 0,
      earthScreenX: 0.5,
      earthScreenY: 0.5,
      earthScreenRadiusFrac: 0.2,
    };
  }, []);
  const memorialParticlesRef = useRef(memorialParticles);
  useEffect(() => {
    memorialParticlesRef.current = memorialParticles;
    engineRef.current?.setMemorialParticlesEnabled(memorialParticles);
  }, [memorialParticles]);
  useEffect(() => {
    return () => {
      memorialAudioRef.current?.dispose();
      memorialAudioRef.current = null;
    };
  }, []);

  const isSkySection =
    section === 'sun-sky' || section === 'moon-sky' || section === 'combined-sky';
  const showSolarEngine = section !== 'home' && !isSkySection;
  const showOverlayModal = section === 'seasons' || section === 'data';

  // Keep refs synced for playback loop without re-initializing WebGL
  const playingRef = useRef(playing);
  const dirRef = useRef(direction);
  const speedRef = useRef(SPEED_OPTIONS[speedIndex].secondsPerSec);
  const sectionRef = useRef(section);
  const temporalModeRef = useRef(daylightViz.temporalMode);
  const observerRef = useRef(observer);
  const overridesRef = useRef(overrides);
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
    sectionRef.current = section;
    temporalModeRef.current = daylightViz.temporalMode;
    observerRef.current = observer;
    overridesRef.current = overrides;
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

  // Independent real-world 1Hz clock for Local Clock and Astronomical Event Countdown
  useEffect(() => {
    const syncNow = () => setLiveNowMs(Date.now());
    const id = window.setInterval(syncNow, 1000);
    window.addEventListener('focus', syncNow);
    document.addEventListener('visibilitychange', syncNow);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', syncNow);
      document.removeEventListener('visibilitychange', syncNow);
    };
  }, []);

  // Quietly warm up authentic NASA Earth textures during idle time on initial app load
  // so entering the Earth 3D view renders high-resolution maps immediately.
  useEffect(() => {
    const start = () => preloadHighResEarthTextures(8);
    type IdleWindow = Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const idleWin = typeof window !== 'undefined' ? (window as IdleWindow) : null;
    if (idleWin?.requestIdleCallback) {
      const id = idleWin.requestIdleCallback(start, { timeout: 1200 });
      return () => {
        idleWin.cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(start, 600);
    return () => window.clearTimeout(timer);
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
          if (id === 'earth' && !hasPlayedEarthIntroRef.current && sectionRef.current !== 'daylight') {
            hasPlayedEarthIntroRef.current = true;
            const decMs = getDecember2026Solstice().getTime();
            setPlaying(false);
            annualDayCursorMsRef.current = decMs;
            simTimeMsRef.current = decMs;
            setUiDateMs(decMs);
            setSelectedBody('earth');
            setSection('earth');
            setInspectorOpen(false);
            setMobileInspectorOpen(false);
            setDaylightDetailsOpen(false);
            setMemorialStage('scene-1-home');
            engineRef.current?.startMemorialSequence();
            return;
          }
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
            name: `Selected (${Math.abs(latDeg).toFixed(1)}°${latDeg >= 0 ? 'N' : 'S'}, ${Math.abs(lonDeg).toFixed(1)}°${lonDeg >= 0 ? 'E' : 'W'})`,
            latDeg,
            lonDeg,
            elevationM: 0,
            timeZoneOffsetHours: approxTz,
          });
          if (
            sectionRef.current === 'daylight' &&
            temporalModeRef.current === 'annual-seasonal'
          ) {
            const snapped = snapDateToLocalSolarTime(
              new Date(annualDayCursorMsRef.current),
              lonDeg,
              12,
              overridesRef.current
            ).getTime();
            simTimeMsRef.current = snapped;
            setUiDateMs(snapped);
          } else if (sectionRef.current !== 'daylight') {
            if (window.innerWidth >= 1024) setInspectorOpen(true);
            else {
              setMobileInspectorSnap('expanded');
              setMobileInspectorOpen(true);
            }
          }
        },
        onLabelsUpdate: (nextLabels) => {
          setLabels(nextLabels);
        },
        onContextLost: (lost) => setContextLost(lost),
        onUserCameraOrbit: () => {
          setDaylightViz((prev) =>
            prev.cameraMode === 'orbital-free' ? prev : { ...prev, cameraMode: 'orbital-free' }
          );
        },
        onEarthIntroPhaseChange: (phase) => {
          setEarthIntroPhase(phase);
        },
        onMemorialStageChange: (stage) => {
          setMemorialStage(stage);
          if (stage === 'complete') {
            // Default post-memorial simulation playback: 3 hr / s (10,800x real time), forward
            setDirection(1);
            setSpeedIndex(SPEED_INDEX_THREE_HOURS);
            setPlaying(true);
          }
        },
      }
    );

    engineRef.current = engine;
    engine.setMemorialParticlesEnabled(memorialParticlesRef.current);

    if (pendingMemorialRef.current) {
      pendingMemorialRef.current = false;
      pendingSolsticeSweepRef.current = false;
      pendingEarthIntroRef.current = false;
      pendingPresetRef.current = null;
      engine.startMemorialSequence();
    } else if (pendingSolsticeSweepRef.current) {
      pendingSolsticeSweepRef.current = false;
      pendingEarthIntroRef.current = false;
      pendingPresetRef.current = null;
      engine.startSolsticeLightingSweep();
    } else if (pendingEarthIntroRef.current) {
      pendingEarthIntroRef.current = false;
      pendingPresetRef.current = null;
      engine.startEarthIntro();
    } else if (pendingPresetRef.current) {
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
        const nextRawMs =
          annualDayCursorMsRef.current + dtSec * speedRef.current * dirRef.current * 1000;
        const clampedRaw = clampSupportedDate(new Date(nextRawMs)).getTime();
        annualDayCursorMsRef.current = clampedRaw;
        let finalMs = clampedRaw;
        if (sectionRef.current === 'daylight' && temporalModeRef.current === 'annual-seasonal') {
          finalMs = snapDateToLocalSolarTime(
            new Date(clampedRaw),
            observerRef.current.lonDeg,
            12,
            overridesRef.current
          ).getTime();
        }
        simTimeMsRef.current = finalMs;
        if (now - lastUiSync > 90) {
          lastUiSync = now;
          setUiDateMs(finalMs);
        }
      }
      raf = requestAnimationFrame(advance);
    };
    raf = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleSetDate = useCallback((d: Date) => {
    const safe = clampSupportedDate(d);
    annualDayCursorMsRef.current = safe.getTime();
    let targetMs = safe.getTime();
    if (sectionRef.current === 'daylight' && temporalModeRef.current === 'annual-seasonal') {
      targetMs = snapDateToLocalSolarTime(
        safe,
        observerRef.current.lonDeg,
        12,
        overridesRef.current
      ).getTime();
    }
    simTimeMsRef.current = targetMs;
    setUiDateMs(targetMs);
  }, []);

  const handleStepMs = useCallback((ms: number) => {
    const baseMs =
      sectionRef.current === 'daylight' && temporalModeRef.current === 'annual-seasonal'
        ? annualDayCursorMsRef.current
        : simTimeMsRef.current;
    const next = clampSupportedDate(new Date(baseMs + ms));
    annualDayCursorMsRef.current = next.getTime();
    let targetMs = next.getTime();
    if (sectionRef.current === 'daylight' && temporalModeRef.current === 'annual-seasonal') {
      targetMs = snapDateToLocalSolarTime(
        next,
        observerRef.current.lonDeg,
        12,
        overridesRef.current
      ).getTime();
    }
    simTimeMsRef.current = targetMs;
    setUiDateMs(targetMs);
  }, []);

  const handleReturnToLive = useCallback(() => {
    setPlaying(false);
    setDaylightViz((prev) =>
      prev.playFullYear || prev.temporalMode !== 'daily'
        ? { ...prev, playFullYear: false, temporalMode: 'daily' }
        : prev
    );
    const now = Date.now();
    annualDayCursorMsRef.current = now;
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

  const handleSelectDaylightCameraMode = useCallback((mode: DaylightCameraMode) => {
    setDaylightViz((prev) => ({
      ...prev,
      comparisonMode: false,
      cameraMode: mode,
    }));
    setSelectedBody('earth');
    setStandOnEarthMode(false);
    const preset: CameraPreset =
      mode === 'side-on'
        ? 'earth-tilt-side'
        : mode === 'sun-facing'
          ? 'earth-day-side'
          : 'earth-focus';
    if (engineRef.current) engineRef.current.applyCameraPreset(preset);
    else pendingPresetRef.current = preset;
  }, []);

  const handleSelectTemporalMode = useCallback((mode: DaylightTemporalMode) => {
    setDaylightViz((prev) => ({
      ...prev,
      temporalMode: mode,
      playFullYear: mode === 'daily' ? false : prev.playFullYear,
    }));
    if (mode === 'annual-seasonal') {
      const snapped = snapDateToLocalSolarTime(
        new Date(simTimeMsRef.current),
        observerRef.current.lonDeg,
        12,
        overridesRef.current
      ).getTime();
      annualDayCursorMsRef.current = snapped;
      simTimeMsRef.current = snapped;
      setUiDateMs(snapped);
      setSpeedIndex(SPEED_INDEX_ONE_MONTH); // 1 mo/s when playing annual seasonal cycle
    } else {
      setSpeedIndex(SPEED_INDEX_ONE_HOUR); // 1 hr/s smooth daily rotation sweep
    }
  }, []);

  const handleSelectCoordinates = useCallback(
    (latDeg: number, lonDeg: number, label?: string) => {
      const clampedLat = Math.max(-90, Math.min(90, latDeg));
      const normLon = ((((lonDeg + 180) % 360) + 360) % 360) - 180;
      setObserver({
        name:
          label ??
          `Selected (${Math.abs(clampedLat).toFixed(1)}°${clampedLat >= 0 ? 'N' : 'S'}, ${Math.abs(normLon).toFixed(1)}°${normLon >= 0 ? 'E' : 'W'})`,
        latDeg: clampedLat,
        lonDeg: normLon,
        elevationM: 0,
        timeZoneOffsetHours: Math.round(normLon / 15),
      });
      if (sectionRef.current === 'daylight' && temporalModeRef.current === 'annual-seasonal') {
        const snapped = snapDateToLocalSolarTime(
          new Date(annualDayCursorMsRef.current),
          normLon,
          12,
          overridesRef.current
        ).getTime();
        simTimeMsRef.current = snapped;
        setUiDateMs(snapped);
      }
    },
    []
  );

  const handleTogglePlayFullYear = useCallback(() => {
    setDaylightViz((prev) => {
      const nextActive = !(prev.playFullYear && playingRef.current);
      if (nextActive) {
        const snapped = snapDateToLocalSolarTime(
          new Date(simTimeMsRef.current),
          observerRef.current.lonDeg,
          12,
          overridesRef.current
        ).getTime();
        annualDayCursorMsRef.current = snapped;
        simTimeMsRef.current = snapped;
        setUiDateMs(snapped);
        setSpeedIndex(SPEED_INDEX_ONE_MONTH); // 1 mo/s completes full annual orbital cycle at Solar Noon in ~12 seconds
        setDirection(1);
        setPlaying(true);
        return {
          ...prev,
          temporalMode: 'annual-seasonal',
          playFullYear: true,
          comparisonMode: false,
        };
      }
      setPlaying(false);
      return { ...prev, playFullYear: false };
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
        setDaylightViz((prev) =>
          prev.playFullYear || prev.comparisonMode
            ? { ...prev, playFullYear: false, comparisonMode: false }
            : prev
        );
      }
      if (s !== 'earth' && s !== 'observer' && s !== 'daylight') {
        setDaylightDetailsOpen(false);
      }
      if (s !== 'earth') {
        engineRef.current?.stopEarthIntro();
        setEarthIntroPhase('idle');
        setMemorialStage('idle');
      }

      setSection(s);
      if (s === 'solar-system') {
        setStandOnEarthMode(false);
        if (engineRef.current) engineRef.current.applyCameraPreset('system-overview');
        else pendingPresetRef.current = 'system-overview';
      } else if (s === 'earth') {
        setStandOnEarthMode(false);
        setSelectedBody('earth');
        if (!hasPlayedEarthIntroRef.current) {
          // First Earth selection in this session: play the 12-scene Memorial Experience at December 2026 solstice
          hasPlayedEarthIntroRef.current = true;
          const decMs = getDecember2026Solstice().getTime();
          setPlaying(false);
          annualDayCursorMsRef.current = decMs;
          simTimeMsRef.current = decMs;
          setUiDateMs(decMs);
          setInspectorOpen(false);
          setMobileInspectorOpen(false);
          setDaylightDetailsOpen(false);
          setMemorialStage('scene-1-home');
          if (engineRef.current) engineRef.current.startMemorialSequence();
          else pendingMemorialRef.current = true;
        } else {
          if (window.innerWidth >= 1024) setInspectorOpen(true);
          if (engineRef.current) engineRef.current.applyCameraPreset('earth-tilt-side');
          else pendingPresetRef.current = 'earth-tilt-side';
        }
      } else if (s === 'daylight') {
        setStandOnEarthMode(false);
        setSelectedBody('earth');
        // Keep 3D physical space geometry primary and unobstructed by default
        setInspectorOpen(false);
        setMobileInspectorOpen(false);
        setDaylightDetailsOpen(false);
        setDaylightViz((prev) => ({
          ...prev,
          cameraMode: 'side-on',
          comparisonMode: false,
          playFullYear: false,
        }));
        setSpeedIndex(SPEED_INDEX_ONE_HOUR); // 1 hr/s ideal for Daily Rotation mode
        setLayers((prev) => ({
          ...prev,
          dayNightShading: true,
          terminatorHighlight: true,
          axialTiltGizmo: true,
          subsolarMarker: true,
          sunRay: false,
          eclipticPlane: true,
          equator: true,
          tropics: true,
          polarCircles: true,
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

  // Manual Replay action: plays the Pale Blue Dot intro without resetting session auto-trigger state
  const handleReplayEarthIntro = useCallback(() => {
    setMoreOpen(false);
    setViewSettingsOpen(false);
    setSkyViewSettingsOpen(false);
    setStandOnEarthMode(false);
    setSelectedBody('earth');
    setInspectorOpen(false);
    setMobileInspectorOpen(false);
    setDaylightDetailsOpen(false);
    setSection('earth');
    setEarthIntroPhase('dot');
    if (engineRef.current) {
      engineRef.current.startEarthIntro();
    } else {
      pendingEarthIntroRef.current = true;
    }
  }, []);

  const handleStartMemorial = useCallback(() => {
    hasPlayedEarthIntroRef.current = true;
    const decMs = getDecember2026Solstice().getTime();
    setPlaying(false);
    annualDayCursorMsRef.current = decMs;
    simTimeMsRef.current = decMs;
    setUiDateMs(decMs);
    setMoreOpen(false);
    setViewSettingsOpen(false);
    setSkyViewSettingsOpen(false);
    setStandOnEarthMode(false);
    setSelectedBody('earth');
    setInspectorOpen(false);
    setMobileInspectorOpen(false);
    setDaylightDetailsOpen(false);
    setSection('earth');
    setMemorialStage('scene-1-home');
    if (engineRef.current) {
      engineRef.current.startMemorialSequence();
    } else {
      pendingMemorialRef.current = true;
    }
  }, []);

  const handleSkipMemorial = useCallback(() => {
    engineRef.current?.skipMemorialSequence();
  }, []);

  const handleStartSolsticeSweep = useCallback(() => {
    hasPlayedEarthIntroRef.current = true;
    setMoreOpen(false);
    setViewSettingsOpen(false);
    setSkyViewSettingsOpen(false);
    setPlaying(false);
    const dec = getDecember2026Solstice();
    annualDayCursorMsRef.current = dec.getTime();
    simTimeMsRef.current = dec.getTime();
    setUiDateMs(dec.getTime());
    setStandOnEarthMode(false);
    setSelectedBody('earth');
    setInspectorOpen(false);
    setMobileInspectorOpen(false);
    setDaylightDetailsOpen(false);
    setMemorialStage('idle');
    setSection('earth');
    if (engineRef.current) {
      engineRef.current.startSolsticeLightingSweep();
    } else {
      pendingSolsticeSweepRef.current = true;
    }
  }, []);

  const handleToggleMemorialParticles = useCallback(() => {
    setMemorialParticles((prev) => !prev);
  }, []);

  const handleToggleMemorialSound = useCallback(() => {
    setMemorialSound((prev) => {
      const next = !prev;
      if (!memorialAudioRef.current) {
        memorialAudioRef.current = new MemorialAmbientAudio();
        memorialAudioRef.current.setVolume(memorialVolume);
      }
      void memorialAudioRef.current.setEnabled(next);
      return next;
    });
  }, [memorialVolume]);

  const handleChangeMemorialVolume = useCallback((vol: number) => {
    setMemorialVolume(vol);
    memorialAudioRef.current?.setVolume(vol);
  }, []);

  const handleToggleDaylightDetails = useCallback(() => {
    setDaylightDetailsOpen((prev) => {
      const next = !prev;
      if (next) {
        setInspectorOpen(false);
        setMobileInspectorOpen(false);
      }
      return next;
    });
  }, []);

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
    setDaylightDetailsOpen(false);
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
      if (e.key === 'Escape' && isMemorialRunning) {
        engineRef.current?.skipMemorialSequence();
        return;
      }
      if (e.key === 'Escape' && isEarthIntroRunning) {
        engineRef.current?.skipEarthIntro();
        return;
      }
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
  }, [
    handleApplyPreset,
    handleToggleInspector,
    showSolarEngine,
    isSkySection,
    isEarthIntroRunning,
    isMemorialRunning,
  ]);

  const activeSkyMode: SkyObservatoryMode =
    section === 'moon-sky' ? 'moon' : section === 'combined-sky' ? 'combined' : 'sun';
  const activeBodyData = BODIES[selectedBody];
  const isCloseToLive = Math.abs(uiDateMs - liveNowMs) < 90_000;
  const isoDateInput = activeDate.toISOString().slice(0, 16);

  const daylightIncidence = useMemo(
    () => (section === 'daylight' ? computeSurfaceIncidence(activeDate, observer, overrides) : null),
    [section, activeDate, observer, overrides]
  );

  const comparisonQuads = useMemo(() => {
    const seasonal = annualEvents.filter((e) => e.type === 'solstice' || e.type === 'equinox');
    const dec = seasonal.find((e) => e.id.startsWith('dec-'));
    const mar = seasonal.find((e) => e.id.startsWith('mar-'));
    const jun = seasonal.find((e) => e.id.startsWith('jun-'));
    const sep = seasonal.find((e) => e.id.startsWith('sep-'));
    return [dec, mar, jun, sep]
      .filter((e): e is NonNullable<typeof e> => Boolean(e))
      .map((ev) => {
        const noonDate = snapDateToLocalSolarTime(ev.date, observer.lonDeg, 12, overrides);
        const inc = computeSurfaceIncidence(noonDate, observer, overrides);
        return { ev, noonDate, inc };
      });
  }, [annualEvents, observer, overrides]);

  return (
    <div className="w-full h-[100dvh] flex flex-col bg-[#04060b] text-slate-100 overflow-hidden select-none">
      {/* Unified Responsive Top Header (hidden during full-screen Memorial Opening) */}
      {!isMemorialRunning && (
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
      )}

      {/* Middle Workspace Row: Desktop Sidebar + Main Viewport + Desktop Right Inspector */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {!isMemorialRunning && (
          <DesktopSidebar
            section={section}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            onSelectSection={handleSelectSection}
          />
        )}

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
              onOpenMemorial={handleStartMemorial}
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
                !showOverlayModal &&
                !isCinematicActive && (
                  <DaylightNightBar
                    date={activeDate}
                    location={observer}
                    tiltOverrideDeg={overrides.axialTiltDeg}
                    incidence={section === 'daylight' ? daylightIncidence : null}
                    expanded={daylightDetailsOpen}
                    onToggleExpand={handleToggleDaylightDetails}
                  />
                )}

              <div className="flex-1 min-h-0 flex relative overflow-hidden">
                {/* 3D Canvas Container */}
                <div className="flex-1 min-w-0 min-h-0 relative overflow-hidden">
                  <div ref={mountRef} className="w-full h-full" />

                  {/* Unobtrusive Skip Control during Pale Blue Dot Cinematic Earth Introduction */}
                  {isEarthIntroRunning && !isMemorialRunning && section === 'earth' && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.skipEarthIntro()}
                      className="absolute bottom-4 right-4 z-30 h-7 px-3 rounded-md bg-[#060a11]/75 border border-slate-700/60 hover:border-slate-400/70 hover:text-white text-slate-300 text-[10.5px] font-medium tracking-wide cursor-pointer transition-colors"
                    >
                      Skip intro
                    </button>
                  )}

                  {/* Understated Memorial Dedication Overlay (active only during Memorial Experience) */}
                  {!showOverlayModal && (
                    <MemorialOverlay
                      stage={memorialStage}
                      isSouthernHemisphere={observer.latDeg < 0}
                      getSnapshot={getMemorialSnapshot}
                      particlesEnabled={memorialParticles}
                      soundEnabled={memorialSound}
                      soundVolume={memorialVolume}
                      onToggleParticles={handleToggleMemorialParticles}
                      onToggleSound={handleToggleMemorialSound}
                      onChangeVolume={handleChangeMemorialVolume}
                      onSkip={handleSkipMemorial}
                    />
                  )}

                  {/* Compact Entry / Exit Action for DAYLIGHT VISUALIZATION inside Earth Explorer */}
                  {!showOverlayModal && !isCinematicActive && section === 'earth' && (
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
                    <>
                      {/* Top-Left Minimal Mode, Camera & 4-Season Comparison Strip */}
                      <div className="absolute top-2 left-2 z-20 flex flex-wrap items-center gap-1 max-w-[calc(100%-16px)]">
                        <button
                          type="button"
                          onClick={() => handleSelectSection('earth')}
                          className="h-7 px-2 rounded-md bg-[#08101e]/92 border border-slate-700/75 hover:border-sky-400/60 text-slate-200 text-[10.5px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                          title="Return to Earth Explorer"
                        >
                          <ArrowLeft className="w-3 h-3 text-sky-400" />
                          <span className="hidden sm:inline">Earth</span>
                        </button>

                        {/* Daily Rotation vs Annual Seasonal Mode Switcher */}
                        <div className="flex items-center p-0.5 rounded-md bg-[#08101e]/92 border border-slate-700/75">
                          <button
                            type="button"
                            onClick={() => handleSelectTemporalMode('daily')}
                            title="Daily Rotation Mode: observe surface normal rotating relative to sunlight across 24 hours"
                            className={`h-6 px-2 rounded text-[10px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                              daylightViz.temporalMode === 'daily'
                                ? 'bg-sky-500/20 text-sky-200'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            Daily Rotation
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectTemporalMode('annual-seasonal')}
                            title="Annual Seasonal Mode: lock to Local Solar Noon to isolate Earth's 23.44° axial tilt across the year"
                            className={`h-6 px-2 rounded text-[10px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                              daylightViz.temporalMode === 'annual-seasonal'
                                ? 'bg-amber-500/20 text-amber-200'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            Annual Seasonal
                          </button>
                        </div>

                        <div className="flex items-center p-0.5 rounded-md bg-[#08101e]/92 border border-slate-700/75">
                          {(
                            [
                              ['side-on', 'Side-On'],
                              ['sun-facing', 'Sun-Facing'],
                              ['orbital-free', 'Orbital'],
                            ] as Array<[DaylightCameraMode, string]>
                          ).map(([mode, label]) => {
                            const active = !daylightViz.comparisonMode && daylightViz.cameraMode === mode;
                            return (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => handleSelectDaylightCameraMode(mode)}
                                className={`h-6 px-2 rounded text-[10px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                                  active
                                    ? 'bg-sky-500/20 text-sky-200'
                                    : 'text-slate-300 hover:text-white'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setDaylightViz((prev) => ({
                              ...prev,
                              comparisonMode: !prev.comparisonMode,
                              playFullYear: false,
                            }))
                          }
                          title="Compare December Solstice, March Equinox, June Solstice, and September Equinox side by side at Local Solar Noon with one shared camera"
                          className={`h-7 px-2 rounded-md border text-[10px] font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                            daylightViz.comparisonMode
                              ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                              : 'bg-[#08101e]/92 border-slate-700/75 text-slate-300 hover:border-amber-400/50 hover:text-amber-100'
                          }`}
                        >
                          <LayoutGrid className="w-3 h-3" />
                          <span>4 Seasons</span>
                        </button>
                      </div>

                      {/* Top-Right Compact Visual Toggles & Expandable Details */}
                      <div className="absolute top-10 sm:top-2 right-2 z-20 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setDaylightViz((prev) => ({
                              ...prev,
                              parallelRays: !prev.parallelRays,
                            }))
                          }
                          title="Toggle subtle unarrowed parallel sunlight rays"
                          className={`h-7 px-2 rounded-md border text-[10px] font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                            daylightViz.parallelRays
                              ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                              : 'bg-[#08101e]/92 border-slate-700/75 text-slate-300 hover:border-amber-400/50 hover:text-amber-100'
                          }`}
                        >
                          <span>Parallel Rays</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setDaylightViz((prev) => ({
                              ...prev,
                              incidenceMap: !prev.incidenceMap,
                            }))
                          }
                          title="Toggle cosine Solar Incidence Angle Map overlay"
                          className={`h-7 px-2 rounded-md border text-[10px] font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                            daylightViz.incidenceMap
                              ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                              : 'bg-[#08101e]/92 border-slate-700/75 text-slate-300 hover:border-amber-400/50 hover:text-amber-100'
                          }`}
                        >
                          <Sun className="w-3 h-3" />
                          <span>Incidence Map</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleToggleInspector}
                          title="Open expandable WGS84 normal geometry, location inputs, and daylight curves"
                          className={`h-7 px-2 rounded-md border text-[10px] font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                            inspectorOpen || mobileInspectorOpen
                              ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                              : 'bg-[#08101e]/92 border-slate-700/75 text-slate-200 hover:border-sky-400/60'
                          }`}
                        >
                          <SlidersHorizontal className="w-3 h-3 text-sky-400" />
                          <span>Details</span>
                        </button>
                      </div>

                      {/* 4-Panel Side-by-Side 3D Seasonal Comparison Overlay Grid (at Local Solar Noon) */}
                      {daylightViz.comparisonMode && comparisonQuads.length === 4 && (
                        <div className="pointer-events-none absolute inset-0 z-10 grid grid-cols-2 grid-rows-2">
                          {comparisonQuads.map(({ ev, noonDate, inc }) => (
                            <div
                              key={ev.id}
                              className="relative border border-slate-800/75 p-2 flex flex-col justify-between"
                            >
                              <div className="flex items-start justify-between gap-2 pt-8 sm:pt-7">
                                <div className="px-2 py-1 rounded bg-[#060b14]/90 border border-slate-700/65">
                                  <div className="text-[10.5px] font-semibold text-slate-100 leading-tight">
                                    {ev.label}
                                  </div>
                                  <div className="text-[9px] font-mono-tabular text-slate-400 leading-tight mt-0.5">
                                    Solar Noon {noonDate.toISOString().slice(0, 16).replace('T', ' ')} UTC · δ{' '}
                                    <span className="text-amber-200">
                                      {ev.declinationDeg >= 0 ? '+' : ''}
                                      {ev.declinationDeg.toFixed(1)}°
                                    </span>
                                  </div>
                                  <div className="text-[9px] font-mono-tabular text-slate-200 leading-tight mt-0.5 flex flex-wrap gap-x-2">
                                    <span>
                                      θz <strong className="text-amber-200">{inc.solarZenithAngleDeg.toFixed(1)}°</strong>
                                    </span>
                                    <span>
                                      θi <strong className="text-sky-200">{inc.solarIncidenceAngleDeg.toFixed(1)}°</strong>
                                    </span>
                                    <span>
                                      I <strong className="text-emerald-300">{inc.relativeIlluminationPct.toFixed(0)}%</strong>
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDaylightViz((prev) => ({
                                      ...prev,
                                      comparisonMode: false,
                                      temporalMode: 'annual-seasonal',
                                      cameraMode: 'side-on',
                                    }));
                                    handleSetDate(noonDate);
                                    handleApplyPreset('earth-tilt-side');
                                  }}
                                  className="pointer-events-auto h-6 px-2 rounded bg-[#08101e]/92 border border-slate-700/70 hover:border-sky-400/60 text-[9.5px] text-sky-200 cursor-pointer transition-colors"
                                >
                                  Inspect
                                </button>
                              </div>
                            </div>
                          ))}
                          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded bg-[#060b14]/92 border border-slate-700/70 text-[9.5px] font-mono-tabular text-slate-300 whitespace-nowrap">
                            Same location ({Math.abs(observer.latDeg).toFixed(1)}°{observer.latDeg >= 0 ? 'N' : 'S'}, {Math.abs(observer.lonDeg).toFixed(1)}°{observer.lonDeg >= 0 ? 'E' : 'W'}) at Local Solar Noon · Shared camera (drag to orbit)
                          </div>
                        </div>
                      )}

                      {/* Compact Solar Incidence Angle Legend when Incidence Map is enabled */}
                      {daylightViz.incidenceMap && !daylightViz.comparisonMode && (
                        <div className="pointer-events-none absolute left-2 bottom-2 z-20 px-2 py-1 rounded-md bg-[#060b14]/90 border border-amber-400/35 w-[180px] hidden sm:block">
                          <div className="flex items-center justify-between text-[8.5px] font-mono-tabular text-amber-200 font-semibold tracking-wide mb-0.5">
                            <span>INCIDENCE</span>
                            <span>cos θz</span>
                          </div>
                          <div className="h-1.5 w-full rounded-sm bg-gradient-to-r from-[#2e6ba8] via-[#d96b38] to-[#ffea70]" />
                          <div className="flex justify-between text-[8px] font-mono-tabular text-slate-300 mt-0.5">
                            <span>0.0 (90°)</span>
                            <span>0.5</span>
                            <span>1.0 (0°)</span>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* Projected 3D Labels */}
                  {!showOverlayModal && !standOnEarthMode && labels.length > 0 && (
                    <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden">
                      {labels.map((lbl) => {
                        if (lbl.kind === 'normal' || lbl.kind === 'angle') {
                          const isNormal = lbl.kind === 'normal';
                          return (
                            <div
                              key={lbl.id}
                              style={{
                                transform: `translate3d(${lbl.x}px, ${lbl.y - 6}px, 0) translate(-50%, -100%)`,
                              }}
                              className={`absolute top-0 left-0 px-1.5 py-0.5 rounded bg-[#060b14]/92 border whitespace-nowrap ${
                                isNormal ? 'border-sky-400/55' : 'border-amber-400/55'
                              }`}
                            >
                              <div
                                style={{ color: lbl.color }}
                                className="text-[9px] font-mono-tabular font-semibold tracking-wide leading-tight"
                              >
                                {lbl.text}
                                {lbl.sub ? <span className="ml-1 text-slate-100">{lbl.sub}</span> : null}
                              </div>
                            </div>
                          );
                        }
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
                  {!showOverlayModal && !isCinematicActive && section !== 'daylight' && (
                    <div className="hidden sm:flex pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-10 items-center gap-1.5 text-[9.5px] font-mono-tabular text-slate-400/90 whitespace-nowrap">
                      <span>{scaleProfile.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {standOnEarthMode
                          ? `Stand on Earth: ${observer.name}`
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
                  {!showOverlayModal && !isCinematicActive && (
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

                {/* Desktop Expandable Daylight & Surface Illumination Side Panel */}
                {!showOverlayModal && !isCinematicActive && daylightDetailsOpen && (
                  <CollapsiblePanel
                    title="Daylight & Surface"
                    subtitle={observer.name}
                    accentColor="#f5c456"
                    onClose={() => setDaylightDetailsOpen(false)}
                    className="hidden lg:flex"
                  >
                    <DaylightDetailsContent
                      date={activeDate}
                      location={observer}
                      tiltOverrideDeg={overrides.axialTiltDeg}
                      incidence={section === 'daylight' ? daylightIncidence : null}
                    />
                  </CollapsiblePanel>
                )}

                {/* Desktop Contextual Right Panel (Inspector OR Daylight Viz OR Observer) */}
                {!showOverlayModal && !isCinematicActive && !daylightDetailsOpen && inspectorOpen && section !== 'observer' && (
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
                        savedLocation={location}
                        events={annualEvents}
                        layers={layers}
                        overrides={overrides}
                        daylightViz={daylightViz}
                        onUpdateDaylightViz={setDaylightViz}
                        onSelectCameraMode={handleSelectDaylightCameraMode}
                        onSelectTemporalMode={handleSelectTemporalMode}
                        onSelectCoordinates={handleSelectCoordinates}
                        onToggleLayer={handleToggleLayer}
                        onUpdateOverrides={setOverrides}
                        onSetDate={handleSetDate}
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

                {section === 'observer' && !daylightDetailsOpen && (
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
              {!showOverlayModal && !isCinematicActive && (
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
                  daylightQuickBar={section === 'daylight'}
                  showHourlyQuickSteps={
                    section === 'daylight' && daylightViz.temporalMode === 'daily'
                  }
                  playFullYearActive={daylightViz.playFullYear}
                  onTogglePlayFullYear={section === 'daylight' ? handleTogglePlayFullYear : undefined}
                  onTogglePlay={() => {
                    setPlaying((p) => {
                      const next = !p;
                      if (!next) {
                        setDaylightViz((dv) =>
                          dv.playFullYear ? { ...dv, playFullYear: false } : dv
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

      {/* Fixed Mobile Bottom Navigation (hidden during full-screen Memorial Opening) */}
      {!isMemorialRunning && (
        <MobileBottomNav
          section={section}
          moreOpen={moreOpen}
          onSelectSection={handleSelectSection}
          onOpenMore={() => setMoreOpen(true)}
        />
      )}

      {/* Mobile More Menu Bottom Sheet */}
      <MoreMenu
        open={moreOpen}
        section={section}
        quality={quality}
        onSelectQuality={setQuality}
        onSelectSection={handleSelectSection}
        onReplayEarthIntro={handleReplayEarthIntro}
        onStartMemorial={handleStartMemorial}
        onStartSolsticeSweep={handleStartSolsticeSweep}
        memorialParticlesEnabled={memorialParticles}
        onToggleMemorialParticles={handleToggleMemorialParticles}
        memorialSoundEnabled={memorialSound}
        onToggleMemorialSound={handleToggleMemorialSound}
        memorialSoundVolume={memorialVolume}
        onChangeMemorialSoundVolume={handleChangeMemorialVolume}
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
            savedLocation={location}
            events={annualEvents}
            layers={layers}
            overrides={overrides}
            daylightViz={daylightViz}
            onUpdateDaylightViz={setDaylightViz}
            onSelectCameraMode={handleSelectDaylightCameraMode}
            onSelectTemporalMode={handleSelectTemporalMode}
            onSelectCoordinates={handleSelectCoordinates}
            onToggleLayer={handleToggleLayer}
            onUpdateOverrides={setOverrides}
            onSetDate={handleSetDate}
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

      {/* Mobile Expandable Daylight & Surface Illumination Bottom Sheet */}
      <BottomSheet
        open={
          showSolarEngine &&
          !showOverlayModal &&
          !isCinematicActive &&
          (section === 'earth' || section === 'observer' || section === 'daylight') &&
          daylightDetailsOpen
        }
        title="Daylight & Surface"
        subtitle={observer.name}
        snap="expanded"
        bottomOffsetPx={46}
        className="lg:hidden"
        onClose={() => setDaylightDetailsOpen(false)}
      >
        <DaylightDetailsContent
          date={activeDate}
          location={observer}
          tiltOverrideDeg={overrides.axialTiltDeg}
          incidence={section === 'daylight' ? daylightIncidence : null}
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
          onReplayEarthIntro={handleReplayEarthIntro}
          onStartMemorial={handleStartMemorial}
          onStartSolsticeSweep={handleStartSolsticeSweep}
          memorialParticlesEnabled={memorialParticles}
          onToggleMemorialParticles={handleToggleMemorialParticles}
          memorialSoundEnabled={memorialSound}
          onToggleMemorialSound={handleToggleMemorialSound}
          memorialSoundVolume={memorialVolume}
          onChangeMemorialSoundVolume={handleChangeMemorialVolume}
        />
      </BottomSheet>
    </div>
  );
}
