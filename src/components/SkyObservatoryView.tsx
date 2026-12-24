import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Grid,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Plus,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { ObserverLocation, QualityLevel } from '../app/types';
import { computeSolarIllumination } from '../astronomy/SolarPosition';
import { computeObserverSky, computeSolarPathForDeclination } from '../astronomy/ObserverMath';
import { computeLunarObserverData } from '../astronomy/LunarObserverMath';
import { getSolsticeDatesForYear } from '../astronomy/AstronomicalEvents';
import {
  createGroundObserverControls,
  type GroundObserverControls,
} from '../objects/GroundObserverControls';
import {
  createSkyDomeScene,
  type SkyDomeRig,
  type SkyObservatoryMode,
} from '../objects/SkyDomeScene';
import {
  formatLocalDateInput,
  formatLocalDateLong,
  formatLocalTime12,
  formatLocalTime24,
  formatLocalTimeInput,
  getCompassDirection,
  localDateTimeToUtc,
  resolveTimeZone,
} from '../utils/timeZone';
import { BottomSheet, type SheetSnap } from './BottomSheet';
import { CollapsiblePanel } from './CollapsiblePanel';
import { CompactTimeControl } from './CompactTimeControl';

interface SkyObservatoryViewProps {
  mode: SkyObservatoryMode;
  onChangeMode: (mode: SkyObservatoryMode) => void;
  location: ObserverLocation;
  quality: QualityLevel;
  observationTimeMs: number;
  liveNowMs: number;
  playing: boolean;
  direction: 1 | -1;
  speedIndex: number;
  viewSettingsOpen: boolean;
  onCloseViewSettings: () => void;
  onTogglePlay: () => void;
  onToggleReverse: () => void;
  onSelectSpeed: (idx: number) => void;
  onStepMs: (ms: number) => void;
  onSetObservationDate: (d: Date) => void;
  onReturnToLive: () => void;
}

function formatSolarTimeHHMM(hours: number): string {
  const norm = ((hours % 24) + 24) % 24;
  const h = Math.floor(norm);
  const m = Math.floor((norm - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function computeSkyDpr(quality: QualityLevel, width: number): number {
  const rawDpr = window.devicePixelRatio || 1;
  if (quality === 'low') return 1;
  if (quality === 'medium') return Math.min(rawDpr, 1.25);
  if (quality === 'auto') return width < 768 ? Math.min(rawDpr, 1.5) : Math.min(rawDpr, 2);
  return Math.min(rawDpr, 2);
}

export function SkyObservatoryView({
  mode,
  onChangeMode,
  location,
  quality,
  observationTimeMs,
  liveNowMs,
  playing,
  direction,
  speedIndex,
  viewSettingsOpen,
  onCloseViewSettings,
  onTogglePlay,
  onToggleReverse,
  onSelectSpeed,
  onStepMs,
  onSetObservationDate,
  onReturnToLive,
}: SkyObservatoryViewProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const rigRef = useRef<SkyDomeRig | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<GroundObserverControls | null>(null);
  const resetHandlerRef = useRef<() => void>(() => {});

  const [heading, setHeading] = useState({ az: 180, alt: 20, fov: 56 });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Sky view toggles — clean sky with whisper-light translucent Sun/Moon paths by default
  const [showSkyGuides, setShowSkyGuides] = useState(false);
  const [showTodaySunPath, setShowTodaySunPath] = useState(true);
  const [showSolsticePaths, setShowSolsticePaths] = useState(false);
  const [showMoonPath, setShowMoonPath] = useState(true);
  const [showStars, setShowStars] = useState(true);
  const [useRefraction, setUseRefraction] = useState(true);

  // Responsive panel / sheet state
  const [desktopPanelOpen, setDesktopPanelOpen] = useState(true);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileSheetSnap, setMobileSheetSnap] = useState<SheetSnap>('expanded');

  const tz = resolveTimeZone(location.ianaTimeZone, location.lonDeg);
  const obsDate = useMemo(() => new Date(observationTimeMs), [observationTimeMs]);

  const solar = useMemo(() => computeSolarIllumination(obsDate), [obsDate]);
  const sky = useMemo(
    () => computeObserverSky(obsDate, location, null, useRefraction),
    [obsDate, location, useRefraction]
  );
  const lunar = useMemo(
    () => computeLunarObserverData(obsDate, location, useRefraction),
    [obsDate, location, useRefraction]
  );

  // Solstice solar paths for selected latitude
  const solsticePaths = useMemo(() => {
    const { june, december } = getSolsticeDatesForYear(obsDate.getUTCFullYear());
    const decJune = computeSolarIllumination(june).solarDeclinationDeg;
    const decDec = computeSolarIllumination(december).solarDeclinationDeg;
    return {
      junePath: computeSolarPathForDeclination(location.latDeg, decJune),
      decPath: computeSolarPathForDeclination(location.latDeg, decDec),
    };
  }, [location.latDeg, obsDate.getUTCFullYear()]);

  // Mount isolated Three.js sky dome canvas with ResizeObserver & touch-safe controls
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: quality !== 'low',
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(computeSkyDpr(quality, w));
    renderer.setSize(w, h);
    renderer.setClearColor(0x04070e, 1);
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute(
      'aria-label',
      'Interactive ground-observer sky view. Drag to look around, scroll or pinch to zoom, press G to toggle sky guides, R to center.'
    );
    renderer.domElement.classList.add(
      'obs-touch-canvas',
      'outline-none',
      'focus-visible:ring-1',
      'focus-visible:ring-sky-400/70',
      'focus-visible:ring-inset'
    );
    rendererRef.current = renderer;
    container.appendChild(renderer.domElement);

    const aspect = w / Math.max(1, h);
    const portraitBoost = aspect < 1 ? Math.min(18, (1 - aspect) * 28) : 0;
    const baseFov = (mode === 'moon' ? 46 : mode === 'combined' ? 62 : 56) + portraitBoost;
    const camera = new THREE.PerspectiveCamera(baseFov, aspect, 0.1, 140);
    cameraRef.current = camera;

    const initTarget =
      mode === 'sun'
        ? { alt: sky.altitudeDeg > -2 ? sky.altitudeDeg : 14, az: sky.azimuthDeg }
        : mode === 'moon'
          ? { alt: lunar.altitudeDeg > -2 ? lunar.altitudeDeg : 18, az: lunar.azimuthDeg }
          : {
              alt: Math.max(
                12,
                Math.min(
                  58,
                  (Math.max(0, sky.altitudeDeg) + Math.max(0, lunar.altitudeDeg)) * 0.5 + 8
                )
              ),
              az: sky.altitudeDeg > -2 ? sky.azimuthDeg : lunar.azimuthDeg,
            };

    const controls = createGroundObserverControls({
      camera,
      domElement: renderer.domElement,
      initialAzDeg: initTarget.az,
      initialAltDeg: initTarget.alt,
      initialFovDeg: baseFov,
      onToggleGuides: () => setShowSkyGuides((v) => !v),
      onResetView: () => resetHandlerRef.current(),
    });
    controlsRef.current = controls;

    const rig = createSkyDomeScene(renderer.capabilities.getMaxAnisotropy());
    rigRef.current = rig;

    let raf = 0;
    let prevNow = performance.now();
    let lastHeadingEmit = 0;

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;
      controls.update(dt);
      renderer.render(rig.scene, camera);

      if (now - lastHeadingEmit > 90) {
        lastHeadingEmit = now;
        const hState = controls.getHeading();
        setHeading((prev) =>
          Math.abs(prev.az - hState.azDeg) < 0.25 &&
          Math.abs(prev.alt - hState.altDeg) < 0.25 &&
          Math.abs(prev.fov - hState.fovDeg) < 0.2
            ? prev
            : { az: hState.azDeg, alt: hState.altDeg, fov: hState.fovDeg }
        );
      }
    };
    raf = requestAnimationFrame(animate);

    const handleResize = () => {
      const nw = container.clientWidth || window.innerWidth;
      const nh = container.clientHeight || window.innerHeight;
      if (nw < 2 || nh < 2) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    ro?.observe(container);
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      controlsRef.current = null;
      rig.dispose();
      renderer.dispose();
      rendererRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // Intentionally mount once per sky observatory session; quality DPR updates below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dynamically update pixel ratio when rendering quality changes
  useEffect(() => {
    const renderer = rendererRef.current;
    const container = mountRef.current;
    if (!renderer || !container) return;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setPixelRatio(computeSkyDpr(quality, w));
    renderer.setSize(w, h);
  }, [quality]);

  // Listen for fullscreen changes
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Push astronomical updates into SkyDomeScene
  useEffect(() => {
    rigRef.current?.updateFull({
      mode,
      sky,
      lunar,
      latDeg: location.latDeg,
      sunDistanceAU: solar.sunEarthDistanceAU,
      sunAngularDiameterArcmin: solar.angularDiameterArcmin,
      showTodaySunPath,
      showSolsticeSunPaths: showSolsticePaths,
      showMoonPath,
      showStars,
      showSkyGuides,
      junePath: solsticePaths.junePath,
      decPath: solsticePaths.decPath,
    });
  }, [
    mode,
    sky,
    lunar,
    location.latDeg,
    solar.sunEarthDistanceAU,
    solar.angularDiameterArcmin,
    showTodaySunPath,
    showSolsticePaths,
    showMoonPath,
    showStars,
    showSkyGuides,
    solsticePaths,
  ]);

  const lookAtAltAz = (altDeg: number, azDeg: number, fov = 56, instant = false) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const aspect = cam.aspect || 1;
    const boost = aspect < 1 ? Math.min(14, (1 - aspect) * 20) : 0;
    ctrl.glideTo(Math.max(-6, altDeg), azDeg, fov + boost, instant);
  };

  useEffect(() => {
    if (mode === 'sun') {
      lookAtAltAz(sky.altitudeDeg > -2 ? sky.altitudeDeg : 14, sky.azimuthDeg, 56);
    } else if (mode === 'moon') {
      lookAtAltAz(lunar.altitudeDeg > -2 ? lunar.altitudeDeg : 18, lunar.azimuthDeg, 46);
    } else {
      lookAtAltAz(
        Math.max(
          12,
          Math.min(58, (Math.max(0, sky.altitudeDeg) + Math.max(0, lunar.altitudeDeg)) * 0.5 + 8)
        ),
        sky.altitudeDeg > -2 ? sky.azimuthDeg : lunar.azimuthDeg,
        62
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const zoomOptical = (factor: number) => {
    controlsRef.current?.zoomByFactor(factor);
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      }
    } catch {
      // Safe no-op in sandboxed iframes that block fullscreen
    }
  };

  const handleResetView = () => {
    if (mode === 'sun') {
      lookAtAltAz(sky.altitudeDeg > -2 ? sky.altitudeDeg : 14, sky.azimuthDeg, 56);
    } else if (mode === 'moon') {
      lookAtAltAz(lunar.altitudeDeg > -2 ? lunar.altitudeDeg : 18, lunar.azimuthDeg, 46);
    } else {
      lookAtAltAz(18, 180, 62);
    }
  };
  resetHandlerRef.current = handleResetView;

  const localDateStr = formatLocalDateInput(obsDate, tz);
  const localTimeStr = formatLocalTimeInput(obsDate, tz);
  const [sliderHour, sliderMin] = localTimeStr.split(':').map(Number);
  const currentDayMinutes = (sliderHour || 0) * 60 + (sliderMin || 0);
  const isCloseToLive = Math.abs(observationTimeMs - liveNowMs) < 90_000;

  const handleSliderChange = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const utc = localDateTimeToUtc(localDateStr, hhmm, tz);
    if (utc) onSetObservationDate(utc);
  };

  const handleDateChange = (dateStr: string) => {
    if (!dateStr) return;
    const utc = localDateTimeToUtc(dateStr, localTimeStr, tz);
    if (utc) onSetObservationDate(utc);
  };

  const handleTimeChange = (timeStr: string) => {
    if (!timeStr) return;
    const utc = localDateTimeToUtc(localDateStr, timeStr, tz);
    if (utc) onSetObservationDate(utc);
  };

  const sunUp = sky.altitudeDeg > -0.833;
  const moonUp = lunar.isAboveHorizon;

  const panelTitle =
    mode === 'sun'
      ? 'Sun Observation'
      : mode === 'moon'
        ? 'Moon Observation'
        : 'Combined Sky';

  // Reusable telemetry details body (shared between desktop panel and mobile bottom sheet)
  const renderTelemetryDetails = () => (
    <div className="space-y-2.5 text-[11px]">
      {(mode === 'sun' || mode === 'combined') && (
        <section className="space-y-1.5">
          {mode === 'combined' && (
            <div className="text-[10px] font-medium text-amber-300 uppercase tracking-wider">Sun</div>
          )}
          {!sunUp && (
            <p className="px-2 py-1.5 rounded-md bg-[#0d1421] text-slate-300 text-[10.5px]">
              Sun is below the horizon ({sky.twilightStage}).
            </p>
          )}
          <dl className="grid grid-cols-[1fr_auto] gap-y-1 gap-x-2 font-mono-tabular">
            <dt className="text-slate-400 font-sans">Altitude</dt>
            <dd className="text-amber-200">{sky.altitudeDeg.toFixed(2)}°</dd>
            <dt className="text-slate-400 font-sans">Azimuth</dt>
            <dd className="text-slate-100">{sky.azimuthDeg.toFixed(2)}°</dd>
            <dt className="text-slate-400 font-sans">Direction</dt>
            <dd className="text-slate-100">{getCompassDirection(sky.azimuthDeg)}</dd>
            <dt className="text-slate-400 font-sans">Sunrise</dt>
            <dd className="text-slate-100">{formatLocalTime24(sky.sunriseUTC, tz)}</dd>
            <dt className="text-slate-400 font-sans">Solar Noon</dt>
            <dd className="text-slate-100">{formatLocalTime24(sky.solarNoonUTC, tz)}</dd>
            <dt className="text-slate-400 font-sans">Sunset</dt>
            <dd className="text-slate-100">{formatLocalTime24(sky.sunsetUTC, tz)}</dd>
            <dt className="text-slate-400 font-sans">Daylight</dt>
            <dd className="text-slate-100">{sky.daylightHours.toFixed(2)} hrs</dd>
          </dl>

          <details className="obs-details pt-1.5 border-t border-slate-800/70">
            <summary className="py-1 flex items-center justify-between text-[10.5px] font-medium text-slate-400 hover:text-slate-200">
              <span>More solar calculations</span>
              <ChevronDown className="w-3 h-3" />
            </summary>
            <dl className="pt-1 grid grid-cols-[1fr_auto] gap-y-1 gap-x-2 font-mono-tabular text-[10.5px]">
              <dt className="text-slate-400 font-sans">Solar Declination</dt>
              <dd className="text-slate-200">{solar.solarDeclinationDeg.toFixed(2)}°</dd>
              <dt className="text-slate-400 font-sans">Local Solar Time</dt>
              <dd className="text-slate-200">{formatSolarTimeHHMM(sky.localSolarTimeHours)}</dd>
              <dt className="text-slate-400 font-sans">Sun–Earth Distance</dt>
              <dd className="text-slate-200">{solar.sunEarthDistanceAU.toFixed(4)} AU</dd>
              <dt className="text-slate-400 font-sans">Angular Diameter</dt>
              <dd className="text-slate-200">{solar.angularDiameterArcmin.toFixed(2)}&apos;</dd>
            </dl>
          </details>
        </section>
      )}

      {(mode === 'moon' || mode === 'combined') && (
        <section
          className={`space-y-1.5 ${mode === 'combined' ? 'pt-2 border-t border-slate-800/80' : ''}`}
        >
          {mode === 'combined' && (
            <div className="text-[10px] font-medium text-sky-300 uppercase tracking-wider">Moon</div>
          )}
          {!moonUp && (
            <p className="px-2 py-1.5 rounded-md bg-[#0d1421] text-slate-300 text-[10.5px]">
              Moon is currently below the horizon.
            </p>
          )}
          <dl className="grid grid-cols-[1fr_auto] gap-y-1 gap-x-2 font-mono-tabular">
            <dt className="text-slate-400 font-sans">Altitude</dt>
            <dd className="text-sky-200">{lunar.altitudeDeg.toFixed(2)}°</dd>
            <dt className="text-slate-400 font-sans">Azimuth</dt>
            <dd className="text-slate-100">{lunar.azimuthDeg.toFixed(2)}°</dd>
            <dt className="text-slate-400 font-sans">Direction</dt>
            <dd className="text-slate-100">{getCompassDirection(lunar.azimuthDeg)}</dd>
            <dt className="text-slate-400 font-sans">Phase</dt>
            <dd className="text-slate-100 font-sans">{lunar.phaseName}</dd>
            <dt className="text-slate-400 font-sans">Illuminated</dt>
            <dd className="text-slate-100">{Math.round(lunar.illuminationFraction * 100)}%</dd>
            <dt className="text-slate-400 font-sans">Moonrise</dt>
            <dd className="text-slate-100">
              {lunar.lunarState === 'always-above'
                ? 'Always up'
                : lunar.lunarState === 'always-below'
                  ? 'Below all day'
                  : formatLocalTime24(lunar.moonriseUTC, tz)}
            </dd>
            <dt className="text-slate-400 font-sans">Moonset</dt>
            <dd className="text-slate-100">
              {lunar.lunarState === 'always-above'
                ? 'Always up'
                : lunar.lunarState === 'always-below'
                  ? 'Below all day'
                  : formatLocalTime24(lunar.moonsetUTC, tz)}
            </dd>
          </dl>

          <details className="obs-details pt-1.5 border-t border-slate-800/70">
            <summary className="py-1 flex items-center justify-between text-[10.5px] font-medium text-slate-400 hover:text-slate-200">
              <span>More lunar calculations</span>
              <ChevronDown className="w-3 h-3" />
            </summary>
            <dl className="pt-1 grid grid-cols-[1fr_auto] gap-y-1 gap-x-2 font-mono-tabular text-[10.5px]">
              <dt className="text-slate-400 font-sans">Distance</dt>
              <dd className="text-slate-200">{Math.round(lunar.distanceKm).toLocaleString()} km</dd>
              <dt className="text-slate-400 font-sans">Angular Diameter</dt>
              <dd className="text-slate-200">{lunar.angularDiameterArcmin.toFixed(2)}&apos;</dd>
              <dt className="text-slate-400 font-sans">Lunar Transit</dt>
              <dd className="text-slate-200">{formatLocalTime24(lunar.transitUTC, tz)}</dd>
              <dt className="text-slate-400 font-sans">Age</dt>
              <dd className="text-slate-200">{lunar.ageDays.toFixed(1)} d</dd>
            </dl>
          </details>
        </section>
      )}
    </div>
  );

  // Reusable View Settings toggles body
  const renderViewSettings = () => (
    <div className="space-y-0.5 text-[11px]">
      <label className="min-h-[28px] flex items-center justify-between gap-2 py-0.5 px-1 text-slate-200 hover:bg-slate-800/40 rounded cursor-pointer">
        <span>Sky rings &amp; grid</span>
        <input
          type="checkbox"
          checked={showSkyGuides}
          onChange={() => setShowSkyGuides((v) => !v)}
          className="w-3.5 h-3.5 accent-sky-400 cursor-pointer"
        />
      </label>
      {(mode === 'sun' || mode === 'combined') && (
        <>
          <label className="min-h-[28px] flex items-center justify-between gap-2 py-0.5 px-1 text-slate-200 hover:bg-slate-800/40 rounded cursor-pointer">
            <span>Today&apos;s Sun path</span>
            <input
              type="checkbox"
              checked={showTodaySunPath}
              onChange={() => setShowTodaySunPath((v) => !v)}
              className="w-3.5 h-3.5 accent-amber-400 cursor-pointer"
            />
          </label>
          <label className="min-h-[28px] flex items-center justify-between gap-2 py-0.5 px-1 text-slate-200 hover:bg-slate-800/40 rounded cursor-pointer">
            <span>Solstice Sun paths</span>
            <input
              type="checkbox"
              checked={showSolsticePaths}
              onChange={() => setShowSolsticePaths((v) => !v)}
              className="w-3.5 h-3.5 accent-sky-400 cursor-pointer"
            />
          </label>
        </>
      )}
      {(mode === 'moon' || mode === 'combined') && (
        <label className="min-h-[28px] flex items-center justify-between gap-2 py-0.5 px-1 text-slate-200 hover:bg-slate-800/40 rounded cursor-pointer">
          <span>Moon diurnal path</span>
          <input
            type="checkbox"
            checked={showMoonPath}
            onChange={() => setShowMoonPath((v) => !v)}
            className="w-3.5 h-3.5 accent-sky-400 cursor-pointer"
          />
        </label>
      )}
      <label className="min-h-[28px] flex items-center justify-between gap-2 py-0.5 px-1 text-slate-200 hover:bg-slate-800/40 rounded cursor-pointer">
        <span>Background stars</span>
        <input
          type="checkbox"
          checked={showStars}
          onChange={() => setShowStars((v) => !v)}
          className="w-3.5 h-3.5 accent-sky-400 cursor-pointer"
        />
      </label>
      <div className="pt-1.5 mt-1.5 border-t border-slate-800/80">
        <div className="text-[9.5px] font-medium text-slate-400 uppercase tracking-wider mb-0.5 px-1">Advanced optics</div>
        <label className="min-h-[28px] flex items-center justify-between gap-2 py-0.5 px-1 text-slate-200 hover:bg-slate-800/40 rounded cursor-pointer">
          <span>Atmospheric refraction</span>
          <input
            type="checkbox"
            checked={useRefraction}
            onChange={() => setUseRefraction((v) => !v)}
            className="w-3.5 h-3.5 accent-sky-400 cursor-pointer"
          />
        </label>
      </div>
      {showSolsticePaths && (mode === 'sun' || mode === 'combined') && (
        <div className="flex items-center gap-3 pt-1.5 px-1 text-[10px] font-mono-tabular text-slate-400">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> June Solstice
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-0.5 bg-sky-400 inline-block" /> Dec Solstice
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div ref={rootRef} className="w-full h-full min-h-0 flex flex-col bg-[#04070e] overflow-hidden">
      {/* Main workspace row: 3D Sky Canvas + Desktop Collapsible Panel */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* 3D Sky Dome Viewport */}
        <div className="flex-1 min-w-0 min-h-0 relative overflow-hidden">
          <div ref={mountRef} className="w-full h-full" />

          {/* Clean Mode Switcher floating subtly at top center of sky canvas */}
          <div className="pointer-events-none absolute top-2 inset-x-0 z-10 flex justify-center px-2">
            <div className="pointer-events-auto flex items-center gap-0.5 p-0.5 rounded-lg bg-[#070b12]/90 border border-slate-700/60">
              {([
                { id: 'sun', label: 'Sun', icon: Sun },
                { id: 'moon', label: 'Moon', icon: Moon },
                { id: 'combined', label: 'Combined', icon: Sparkles },
              ] as const).map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onChangeMode(tab.id)}
                    className={`h-7 px-2.5 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-sky-500/20 text-sky-200'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Subtle Compass Heading + Optical FOV (bottom-left of canvas) */}
          <div className="pointer-events-none absolute left-2 bottom-2 z-10 flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#060a11]/88 border border-slate-800/80 font-mono-tabular text-[10px] text-slate-300">
            <Compass className="w-3 h-3 text-sky-400 shrink-0" />
            <span>
              {Math.round(heading.az)}° {getCompassDirection(heading.az)}
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span>{heading.alt >= 0 ? '+' : ''}{Math.round(heading.alt)}°</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-400">FOV {Math.round(heading.fov)}°</span>
          </div>

          {/* Compact Floating Camera Controls (bottom-right of canvas) */}
          <div className="absolute right-2 bottom-2 z-10 flex flex-col gap-1">
            <button
              type="button"
              onClick={() => zoomOptical(0.78)}
              aria-label="Zoom in"
              title="Zoom in (+)"
              className="w-8 h-8 rounded-md bg-[#060a11]/88 border border-slate-700/60 text-slate-200 hover:border-sky-400/60 flex items-center justify-center cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => zoomOptical(1.28)}
              aria-label="Zoom out"
              title="Zoom out (−)"
              className="w-8 h-8 rounded-md bg-[#060a11]/88 border border-slate-700/60 text-slate-200 hover:border-sky-400/60 flex items-center justify-center cursor-pointer transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Center on target"
              title="Center on target (R)"
              className="w-8 h-8 rounded-md bg-[#060a11]/88 border border-slate-700/60 text-slate-200 hover:border-sky-400/60 flex items-center justify-center cursor-pointer transition-colors"
            >
              <Compass className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowSkyGuides((v) => !v)}
              aria-label={showSkyGuides ? 'Hide sky rings and grid' : 'Show sky rings and grid'}
              aria-pressed={showSkyGuides}
              title={showSkyGuides ? 'Hide sky guides (G)' : 'Show sky guides (G)'}
              className={`w-8 h-8 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
                showSkyGuides
                  ? 'bg-sky-500/20 border-sky-400/70 text-sky-200'
                  : 'bg-[#060a11]/88 border-slate-700/60 text-slate-300 hover:border-sky-400/60'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen view'}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen view'}
              className="hidden sm:flex w-8 h-8 rounded-md bg-[#060a11]/88 border border-slate-700/60 text-slate-200 hover:border-sky-400/60 items-center justify-center cursor-pointer transition-colors"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Desktop reopen chip when right panel is collapsed */}
          {!desktopPanelOpen && (
            <button
              type="button"
              onClick={() => setDesktopPanelOpen(true)}
              className="hidden lg:flex absolute top-2 right-2 z-10 h-7 px-2.5 rounded-md bg-[#070b12]/92 border border-slate-700/70 text-[11px] font-medium text-slate-200 hover:border-sky-400/60 items-center gap-1 cursor-pointer"
            >
              <span>Readings</span>
            </button>
          )}
        </div>

        {/* Desktop Collapsible Right Information Panel */}
        {desktopPanelOpen && (
          <CollapsiblePanel
            title={panelTitle}
            subtitle={location.name}
            accentColor={mode === 'sun' ? '#f5b942' : '#38bdf8'}
            onClose={() => setDesktopPanelOpen(false)}
            className="hidden lg:flex"
          >
            {renderTelemetryDetails()}
            <section className="pt-2 border-t border-slate-800/80">
              <h3 className="text-[10.5px] font-medium text-slate-300 mb-1">Sky paths &amp; optics</h3>
              {renderViewSettings()}
            </section>
          </CollapsiblePanel>
        )}
      </div>

      {/* Mobile Essential Readings Strip (clean, compact, never covers the sky) */}
      <div className="lg:hidden shrink-0 px-3 py-1.5 bg-[#080d16] border-t border-slate-800/90 flex items-center justify-between gap-2">
        {mode === 'sun' ? (
          <div className="flex items-center gap-3 min-w-0">
            <div>
              <div className="text-[9.5px] text-slate-400 leading-none">Altitude</div>
              <div className="mt-0.5 font-mono-tabular text-[12px] font-semibold text-amber-200 leading-none">
                {sky.altitudeDeg.toFixed(1)}°
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-slate-400 leading-none">Azimuth</div>
              <div className="mt-0.5 font-mono-tabular text-[12px] font-semibold text-slate-100 leading-none">
                {sky.azimuthDeg.toFixed(0)}° {getCompassDirection(sky.azimuthDeg)}
              </div>
            </div>
            <div className="hidden xs:block min-w-0">
              <div className="text-[9.5px] text-slate-400 leading-none">Status</div>
              <div className="mt-0.5 text-[11px] text-slate-200 leading-none truncate">
                {sunUp ? 'Above horizon' : 'Below horizon'}
              </div>
            </div>
          </div>
        ) : mode === 'moon' ? (
          <div className="flex items-center gap-3 min-w-0">
            <div>
              <div className="text-[9.5px] text-slate-400 leading-none">Altitude</div>
              <div className="mt-0.5 font-mono-tabular text-[12px] font-semibold text-sky-200 leading-none">
                {lunar.altitudeDeg.toFixed(1)}°
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-slate-400 leading-none">Azimuth</div>
              <div className="mt-0.5 font-mono-tabular text-[12px] font-semibold text-slate-100 leading-none">
                {lunar.azimuthDeg.toFixed(0)}° {getCompassDirection(lunar.azimuthDeg)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[9.5px] text-slate-400 leading-none">Phase</div>
              <div className="mt-0.5 text-[11px] text-slate-200 leading-none truncate">
                {Math.round(lunar.illuminationFraction * 100)}% lit
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 min-w-0">
            <div>
              <div className="text-[9.5px] text-amber-300 leading-none">Sun</div>
              <div className="mt-0.5 font-mono-tabular text-[11px] font-medium text-slate-100 leading-none">
                {sky.altitudeDeg.toFixed(0)}° · {getCompassDirection(sky.azimuthDeg)}
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-sky-300 leading-none">Moon</div>
              <div className="mt-0.5 font-mono-tabular text-[11px] font-medium text-slate-100 leading-none">
                {lunar.altitudeDeg.toFixed(0)}° · {Math.round(lunar.illuminationFraction * 100)}%
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setMobileSheetSnap('expanded');
            setMobileSheetOpen(true);
          }}
          className="h-7 px-2 rounded-md bg-[#0d1421] border border-slate-700/70 text-[11px] font-medium text-slate-200 flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <span>Details</span>
          <ChevronUp className="w-3 h-3" />
        </button>
      </div>

      {/* Shared Compact Observation Time Control */}
      <CompactTimeControl
        mode="sky"
        date={obsDate}
        playing={playing}
        direction={direction}
        speedIndex={speedIndex}
        isCloseToLive={isCloseToLive}
        displayTimeLabel={formatLocalTime12(obsDate, tz, false)}
        displayDateLabel={formatLocalDateLong(obsDate, tz).replace(/^[A-Z]+,\s*/, '')}
        dayMinutes={currentDayMinutes}
        onDayMinutesChange={handleSliderChange}
        dateInputValue={localDateStr}
        timeInputValue={localTimeStr}
        onDateInputChange={handleDateChange}
        onTimeInputChange={handleTimeChange}
        onTogglePlay={onTogglePlay}
        onToggleReverse={onToggleReverse}
        onSelectSpeed={onSelectSpeed}
        onStepMs={onStepMs}
        onSetDate={onSetObservationDate}
        onReturnToLive={onReturnToLive}
      />

      {/* Mobile Details Bottom Sheet */}
      <BottomSheet
        open={mobileSheetOpen}
        title={panelTitle}
        subtitle={`${location.name} · ${tz.replace(/_/g, ' ')}`}
        snap={mobileSheetSnap}
        onSnapChange={setMobileSheetSnap}
        bottomOffsetPx={46}
        onClose={() => setMobileSheetOpen(false)}
      >
        {renderTelemetryDetails()}
        <section className="pt-2.5 mt-2.5 border-t border-slate-800/80">
          <h3 className="text-[10.5px] font-medium text-slate-300 mb-1">Sky paths &amp; optics</h3>
          {renderViewSettings()}
        </section>
      </BottomSheet>

      {/* View Settings Sheet (triggered from TopHeader button) */}
      <BottomSheet
        open={viewSettingsOpen}
        title="View Settings"
        subtitle="Sky paths, stars, and atmospheric optics"
        snap="compact"
        allowFullScreen={false}
        bottomOffsetPx={46}
        onClose={onCloseViewSettings}
      >
        {renderViewSettings()}
      </BottomSheet>
    </div>
  );
}
