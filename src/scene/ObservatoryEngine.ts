import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type {
  BodyId,
  CameraPreset,
  DaylightVizSettings,
  ExperimentOverrides,
  LayerToggles,
  ObserverLocation,
  QualityLevel,
  ReferenceFrame,
  ScaleMode,
} from '../app/types';
import { BODIES, DEG2RAD } from '../app/constants';
import {
  eclipticToThree,
  latLonToSphereLocal,
  sphereLocalToLatLon,
  vecLength,
} from '../astronomy/CoordinateTransforms';
import { getAllBodyStates, getLunarData } from '../astronomy/EphemerisEngine';
import { computeEarthOrientation } from '../astronomy/EarthOrientation';
import { computeSolarIllumination } from '../astronomy/SolarPosition';
import { sampleKeplerOrbit } from '../astronomy/OrbitalMechanics';
import { getAnnualEvents } from '../astronomy/AstronomicalEvents';
import { computeDaylightHoursAnalytic, computeObserverSky } from '../astronomy/ObserverMath';
import {
  computeSurfaceIncidence,
  snapDateToLocalSolarTime,
  type SurfaceIncidenceResult,
} from '../astronomy/SurfaceIncidence';
import { getScaleProfile } from '../engine/ScaleManager';
import { getPlanetTexture } from '../engine/TextureFactory';
import {
  createEarthRig,
  createPlanetRig,
  createStarField,
  createSunRig,
  type EarthRig,
  type SimplePlanetRig,
  type SunRig,
} from '../objects/PlanetFactory';
import { createSkyDomeScene, type SkyDomeRig } from '../objects/SkyDomeScene';
import {
  createMemorialParticles,
  type MemorialParticleRig,
} from '../memorial/MemorialVisuals';
import { MemorialSequenceController } from '../memorial/MemorialSequenceController';
import type { MemorialFrameSnapshot, MemorialStage } from '../memorial/memorialTypes';

export interface ProjectedLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  color: string;
  sub?: string;
  kind?: 'body' | 'circle' | 'subsolar' | 'event' | 'normal' | 'angle';
  detailLines?: string[];
}

export type EarthIntroPhase = 'idle' | 'dot' | 'approach' | 'orbit';

export interface ObservatoryCallbacks {
  onSelectBody: (id: BodyId | null) => void;
  onPickLocation: (latDeg: number, lonDeg: number) => void;
  onLabelsUpdate: (labels: ProjectedLabel[]) => void;
  onContextLost?: (lost: boolean) => void;
  onUserCameraOrbit?: () => void;
  onEarthIntroPhaseChange?: (phase: EarthIntroPhase) => void;
  onMemorialStageChange?: (stage: MemorialStage) => void;
}

export interface EngineStateSnapshot {
  dateMs: number;
  selectedBody: BodyId;
  frame: ReferenceFrame;
  scaleMode: ScaleMode;
  quality: QualityLevel;
  layers: LayerToggles;
  observer: ObserverLocation;
  overrides: ExperimentOverrides;
  standOnEarthMode: boolean;
  showObserverPin?: boolean;
  isolatedEarthMode?: boolean;
  daylightViz?: DaylightVizSettings;
}

// Module-scope reusable scratch objects (zero GC allocations inside render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _incOrigin = new THREE.Vector3();
const _incNorm = new THREE.Vector3();
const _incSun = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

const ORBIT_BODY_IDS: BodyId[] = [
  'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto',
];

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class ObservatoryEngine {
  private container: HTMLElement;
  private callbacks: ObservatoryCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private skyCamera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private skyControls: OrbitControls;
  private skyDome: SkyDomeRig;

  private sunRig: SunRig;
  private earthRig: EarthRig;
  private planetRigs: Map<BodyId, SimplePlanetRig> = new Map();
  private pendingPlanetTextures: BodyId[] = [];
  private maxAniso = 4;
  private loopFrameCount = 0;
  private orbitLines: Map<BodyId, THREE.Line> = new Map();
  private moonOrbitLine: THREE.Line;
  private eclipticGrid: THREE.Group;
  private eventMarkersGroup: THREE.Group;
  private eventMarkerMeta: Array<{ label: string; color: string; pos: THREE.Vector3 }> = [];
  private velocityArrow: THREE.ArrowHelper;
  private orbitalAheadLine: THREE.Line;
  private earthOrbitPts3: THREE.Vector3[] = [];
  private velocityTipWorld = new THREE.Vector3();
  private earthSpeedKmS = 29.78;
  private sunToEarthLine: THREE.Line;
  private latestIncidence: SurfaceIncidenceResult | null = null;

  private state: EngineStateSnapshot;
  private currentYearCached = -1;
  private currentScaleModeCached: ScaleMode | null = null;
  private currentForceCircularCached = false;

  private frameId = 0;
  private disposed = false;
  private lastLabelEmitMs = 0;
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };

  // Smooth camera transition targets (cleared on arrival or user drag start)
  private camTransition: {
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
    active: boolean;
  } = {
    targetPos: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
    active: false,
  };

  private starFieldGroup: THREE.Group;
  private starFieldMat: THREE.PointsMaterial | null = null;
  private sceneBgColor = new THREE.Color(0x04060b);
  private readonly introBgDeep = new THREE.Color(0x000103);
  private readonly introBgNormal = new THREE.Color(0x04060b);
  private earthIntro = {
    phase: 'idle' as EarthIntroPhase,
    startTimeMs: 0,
    holdSec: 0.75,
    approachSec: 5.0,
    startDist: 540,
    endDist: 7.2,
    startAz: 0,
    endAz: 0,
    startElevYNorm: 0.14,
    endElevYNorm: 0.103,
    orbitStartTimeMs: 0,
    orbitAngle: 0,
    orbitHorizR: 7.1,
    orbitElevY: 0.74,
    orbitAngleSpeed: 0.042, // rad/s (~2.4°/s) gentle camera orbit independent of Earth spin
    lastNear: 0.01,
    hideClutter: false,
  };

  private memorialParticles: MemorialParticleRig;
  private memorialParticlesEnabled = false;
  private memorialParticlesOpacity = 0;
  private memorial = new MemorialSequenceController();
  private memorialShowSolsticeGuides = false;
  private memorialVoidBg = new THREE.Color('#010205');

  private solsticeSweep = {
    active: false,
    startTimeMs: 0,
    durationSec: 8.5,
    startAngle: 0,
    endAngle: 0,
    dist: 7.0,
    elevY: 0.78,
  };

  private followBody: BodyId | null = null;
  private lastFollowPos = new THREE.Vector3();
  private lastRenderTimeMs = performance.now();
  private simTimeProvider: () => number;

  private onResizeBound: () => void;
  private resizeObserver: ResizeObserver | null = null;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onDblClickBound: (e: MouseEvent) => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(
    container: HTMLElement,
    initialState: EngineStateSnapshot,
    simTimeProvider: () => number,
    callbacks: ObservatoryCallbacks
  ) {
    this.container = container;
    this.state = { ...initialState };
    this.simTimeProvider = simTimeProvider;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      logarithmicDepthBuffer: !this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.computePixelRatio(initialState.quality));
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(0x04060b, 1);
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.classList.add('obs-touch-canvas');
    container.appendChild(this.renderer.domElement);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.maxAniso = maxAniso;

    // Main astronomical scene
    this.scene = new THREE.Scene();
    this.scene.background = this.sceneBgColor;
    this.starFieldGroup = createStarField(4200);
    this.starFieldGroup.traverse((obj) => {
      if ((obj as THREE.Points).isPoints && (obj as THREE.Points).material instanceof THREE.PointsMaterial) {
        this.starFieldMat = (obj as THREE.Points).material as THREE.PointsMaterial;
      }
    });
    this.scene.add(this.starFieldGroup);

    // Optional restrained deep-space particles (off by default unless user toggles on)
    this.memorialParticles = createMemorialParticles(150);
    this.scene.add(this.memorialParticles.points);

    // Gentle cool starlight ambient so outer planet night sides are barely readable
    const hemi = new THREE.HemisphereLight(0x88b4ff, 0x101622, 0.28);
    this.scene.add(hemi);

    // Main perspective camera
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.01, 12000);
    this.camera.position.set(58, 38, 86);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 0.08;
    this.controls.maxDistance = 1200;
    this.controls.addEventListener('start', () => {
      this.camTransition.active = false;
      if (this.solsticeSweep.active) {
        this.solsticeSweep.active = false;
      }
      if (this.earthIntro.phase === 'orbit') {
        this.earthIntro.phase = 'idle';
        this.callbacks.onEarthIntroPhaseChange?.('idle');
      }
      if (
        this.state.isolatedEarthMode &&
        !this.state.daylightViz?.comparisonMode &&
        this.state.daylightViz?.cameraMode !== 'orbital-free'
      ) {
        this.callbacks.onUserCameraOrbit?.();
      }
    });

    // Dedicated "Stand on Earth" sky dome scene & camera
    this.skyDome = createSkyDomeScene();
    this.skyCamera = new THREE.PerspectiveCamera(58, width / height, 0.1, 200);
    this.skyCamera.position.set(0, 5.2, 19.5);
    this.skyControls = new OrbitControls(this.skyCamera, this.renderer.domElement);
    this.skyControls.enableDamping = !this.isSoftwareGl;
    this.skyControls.maxPolarAngle = Math.PI * 0.49;
    this.skyControls.minDistance = 6;
    this.skyControls.maxDistance = 28;
    this.skyControls.target.set(0, 2.5, 0);
    this.skyControls.enabled = false;

    // Ecliptic reference plane ring grid
    this.eclipticGrid = this.buildEclipticPlaneGrid();
    this.scene.add(this.eclipticGrid);

    // Celestial Bodies
    this.sunRig = createSunRig();
    this.scene.add(this.sunRig.root);

    this.earthRig = createEarthRig(initialState.quality, maxAniso);
    this.scene.add(this.earthRig.root);

    const simpleIds: BodyId[] = [
      'mercury', 'venus', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto',
    ];
    for (const id of simpleIds) {
      const rig = createPlanetRig(id, maxAniso, true);
      this.planetRigs.set(id, rig);
      this.pendingPlanetTextures.push(id);
      this.scene.add(rig.root);
    }

    // Moon orbit ring (centered on Earth's heliocentric position)
    this.moonOrbitLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 })
    );
    this.scene.add(this.moonOrbitLine);

    // Orbital event markers (Equinoxes, Solstices, Perihelion, Aphelion)
    this.eventMarkersGroup = new THREE.Group();
    this.scene.add(this.eventMarkersGroup);

    // Scientific vector helpers on Earth
    this.velocityArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 0, 0),
      6,
      0x22d3ee,
      0.7,
      0.42
    );
    this.scene.add(this.velocityArrow);

    // Highlighted upcoming section of Earth's actual elliptical orbital path
    this.orbitalAheadLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    this.orbitalAheadLine.renderOrder = 2;
    this.scene.add(this.orbitalAheadLine);

    this.sunToEarthLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(1, 0, 0),
      ]),
      new THREE.LineDashedMaterial({
        color: 0xfbbf24,
        dashSize: 0.9,
        gapSize: 0.65,
        transparent: true,
        opacity: 0.52,
      })
    );
    this.scene.add(this.sunToEarthLine);

    // Initial sync
    this.rebuildOrbitsAndEvents(true);
    this.syncSimulationToScene(initialState.dateMs, 0.016);
    this.applyCameraPreset('system-overview', true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind listeners
    this.onResizeBound = () => this.handleResize();
    this.onPointerDownBound = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    this.onPointerUpBound = (e) => this.handlePointerUp(e);
    this.onDblClickBound = (e) => this.handleDoubleClick(e);
    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.callbacks.onContextLost?.(true);
    };
    this.onContextRestoredBound = () => {
      this.callbacks.onContextLost?.(false);
    };

    window.addEventListener('resize', this.onResizeBound);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    dom.addEventListener('pointerup', this.onPointerUpBound);
    dom.addEventListener('dblclick', this.onDblClickBound);
    dom.addEventListener('webglcontextlost', this.onContextLostBound);
    dom.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.startLoop();
  }

  private buildEclipticPlaneGrid(): THREE.Group {
    const g = new THREE.Group();
    const radii = [26, 46, 76, 118, 175];
    for (const r of radii) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      }
      g.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.25 })
        )
      );
    }
    // Vernal Equinox axis (+X) subtle reference line
    const vernalPts = [new THREE.Vector3(-190, 0, 0), new THREE.Vector3(190, 0, 0)];
    g.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(vernalPts),
        new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22 })
      )
    );
    const solsticePts = [new THREE.Vector3(0, 0, -190), new THREE.Vector3(0, 0, 190)];
    g.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(solsticePts),
        new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.18 })
      )
    );
    return g;
  }

  private rebuildOrbitsAndEvents(force = false) {
    const year = new Date(this.simTimeProvider()).getUTCFullYear();
    const scaleChanged = this.currentScaleModeCached !== this.state.scaleMode;
    const circChanged = this.currentForceCircularCached !== this.state.overrides.forceCircularOrbit;
    if (!force && !scaleChanged && !circChanged && this.currentYearCached === year) return;

    this.currentScaleModeCached = this.state.scaleMode;
    this.currentForceCircularCached = this.state.overrides.forceCircularOrbit;
    this.currentYearCached = year;

    const scale = getScaleProfile(this.state.scaleMode);

    // Rebuild planet elliptical orbit lines
    for (const [, line] of this.orbitLines) {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
      this.scene.remove(line);
    }
    this.orbitLines.clear();

    for (const id of ORBIT_BODY_IDS) {
      const eOverride =
        id === 'earth' && this.state.overrides.forceCircularOrbit ? 0 : undefined;
      const ptsAU = sampleKeplerOrbit(BODIES[id].orbit, id === 'earth' ? 200 : 140, eOverride);
      const pts3 = ptsAU.map((p) => {
        const mapped = scale.mapPositionAU(p);
        const t = eclipticToThree(mapped);
        return new THREE.Vector3(t.x, t.y, t.z);
      });
      const isEarth = id === 'earth';
      if (isEarth) {
        this.earthOrbitPts3 = pts3;
      }
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts3),
        new THREE.LineBasicMaterial({
          color: isEarth ? 0x38bdf8 : new THREE.Color(BODIES[id].color),
          transparent: true,
          opacity: isEarth ? 0.56 : 0.22,
        })
      );
      this.orbitLines.set(id, line);
      this.scene.add(line);
    }

    // Rebuild annual event markers on Earth's orbit
    while (this.eventMarkersGroup.children.length > 0) {
      const child = this.eventMarkersGroup.children.pop()!;
      if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
    }
    this.eventMarkerMeta = [];

    const events = getAnnualEvents(year);
    const allStatesCheck = events.map((ev) => ({
      ev,
      st: getAllBodyStates(ev.date, 'heliocentric', this.state.overrides.forceCircularOrbit).earth,
    }));

    for (const { ev, st } of allStatesCheck) {
      const t = eclipticToThree(scale.mapPositionAU(st.posAU));
      const colorHex =
        ev.type === 'solstice' ? 0xf59e0b : ev.type === 'equinox' ? 0x38bdf8 : 0xa78bfa;
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(ev.type === 'solstice' ? 0.42 : 0.3, 12, 12),
        new THREE.MeshBasicMaterial({ color: colorHex })
      );
      dot.position.set(t.x, t.y, t.z);
      this.eventMarkersGroup.add(dot);
      this.eventMarkerMeta.push({
        label: ev.shortLabel,
        color: `#${colorHex.toString(16).padStart(6, '0')}`,
        pos: dot.position.clone(),
      });
    }
  }

  public updateState(next: EngineStateSnapshot) {
    const prevStand = this.state.standOnEarthMode;
    const prevQuality = this.state.quality;
    const prevComp = Boolean(this.state.daylightViz?.comparisonMode);
    const nextComp = Boolean(next.daylightViz?.comparisonMode);
    this.state = { ...next };

    if (prevQuality !== next.quality) {
      this.renderer.setPixelRatio(this.computePixelRatio(next.quality));
      this.handleResize();
    }

    if (prevStand !== next.standOnEarthMode) {
      this.controls.enabled = !next.standOnEarthMode;
      this.skyControls.enabled = next.standOnEarthMode;
    }

    if (!prevComp && nextComp && next.isolatedEarthMode) {
      const eR = getScaleProfile(next.scaleMode).getBodyRadius('earth');
      const target = this.controls.target.clone();
      const ySign = next.observer.latDeg < 0 ? -1 : 1;
      this.camera.position
        .copy(target)
        .add(new THREE.Vector3(eR * 2.5, ySign * eR * 3.1, eR * 2.1));
      this.controls.update();
      this.camTransition.active = false;
    }

    this.rebuildOrbitsAndEvents(false);
  }

  private computePixelRatio(quality: QualityLevel): number {
    if (this.isSoftwareGl) return 1;
    const rawDpr = window.devicePixelRatio || 1;
    const isCompact = (this.container.clientWidth || window.innerWidth) < 768;
    if (quality === 'low') return 1;
    if (quality === 'medium') return Math.min(rawDpr, 1.25);
    if (quality === 'auto') return isCompact ? Math.min(rawDpr, 1.5) : Math.min(rawDpr, 2);
    return Math.min(rawDpr, 2);
  }

  private computeEarthTiltSideFraming(dateMs: number) {
    const date = new Date(dateMs);
    const scale = getScaleProfile(this.state.scaleMode);
    const states = getAllBodyStates(
      date,
      this.state.frame,
      this.state.overrides.forceCircularOrbit
    );
    const ePosT = eclipticToThree(scale.mapPositionAU(states.earth.posAU));
    const ePos = new THREE.Vector3(ePosT.x, ePosT.y, ePosT.z);
    const eR = scale.getBodyRadius('earth');
    const sunPosT = eclipticToThree(scale.mapPositionAU(states.sun.posAU));
    const sunPos = new THREE.Vector3(sunPosT.x, sunPosT.y, sunPosT.z);
    const toSun = sunPos.clone().sub(ePos).normalize();
    const perp = new THREE.Vector3(0, 1, 0).cross(toSun).normalize();
    const endOffset = perp.clone().multiplyScalar(eR * 4.35).add(new THREE.Vector3(0, eR * 0.45, 0));
    const endDist = endOffset.length();
    const endDir = endOffset.clone().normalize();
    return { ePos, eR, toSun, perp, endOffset, endDist, endDir };
  }

  private restoreIntroVisuals() {
    this.sceneBgColor.copy(this.introBgNormal);
    if (this.starFieldMat) this.starFieldMat.opacity = 0.92;
    this.earthIntro.hideClutter = false;
    this.controls.enabled = !this.state.standOnEarthMode;
    const targetNear = this.state.scaleMode === 'true-scale' ? 0.0005 : 0.01;
    if (Math.abs(this.camera.near - targetNear) > 1e-6) {
      this.camera.near = targetNear;
      this.camera.updateProjectionMatrix();
    }
    this.earthIntro.lastNear = targetNear;
  }

  public startEarthIntro() {
    const dateMs = this.simTimeProvider();
    const { ePos, eR, toSun, perp, endOffset, endDist, endDir } =
      this.computeEarthTiltSideFraming(dateMs);

    // Calibrate Shot 1 distance dynamically from real FOV & viewport height so the real 3D Earth
    // subtends ~5.5px (desktop) / ~6.5px (mobile portrait) — an unmistakable Pale Blue Dot.
    const hPx = Math.max(240, this.container.clientHeight || window.innerHeight);
    const wPx = Math.max(240, this.container.clientWidth || window.innerWidth);
    const targetPx = wPx < 640 ? 6.5 : 5.5;
    const halfTan = Math.tan(this.camera.fov * DEG2RAD * 0.5);
    const rawStartDist = (eR * hPx) / (targetPx * halfTan);
    const startDist = Math.max(eR * 120, Math.min(eR * 520, rawStartDist));

    // Place Shot 1 camera at a sunlit ~36° phase angle so ~90% of Earth's disc gleams pale blue
    const startDir = toSun
      .clone()
      .multiplyScalar(Math.cos(36 * DEG2RAD))
      .addScaledVector(perp, Math.sin(36 * DEG2RAD))
      .add(new THREE.Vector3(0, 0.12, 0))
      .normalize();

    const startAz = Math.atan2(startDir.z, startDir.x);
    const endAz = Math.atan2(endDir.z, endDir.x);

    this.earthIntro.phase = 'dot';
    this.earthIntro.startTimeMs = performance.now();
    this.earthIntro.startDist = startDist;
    this.earthIntro.endDist = endDist;
    this.earthIntro.startAz = startAz;
    this.earthIntro.endAz = endAz;
    this.earthIntro.startElevYNorm = startDir.y;
    this.earthIntro.endElevYNorm = endDir.y;
    this.earthIntro.hideClutter = true;

    this.followBody = 'earth';
    this.lastFollowPos.copy(ePos);
    this.camTransition.active = false;
    this.controls.enabled = false;
    this.controls.target.copy(ePos);

    // Position camera immediately before the first frame renders so there is zero Solar System flash
    const initNear = Math.max(0.0005, Math.min(2.0, startDist * 0.004));
    this.camera.near = initNear;
    this.camera.far = Math.max(12000, startDist * 8);
    this.camera.updateProjectionMatrix();
    this.earthIntro.lastNear = initNear;

    this.camera.position.copy(ePos).addScaledVector(startDir, startDist);
    this.camera.lookAt(ePos);

    this.sceneBgColor.copy(this.introBgDeep);
    if (this.starFieldMat) this.starFieldMat.opacity = 0.38;

    this.earthIntro.orbitHorizR = Math.hypot(endOffset.x, endOffset.z);
    this.earthIntro.orbitElevY = endOffset.y;
    this.earthIntro.orbitAngle = endAz;

    this.callbacks.onLabelsUpdate([]);
    this.callbacks.onEarthIntroPhaseChange?.('dot');
  }

  public skipEarthIntro() {
    if (this.earthIntro.phase !== 'dot' && this.earthIntro.phase !== 'approach') return;
    const { ePos, endOffset, endDist, endDir } = this.computeEarthTiltSideFraming(
      this.simTimeProvider()
    );
    this.restoreIntroVisuals();
    this.followBody = 'earth';
    this.lastFollowPos.copy(ePos);
    this.controls.target.copy(ePos);
    this.camera.position.copy(ePos).add(endOffset);
    this.camera.lookAt(ePos);
    this.controls.update();

    this.earthIntro.phase = 'orbit';
    this.earthIntro.orbitStartTimeMs = performance.now();
    this.earthIntro.orbitAngle = Math.atan2(endDir.z, endDir.x);
    this.earthIntro.orbitHorizR = Math.hypot(endOffset.x, endOffset.z);
    this.earthIntro.orbitElevY = endOffset.y;
    this.earthIntro.endDist = endDist;
    this.callbacks.onEarthIntroPhaseChange?.('orbit');
  }

  public stopEarthIntro() {
    if (this.solsticeSweep.active) {
      this.solsticeSweep.active = false;
    }
    if (this.memorial.active) {
      const { ePos } = this.computeEarthTiltSideFraming(this.simTimeProvider());
      this.memorial.stop('idle');
      this.memorialShowSolsticeGuides = false;
      this.earthRig.root.position.copy(ePos);
      this.restoreIntroVisuals();
      this.callbacks.onMemorialStageChange?.('idle');
    }
    if (this.earthIntro.phase === 'idle') return;
    const wasHidden = this.earthIntro.hideClutter;
    this.earthIntro.phase = 'idle';
    if (wasHidden) this.restoreIntroVisuals();
    this.callbacks.onEarthIntroPhaseChange?.('idle');
  }

  public setMemorialParticlesEnabled(enabled: boolean) {
    this.memorialParticlesEnabled = enabled;
  }

  public getMemorialSnapshot(): MemorialFrameSnapshot {
    return this.memorial.getSnapshot();
  }

  public startMemorialSequence() {
    this.solsticeSweep.active = false;
    this.earthIntro.phase = 'idle';
    this.memorialShowSolsticeGuides = false;

    const framing = this.computeEarthTiltSideFraming(this.simTimeProvider());
    const hPx = Math.max(240, this.container.clientHeight || window.innerHeight);
    const wPx = Math.max(240, this.container.clientWidth || window.innerWidth);
    const targetPx = wPx < 640 ? 6.5 : 5.5;
    const halfTan = Math.tan(this.camera.fov * DEG2RAD * 0.5);
    const pbdDist = Math.max(
      framing.eR * 120,
      Math.min(framing.eR * 520, (framing.eR * hPx) / (targetPx * halfTan))
    );

    const nowMs = performance.now();
    this.memorial.start(
      {
        earthPos: framing.ePos,
        earthRadius: framing.eR,
        toSun: framing.toSun,
        perp: framing.perp,
        endOffset: framing.endOffset,
        endDist: framing.endDist,
        endDir: framing.endDir,
        pbdDist,
        southernHemisphere: this.state.observer.latDeg < 0,
      },
      nowMs
    );

    this.earthIntro.hideClutter = true;
    this.followBody = 'earth';
    this.lastFollowPos.copy(framing.ePos);
    this.camTransition.active = false;
    this.controls.enabled = false;
    this.controls.target.copy(framing.ePos);

    // Position camera immediately at Scene 1 ("Our Home") so there is zero jump/flash
    const step = this.memorial.step(framing.ePos, nowMs);
    this.camera.near = step.cameraNear;
    this.camera.far = step.cameraFar;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(step.cameraPos);
    this.controls.target.copy(step.cameraLookAt);
    this.camera.lookAt(step.cameraLookAt);

    this.sceneBgColor.lerpColors(this.introBgNormal, this.memorialVoidBg, step.bgDarkness);
    if (this.starFieldMat) this.starFieldMat.opacity = step.starOpacity;
    this.earthRig.root.position.copy(framing.ePos);
    this.callbacks.onLabelsUpdate([]);
    this.callbacks.onMemorialStageChange?.('scene-1-home');
  }

  public skipMemorialSequence() {
    if (!this.memorial.active) return;
    const { ePos, endOffset, endDist, endDir } = this.computeEarthTiltSideFraming(
      this.simTimeProvider()
    );
    this.memorial.stop('complete');
    this.memorialShowSolsticeGuides = false;
    this.earthRig.root.position.copy(ePos);
    this.restoreIntroVisuals();

    this.followBody = 'earth';
    this.lastFollowPos.copy(ePos);
    this.controls.target.copy(ePos);
    this.camera.position.copy(ePos).add(endOffset);
    this.camera.lookAt(ePos);
    this.controls.update();

    this.earthIntro.phase = 'orbit';
    this.earthIntro.orbitStartTimeMs = performance.now();
    this.earthIntro.orbitAngle = Math.atan2(endDir.z, endDir.x);
    this.earthIntro.orbitHorizR = Math.hypot(endOffset.x, endOffset.z);
    this.earthIntro.orbitElevY = endOffset.y;
    this.earthIntro.endDist = endDist;
    this.callbacks.onMemorialStageChange?.('complete');
    this.callbacks.onEarthIntroPhaseChange?.('orbit');
  }

  /**
   * December Solstice cinematic lighting sweep:
   * Moves the camera smoothly from Earth's dark night side across the terminator
   * to the sunlit hemisphere using Earth's exact astronomical Sun direction.
   */
  public startSolsticeLightingSweep() {
    if (this.memorial.active) {
      this.skipMemorialSequence();
    }
    this.earthIntro.phase = 'idle';
    this.earthIntro.hideClutter = false;
    this.camTransition.active = false;
    this.restoreIntroVisuals();

    const { ePos, eR, toSun, perp } = this.computeEarthTiltSideFraming(this.simTimeProvider());
    // Start slightly on the night side so sunlight gradually reveals the planet across the terminator
    const startDir = toSun
      .clone()
      .multiplyScalar(-0.78)
      .addScaledVector(perp, 0.62)
      .normalize();
    const endDir = toSun
      .clone()
      .multiplyScalar(0.54)
      .addScaledVector(perp, 0.84)
      .normalize();

    const startAngle = Math.atan2(startDir.z, startDir.x);
    const endAngle = Math.atan2(endDir.z, endDir.x);

    this.solsticeSweep.active = true;
    this.solsticeSweep.startTimeMs = performance.now();
    this.solsticeSweep.startAngle = startAngle;
    this.solsticeSweep.endAngle = endAngle;
    this.solsticeSweep.dist = eR * 4.15;
    this.solsticeSweep.elevY = eR * 0.48;

    this.followBody = 'earth';
    this.lastFollowPos.copy(ePos);
    this.controls.enabled = !this.state.standOnEarthMode;
    this.controls.target.copy(ePos);
    this.camera.position.set(
      ePos.x + Math.cos(startAngle) * this.solsticeSweep.dist,
      ePos.y + this.solsticeSweep.elevY,
      ePos.z + Math.sin(startAngle) * this.solsticeSweep.dist
    );
    this.camera.lookAt(ePos);
  }

  public applyCameraPreset(preset: CameraPreset, instant = false) {
    if (this.earthIntro.phase !== 'idle' || this.memorial.active || this.solsticeSweep.active) {
      this.stopEarthIntro();
    }
    const date = new Date(this.simTimeProvider());
    const scale = getScaleProfile(this.state.scaleMode);
    const states = getAllBodyStates(
      date,
      this.state.frame,
      this.state.overrides.forceCircularOrbit
    );
    const ePosT = eclipticToThree(scale.mapPositionAU(states.earth.posAU));
    const ePos = new THREE.Vector3(ePosT.x, ePosT.y, ePosT.z);
    const eR = scale.getBodyRadius('earth');
    const sunPosT = eclipticToThree(scale.mapPositionAU(states.sun.posAU));
    const sunPos = new THREE.Vector3(sunPosT.x, sunPosT.y, sunPosT.z);

    // Earth -> Sun unit direction
    const toSun = sunPos.clone().sub(ePos).normalize();
    const perp = new THREE.Vector3(0, 1, 0).cross(toSun).normalize();

    let targetPos = new THREE.Vector3();
    let targetLook = new THREE.Vector3();
    this.followBody = null;

    switch (preset) {
      case 'system-overview':
        targetLook.set(0, 0, 0);
        targetPos.set(95, 72, 130);
        break;
      case 'inner-system':
        targetLook.set(0, 0, 0);
        targetPos.set(52, 42, 74);
        break;
      case 'earth-orbit':
        targetLook.copy(ePos);
        targetPos.copy(ePos).addScaledVector(toSun, -eR * 11).add(new THREE.Vector3(0, eR * 6, 0));
        this.followBody = 'earth';
        break;
      case 'earth-moon':
        targetLook.copy(ePos);
        targetPos
          .copy(ePos)
          .add(new THREE.Vector3(scale.moonOrbitSceneRadius * 1.4, scale.moonOrbitSceneRadius * 0.9, scale.moonOrbitSceneRadius * 1.5));
        this.followBody = 'earth';
        break;
      case 'earth-focus':
        targetLook.copy(ePos);
        targetPos
          .copy(ePos)
          .addScaledVector(toSun, eR * 2.8)
          .addScaledVector(perp, eR * 2.2)
          .add(new THREE.Vector3(0, eR * 1.15, 0));
        this.followBody = 'earth';
        break;
      case 'earth-day-side':
        targetLook.copy(ePos);
        targetPos
          .copy(ePos)
          .addScaledVector(toSun, eR * 3.85)
          .addScaledVector(perp, eR * 0.25)
          .add(new THREE.Vector3(0, eR * 0.35, 0));
        this.followBody = 'earth';
        break;
      case 'earth-night-side':
        targetLook.copy(ePos);
        targetPos
          .copy(ePos)
          .addScaledVector(toSun, -eR * 3.85)
          .addScaledVector(perp, -eR * 0.25)
          .add(new THREE.Vector3(0, eR * 0.35, 0));
        this.followBody = 'earth';
        break;
      case 'earth-north-pole':
        targetLook.copy(ePos);
        targetPos.copy(ePos).add(new THREE.Vector3(0, eR * 4.4, eR * 0.9));
        this.followBody = 'earth';
        break;
      case 'earth-south-pole':
        targetLook.copy(ePos);
        targetPos.copy(ePos).add(new THREE.Vector3(0, -eR * 4.4, -eR * 0.9));
        this.followBody = 'earth';
        break;
      case 'earth-tilt-side':
        // Classic 90° side-on sunlight incidence view: incoming sunlight enters horizontally from left
        targetLook.copy(ePos);
        targetPos.copy(ePos).addScaledVector(perp, eR * 4.35).add(new THREE.Vector3(0, eR * 0.45, 0));
        this.followBody = 'earth';
        break;
      case 'ecliptic-edge':
        targetLook.set(0, 0, 0);
        targetPos.set(96, 1.5, 0);
        break;
      case 'top-down':
        targetLook.set(0, 0, 0);
        targetPos.set(0, 145, 0.1);
        break;
      default:
        return;
    }

    if (this.followBody === 'earth') this.lastFollowPos.copy(ePos);

    if (instant || this.isSoftwareGl) {
      this.camera.position.copy(targetPos);
      this.controls.target.copy(targetLook);
      this.controls.update();
      this.camTransition.active = false;
    } else {
      this.camTransition.targetPos.copy(targetPos);
      this.camTransition.targetLook.copy(targetLook);
      this.camTransition.active = true;
    }
  }

  public focusOnBody(id: BodyId) {
    if (this.earthIntro.phase !== 'idle') {
      this.stopEarthIntro();
    }
    if (id === 'earth') {
      this.applyCameraPreset('earth-focus');
      return;
    }
    if (id === 'moon') {
      this.applyCameraPreset('earth-moon');
      return;
    }
    const date = new Date(this.simTimeProvider());
    const scale = getScaleProfile(this.state.scaleMode);
    const st = getAllBodyStates(
      date,
      this.state.frame,
      this.state.overrides.forceCircularOrbit
    )[id];
    const t = eclipticToThree(scale.mapPositionAU(st.posAU));
    const bPos = new THREE.Vector3(t.x, t.y, t.z);
    const r = Math.max(0.05, scale.getBodyRadius(id));
    this.followBody = id;
    this.lastFollowPos.copy(bPos);
    this.camTransition.targetLook.copy(bPos);
    this.camTransition.targetPos.copy(bPos).add(new THREE.Vector3(r * 3.8, r * 2.1, r * 4.4));
    this.camTransition.active = true;
  }

  public zoomBy(factor: number) {
    if (this.solsticeSweep.active) {
      this.solsticeSweep.active = false;
    }
    if (this.earthIntro.phase === 'orbit') {
      this.stopEarthIntro();
    } else if (
      this.memorial.active ||
      this.earthIntro.phase === 'dot' ||
      this.earthIntro.phase === 'approach'
    ) {
      return;
    }
    const target = this.state.standOnEarthMode ? this.skyControls.target : this.controls.target;
    const cam = this.state.standOnEarthMode ? this.skyCamera : this.camera;
    const offset = cam.position.clone().sub(target);
    offset.multiplyScalar(factor);
    const min = this.state.standOnEarthMode ? 6 : 0.08;
    const max = this.state.standOnEarthMode ? 28 : 1200;
    const len = Math.max(min, Math.min(max, offset.length()));
    offset.setLength(len);
    cam.position.copy(target).add(offset);
  }

  private getPickableObjects(): THREE.Object3D[] {
    const arr: THREE.Object3D[] = [this.sunRig.mesh, this.earthRig.mesh];
    for (const [, rig] of this.planetRigs) arr.push(rig.mesh);
    return arr;
  }

  private raycastPointer(e: MouseEvent | PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
    return this.raycaster.intersectObjects(this.getPickableObjects(), false);
  }

  private handlePointerUp(e: PointerEvent) {
    if (
      this.state.standOnEarthMode ||
      this.memorial.active ||
      this.earthIntro.phase === 'dot' ||
      this.earthIntro.phase === 'approach'
    ) {
      return;
    }
    const moved = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (moved > 5) return; // ignore orbit drags

    const hits = this.raycastPointer(e);
    if (hits.length === 0) return;

    const hit = hits[0];
    const bodyId = hit.object.userData.bodyId as BodyId | undefined;
    if (!bodyId) return;

    // If clicking directly on Earth while Earth is already selected, pick Observer lat/lon!
    if (bodyId === 'earth' && this.state.selectedBody === 'earth') {
      const localPt = this.earthRig.mesh.worldToLocal(hit.point.clone());
      const { latDeg, lonDeg } = sphereLocalToLatLon(localPt);
      if (Number.isFinite(latDeg) && Number.isFinite(lonDeg)) {
        this.callbacks.onPickLocation(latDeg, lonDeg);
      }
      return;
    }

    this.callbacks.onSelectBody(bodyId);
  }

  private handleDoubleClick(e: MouseEvent) {
    if (
      this.state.standOnEarthMode ||
      this.memorial.active ||
      this.earthIntro.phase === 'dot' ||
      this.earthIntro.phase === 'approach'
    ) {
      return;
    }
    const hits = this.raycastPointer(e);
    if (hits.length === 0) return;
    const bodyId = hits[0].object.userData.bodyId as BodyId | undefined;
    if (bodyId) {
      this.callbacks.onSelectBody(bodyId);
      this.focusOnBody(bodyId);
    }
  }

  private syncSimulationToScene(dateMs: number, deltaSec: number) {
    const date = new Date(dateMs);
    const scale = getScaleProfile(this.state.scaleMode);
    const states = getAllBodyStates(
      date,
      this.state.frame,
      this.state.overrides.forceCircularOrbit
    );
    const orient = computeEarthOrientation(
      date,
      this.state.overrides.axialTiltDeg,
      this.state.overrides.exaggeratePrecession
    );
    const solar = computeSolarIllumination(date, this.state.overrides);
    const lunar = getLunarData(date);

    // 1. Update Sun
    const sunT = eclipticToThree(scale.mapPositionAU(states.sun.posAU));
    this.sunRig.root.position.set(sunT.x, sunT.y, sunT.z);
    this.sunRig.mesh.scale.setScalar(scale.sunRadius);
    this.sunRig.corona.scale.setScalar(scale.sunRadius * 4.5);
    this.sunRig.photosphereMat.uniforms.uTime.value = performance.now() * 0.001;

    // 2. Update Earth position, inertial axial tilt, and sidereal rotation
    const earthT = eclipticToThree(scale.mapPositionAU(states.earth.posAU));
    const earthPosNew = _v1.set(earthT.x, earthT.y, earthT.z);

    // Follow camera delta tracking
    if (this.followBody === 'earth') {
      const shift = _v2.copy(earthPosNew).sub(this.lastFollowPos);
      if (shift.lengthSq() < 4000) {
        this.camera.position.add(shift);
        this.controls.target.add(shift);
        if (this.camTransition.active) {
          this.camTransition.targetPos.add(shift);
          this.camTransition.targetLook.add(shift);
        }
      }
      this.lastFollowPos.copy(earthPosNew);
    }

    this.earthRig.root.position.copy(earthPosNew);
    const eRadius = scale.getBodyRadius('earth');
    this.earthRig.scaleGroup.scale.setScalar(eRadius);

    // Orient tiltGroup strictly to NCP in J2000 Ecliptic (FIXED in inertial space!)
    const ncpT = eclipticToThree(orient.ncpEcliptic);
    _v3.set(ncpT.x, ncpT.y, ncpT.z).normalize();
    _q1.setFromUnitVectors(_up, _v3);
    this.earthRig.tiltGroup.quaternion.copy(_q1);

    // Exact west-to-east rotation derived from GMST/ERA (+ optional experiment multiplier)
    const rotMult = this.state.overrides.rotationRateMultiplier;
    let gmstRad = orient.gmstDeg * DEG2RAD;
    if (rotMult !== 1) {
      const hrsFromSolstice = (dateMs - Date.UTC(2026, 11, 21, 20, 50, 0)) / 3600_000;
      gmstRad += hrsFromSolstice * 15.0410686 * DEG2RAD * (rotMult - 1);
    }
    this.earthRig.spinGroup.rotation.y = gmstRad;

    const isolated = Boolean(this.state.isolatedEarthMode);
    const dv = this.state.daylightViz;
    const overlayActive = isolated && Boolean(dv?.incidenceMap);

    // Update Earth GLSL shader Sun direction from TRUE astronomical unit vector!
    const sunDirT = eclipticToThree(solar.sunDirEcliptic);
    const sunDirVec = _v2.set(sunDirT.x, sunDirT.y, sunDirT.z).normalize();
    const cloudOffsetU = ((dateMs / 86400_000) * 0.006) % 1;
    const effectiveCloudOpacity = overlayActive
      ? Math.min(this.state.layers.cloudOpacity, 0.36)
      : this.state.layers.cloudOpacity;

    this.earthRig.surfaceMat.uniforms.uSunDir.value.copy(sunDirVec);
    this.earthRig.surfaceMat.uniforms.uShowCityLights.value = this.state.layers.cityLights ? 1 : 0;
    this.earthRig.surfaceMat.uniforms.uShowClouds.value = this.state.layers.clouds ? 1 : 0;
    this.earthRig.surfaceMat.uniforms.uCloudOpacity.value = effectiveCloudOpacity;
    this.earthRig.surfaceMat.uniforms.uCloudOffsetU.value = cloudOffsetU;
    this.earthRig.surfaceMat.uniforms.uDayNightEnabled.value = this.state.layers.dayNightShading ? 1 : 0;
    this.earthRig.surfaceMat.uniforms.uTerminatorHighlight.value = this.state.layers.terminatorHighlight ? 1 : 0;
    this.earthRig.surfaceMat.uniforms.uShowDaylightOverlay.value = overlayActive ? 1 : 0;
    this.earthRig.surfaceMat.uniforms.uShowTwilightBands.value = isolated && dv?.twilightBands ? 1 : 0;
    this.earthRig.surfaceMat.uniforms.uShowPolarShade.value = isolated && dv?.polarShading ? 1 : 0;
    this.earthRig.surfaceMat.uniforms.uSolarDecRad.value = solar.solarDeclinationDeg * DEG2RAD;
    this.earthRig.surfaceMat.uniforms.uHasHighlightLat.value =
      isolated && dv?.highlightedLatDeg !== null && dv?.highlightedLatDeg !== undefined ? 1 : 0;
    this.earthRig.surfaceMat.uniforms.uHighlightLatDeg.value = dv?.highlightedLatDeg ?? 0;

    this.earthRig.cloudMat.uniforms.uSunDir.value.copy(sunDirVec);
    this.earthRig.cloudMat.uniforms.uDayNightEnabled.value = this.state.layers.dayNightShading ? 1 : 0;
    this.earthRig.cloudMat.uniforms.uOpacity.value = effectiveCloudOpacity;
    this.earthRig.cloudMat.uniforms.uOffsetU.value = cloudOffsetU;
    this.earthRig.cloudMesh.visible = this.state.layers.clouds && effectiveCloudOpacity > 0.01;
    this.earthRig.cloudMesh.rotation.y = 0;

    this.earthRig.innerHazeMat.uniforms.uSunDir.value.copy(sunDirVec);
    this.earthRig.innerHazeMesh.visible = this.state.layers.atmosphere;
    this.earthRig.atmoMat.uniforms.uSunDir.value.copy(sunDirVec);
    this.earthRig.atmoMesh.visible = this.state.layers.atmosphere;

    // Toggle Earth reference markings & gizmos (pure planet during intro/memorial except Scene 7 solstice reveal)
    const introHide = this.earthIntro.hideClutter;
    const solsticeGuides = this.memorialShowSolsticeGuides;
    const showRef = !introHide || solsticeGuides;
    this.earthRig.equatorGroup.visible = showRef && (solsticeGuides || this.state.layers.equator);
    this.earthRig.tropicsGroup.visible = showRef && (solsticeGuides || this.state.layers.tropics);
    this.earthRig.polarCirclesGroup.visible = showRef && (solsticeGuides || this.state.layers.polarCircles);
    this.earthRig.gridGroup.visible = !introHide && this.state.layers.latLonGrid;
    this.earthRig.meridianGroup.visible = !introHide && this.state.layers.meridians;
    this.earthRig.equatorialPlane.visible = !introHide && this.state.layers.equatorialPlane;
    this.earthRig.axisGroup.visible = showRef && (solsticeGuides || this.state.layers.axialTiltGizmo);
    this.earthRig.normalAndArcGroup.visible = showRef && (solsticeGuides || this.state.layers.axialTiltGizmo);
    this.earthRig.rotationArrowGroup.visible = !introHide && !isolated && this.state.layers.rotationArrow;
    this.earthRig.subsolarPin.visible = showRef && (solsticeGuides || this.state.layers.subsolarMarker);
    this.earthRig.observerPin.visible = !introHide && Boolean(this.state.showObserverPin) && !isolated;
    this.earthRig.updateHighlightedLat(isolated ? (dv?.highlightedLatDeg ?? null) : null);
    this.earthRig.subsolarLatLine.visible =
      (!introHide && isolated && Boolean(dv?.subsolarLatLine)) || solsticeGuides;
    if (this.earthRig.subsolarLatLine.visible) {
      this.earthRig.updateSubsolarLat(solar.subsolarLatDeg);
    }

    // Update dynamic obliquity arc & latitude circles matching exact date or overridden tilt
    const effectiveTilt =
      this.state.overrides.axialTiltDeg !== null
        ? this.state.overrides.axialTiltDeg
        : orient.trueObliquityDeg;
    this.earthRig.updateTiltArc(effectiveTilt, _v3);
    this.earthRig.updateReferenceCircles(effectiveTilt);

    // Orient radial subsolar marker directly along true Earth → Sun unit vector
    this.earthRig.subsolarPin.position.set(0, 0, 0);
    this.earthRig.subsolarPin.quaternion.setFromUnitVectors(_up, sunDirVec);

    // Update WGS84 Surface Normal Vector + Solar Zenith Angle Arc for selected location
    this.earthRig.surfaceIncidenceGroup.visible = isolated;
    if (isolated) {
      const inc = computeSurfaceIncidence(date, this.state.observer, this.state.overrides);
      this.latestIncidence = inc;
      const locPt = latLonToSphereLocal(
        this.state.observer.latDeg,
        this.state.observer.lonDeg,
        1.006
      );
      _incOrigin
        .set(locPt.x, locPt.y, locPt.z)
        .applyAxisAngle(_up, gmstRad)
        .applyQuaternion(this.earthRig.tiltGroup.quaternion);
      _incNorm.set(inc.normalWorld.x, inc.normalWorld.y, inc.normalWorld.z);
      _incSun.set(
        inc.sunDirFromSurfaceWorld.x,
        inc.sunDirFromSurfaceWorld.y,
        inc.sunDirFromSurfaceWorld.z
      );
      this.earthRig.updateSurfaceIncidence(_incOrigin, _incNorm, _incSun, inc.directSunlight);
    } else {
      this.latestIncidence = null;
    }

    // Optional unarrowed parallel sunlight rays (no large incoming sunlight arrow!)
    this.earthRig.localEclipticRing.visible = isolated && this.state.layers.eclipticPlane;
    this.earthRig.sunlightVectorGroup.visible = isolated && Boolean(dv?.parallelRays);
    if (this.earthRig.sunlightVectorGroup.visible) {
      this.earthRig.sunlightVectorGroup.quaternion.setFromUnitVectors(_up, sunDirVec);
    }

    // Continuous tracking for Side-On Sunlight View & Sun-Facing View while orbiting the Sun
    if (isolated && !dv?.comparisonMode && !this.state.standOnEarthMode) {
      const camMode = dv?.cameraMode ?? 'side-on';
      if (camMode === 'side-on' || camMode === 'sun-facing') {
        this.followBody = 'earth';
        this.lastFollowPos.copy(earthPosNew);
        const curDist = Math.max(
          eRadius * 2.2,
          Math.min(eRadius * 12, this.camera.position.distanceTo(earthPosNew) || eRadius * 4.4)
        );
        const sidePerp = new THREE.Vector3(0, 1, 0).cross(sunDirVec).normalize();
        const desiredPos = earthPosNew.clone();
        if (camMode === 'side-on') {
          desiredPos.addScaledVector(sidePerp, curDist * 0.98).add(new THREE.Vector3(0, curDist * 0.11, 0));
        } else {
          desiredPos
            .addScaledVector(sunDirVec, curDist * 0.96)
            .addScaledVector(sidePerp, curDist * 0.08)
            .add(new THREE.Vector3(0, curDist * 0.09, 0));
        }
        const dampK = this.isSoftwareGl ? 1 : 1 - Math.exp(-7.5 * deltaSec);
        this.camera.position.lerp(desiredPos, dampK);
        this.controls.target.lerp(earthPosNew, dampK);
      }
    }

    // Keep the subtle west-to-east equatorial rotation arrow facing the viewer around the tilted polar axis
    if (this.state.layers.rotationArrow) {
      const camTiltLocal = this.earthRig.tiltGroup.worldToLocal(_v3.copy(this.camera.position));
      const camAz = Math.atan2(-camTiltLocal.z, camTiltLocal.x);
      this.earthRig.rotationArrowGroup.rotation.y = camAz;
    }

    // Position Observer location pin on Earth surface (hidden unless Observer section active)
    if (this.state.showObserverPin) {
      const obsLocal = latLonToSphereLocal(this.state.observer.latDeg, this.state.observer.lonDeg, 1.0);
      this.earthRig.observerPin.position.set(obsLocal.x, obsLocal.y, obsLocal.z);
      const obsNorm = _v3.set(obsLocal.x, obsLocal.y, obsLocal.z).normalize();
      this.earthRig.observerPin.quaternion.setFromUnitVectors(_up, obsNorm);
    }

    const camDistToEarth = this.camera.position.distanceTo(earthPosNew);
    const closeToEarth = camDistToEarth < Math.max(24, eRadius * 14);

    // Hide all Solar System planets, Sun mesh, orbits, and trajectory clutter in isolated Earth mode or Pale Blue Dot intro
    const hideSolarSystem = isolated || this.earthIntro.hideClutter;
    this.sunRig.root.visible = !hideSolarSystem;

    // 3. Update Moon position (geocentric offset scaled visibly in Exploration/Edu modes)
    const moonRig = this.planetRigs.get('moon');
    if (moonRig) {
      moonRig.root.visible = !hideSolarSystem;
      if (!hideSolarSystem) {
        const mLen = vecLength(lunar.geocentricPosKm);
        const mDirT = eclipticToThree({
          x: lunar.geocentricPosKm.x / Math.max(1, mLen),
          y: lunar.geocentricPosKm.y / Math.max(1, mLen),
          z: lunar.geocentricPosKm.z / Math.max(1, mLen),
        });
        const mOrbitR = scale.moonOrbitSceneRadius;
        moonRig.root.position.set(
          earthPosNew.x + mDirT.x * mOrbitR,
          earthPosNew.y + mDirT.y * mOrbitR,
          earthPosNew.z + mDirT.z * mOrbitR
        );
        moonRig.mesh.scale.setScalar(scale.getBodyRadius('moon'));
        // Synchronous rotation: Moon's near side continuously faces Earth
        moonRig.tiltGroup.lookAt(earthPosNew);

        // Update Moon orbit ring centered on Earth in inclined 5.145° plane
        const showMoonOrbit =
          this.state.layers.orbits &&
          (!closeToEarth || this.state.selectedBody === 'moon' || this.state.layers.latLonGrid);
        this.moonOrbitLine.visible = showMoonOrbit;
        if (showMoonOrbit) {
          const inc = 5.145 * DEG2RAD;
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i <= 72; i++) {
            const a = (i / 72) * Math.PI * 2;
            pts.push(
              new THREE.Vector3(
                earthPosNew.x + Math.cos(a) * mOrbitR,
                earthPosNew.y + Math.sin(a) * Math.sin(inc) * mOrbitR,
                earthPosNew.z + Math.sin(a) * Math.cos(inc) * mOrbitR
              )
            );
          }
          this.moonOrbitLine.geometry.dispose();
          this.moonOrbitLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
        }
      } else {
        this.moonOrbitLine.visible = false;
      }
    }

    // 4. Update all other planets
    for (const [id, rig] of this.planetRigs) {
      if (id === 'moon') continue;
      rig.root.visible = !hideSolarSystem;
      if (hideSolarSystem) continue;
      const st = states[id];
      const pt = eclipticToThree(scale.mapPositionAU(st.posAU));
      rig.root.position.set(pt.x, pt.y, pt.z);
      const r = scale.getBodyRadius(id);
      rig.mesh.scale.setScalar(r);
      if (rig.ringMesh) rig.ringMesh.scale.setScalar(r);
      const hrs = BODIES[id].siderealRotationPeriodHours;
      if (hrs !== 0) {
        const days = dateMs / 86400_000;
        rig.mesh.rotation.y = (days * (24 / hrs)) * Math.PI * 2;
      }
    }

    // 5. Update minimal orbital paths & optional sunlight/velocity vectors
    this.eclipticGrid.visible = !hideSolarSystem && this.state.layers.eclipticPlane;
    for (const [id, line] of this.orbitLines) {
      // Close to Earth, keep only Earth's actual orbital path around the Sun
      line.visible = !hideSolarSystem && this.state.layers.orbits && (id === 'earth' || !closeToEarth);
    }
    this.eventMarkersGroup.visible = !hideSolarSystem && this.state.layers.orbits && !closeToEarth;

    const showOrbitalDir =
      !hideSolarSystem && (this.state.layers.orbitalDirection || this.state.layers.vectors);
    this.velocityArrow.visible = showOrbitalDir;
    const velT = eclipticToThree(states.earth.velAUd);
    const vDir = _v3.set(velT.x, velT.y, velT.z);
    const speedKmS = states.earth.speedKmS;
    this.earthSpeedKmS = speedKmS;
    if (showOrbitalDir && vDir.lengthSq() > 1e-12) {
      vDir.normalize();
      // Start tangent arrow cleanly outside Earth's surface on the leading side
      const arrowStart = earthPosNew.clone().addScaledVector(vDir, eRadius * 1.30);
      const arrowLen = Math.max(eRadius * 2.0, (speedKmS - 27.5) * 1.8 + eRadius * 1.2);
      const headLen = Math.min(arrowLen * 0.30, eRadius * 0.42);
      this.velocityArrow.position.copy(arrowStart);
      this.velocityArrow.setDirection(vDir);
      this.velocityArrow.setLength(arrowLen, headLen, headLen * 0.55);
      this.velocityTipWorld.copy(arrowStart).addScaledVector(vDir, arrowLen + headLen * 0.25);
    }

    // Subtle highlighted segment of Earth's actual orbital path strictly ahead of Earth
    const showAhead =
      !hideSolarSystem &&
      this.state.layers.orbitalDirection &&
      this.state.layers.orbits &&
      this.earthOrbitPts3.length > 4;
    this.orbitalAheadLine.visible = showAhead;
    if (showAhead && vDir.lengthSq() > 1e-12) {
      const pts = this.earthOrbitPts3;
      const n = pts.length - 1; // last point duplicates first
      let bestIdx = 0;
      let bestDistSq = Infinity;
      for (let i = 0; i < n; i++) {
        const dSq = pts[i].distanceToSquared(earthPosNew);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      const nextPt = pts[(bestIdx + 1) % n];
      const stepVec = nextPt.clone().sub(pts[bestIdx]);
      const dirSign = stepVec.dot(vDir) >= 0 ? 1 : -1;
      const segCount = Math.max(12, Math.floor(n * 0.08));
      const aheadPts: THREE.Vector3[] = [earthPosNew.clone()];
      for (let s = 1; s <= segCount; s++) {
        const idx = (bestIdx + dirSign * s + n * 4) % n;
        aheadPts.push(pts[idx]);
      }
      this.orbitalAheadLine.geometry.dispose();
      this.orbitalAheadLine.geometry = new THREE.BufferGeometry().setFromPoints(aheadPts);
    }

    const showSunRay = !hideSolarSystem && (this.state.layers.sunRay || this.state.layers.vectors);
    this.sunToEarthLine.visible = showSunRay;
    if (showSunRay) {
      // Terminate ray cleanly at the tip of the subsolar zenith tick so it never pierces Earth
      const posAttr = this.sunToEarthLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      const sunPos = this.sunRig.root.position;
      const hitX = earthPosNew.x + sunDirVec.x * (eRadius * 1.16);
      const hitY = earthPosNew.y + sunDirVec.y * (eRadius * 1.16);
      const hitZ = earthPosNew.z + sunDirVec.z * (eRadius * 1.16);
      posAttr.setXYZ(0, sunPos.x, sunPos.y, sunPos.z);
      posAttr.setXYZ(1, hitX, hitY, hitZ);
      posAttr.needsUpdate = true;
      this.sunToEarthLine.computeLineDistances();
    }

    // 6. Memorial sequence, December Solstice sweep, Pale Blue Dot intro, OR smooth camera transitions
    const nowPerf = performance.now();
    const timeSec = nowPerf * 0.001;

    // Optional deep-space ambient particles stay strictly off during the memorial unless user toggles them on
    const targetParticleOpacity = this.memorialParticlesEnabled ? 0.22 : 0.0;
    if (this.memorial.active) {
      const step = this.memorial.step(earthPosNew, nowPerf);

      // Reveal solstice geometry immediately & strictly during Scene 7
      if (this.memorialShowSolsticeGuides !== step.showSolsticeGuides) {
        this.memorialShowSolsticeGuides = step.showSolsticeGuides;
        const sg = step.showSolsticeGuides;
        this.earthRig.equatorGroup.visible = sg;
        this.earthRig.tropicsGroup.visible = sg;
        this.earthRig.polarCirclesGroup.visible = sg;
        this.earthRig.axisGroup.visible = sg;
        this.earthRig.normalAndArcGroup.visible = sg;
        this.earthRig.subsolarPin.visible = sg;
        this.earthRig.subsolarLatLine.visible = sg;
        if (sg) {
          this.earthRig.updateSubsolarLat(solar.subsolarLatDeg);
        }
      }

      // Apply temporary cinematic drift offset to Earth ONLY (never modifies astronomical orbit/time!)
      this.earthRig.root.position.copy(earthPosNew).add(step.earthDriftOffset);

      if (Math.abs(step.cameraNear - this.camera.near) > 1e-6 || Math.abs(step.cameraFar - this.camera.far) > 1) {
        this.camera.near = step.cameraNear;
        this.camera.far = step.cameraFar;
        this.camera.updateProjectionMatrix();
      }

      this.camera.position.copy(step.cameraPos);
      this.controls.target.copy(step.cameraLookAt);
      this.camera.lookAt(step.cameraLookAt);
      this.camera.updateMatrixWorld();

      // Project Earth's visual center & apparent screen-space radius for scene-aware typography composition
      _v4.copy(this.earthRig.root.position).project(this.camera);
      const distToEarthVis = Math.max(0.01, this.camera.position.distanceTo(this.earthRig.root.position));
      const halfTanY = Math.tan(this.camera.fov * DEG2RAD * 0.5);
      const appRadFrac = Math.min(0.45, Math.max(0.002, (eRadius / (distToEarthVis * halfTanY)) * 0.5));
      step.snapshot.earthScreenX = _v4.z >= -1 && _v4.z <= 1 ? _v4.x * 0.5 + 0.5 : 0.5;
      step.snapshot.earthScreenY = _v4.z >= -1 && _v4.z <= 1 ? -_v4.y * 0.5 + 0.5 : 0.5;
      step.snapshot.earthScreenRadiusFrac = appRadFrac;

      this.sceneBgColor.lerpColors(this.introBgNormal, this.memorialVoidBg, step.bgDarkness);
      if (this.starFieldMat) this.starFieldMat.opacity = step.starOpacity;

      if (step.stageChanged) {
        this.callbacks.onMemorialStageChange?.(step.stage);
      }

      if (step.finished) {
        this.memorialShowSolsticeGuides = false;
        this.earthRig.root.position.copy(earthPosNew);
        this.restoreIntroVisuals();
        this.controls.target.copy(earthPosNew);
        this.camera.position.copy(step.cameraPos);
        this.camera.lookAt(earthPosNew);
        this.controls.update();

        this.earthIntro.phase = 'orbit';
        this.earthIntro.orbitStartTimeMs = nowPerf;
        this.earthIntro.orbitAngle = step.orbitAngle;
        this.earthIntro.orbitHorizR = step.orbitHorizR;
        this.earthIntro.orbitElevY = step.orbitElevY;
        this.callbacks.onEarthIntroPhaseChange?.('orbit');
      }
    }

    const pLerp = 1 - Math.exp(-2.0 * deltaSec);
    this.memorialParticlesOpacity += (targetParticleOpacity - this.memorialParticlesOpacity) * pLerp;
    this.memorialParticles.setTime(timeSec);
    this.memorialParticles.setOpacity(this.memorialParticlesOpacity);

    if (this.memorial.active) {
      // Handled above for the current frame
    } else if (this.solsticeSweep.active && !this.state.standOnEarthMode) {
      // December Solstice dark-side -> terminator -> sunlit-side cinematic illumination sweep
      const elapsedSec = (nowPerf - this.solsticeSweep.startTimeMs) / 1000;
      const u = Math.max(0, Math.min(1, elapsedSec / this.solsticeSweep.durationSec));
      const ease = u * u * (3 - 2 * u);
      let dAng = this.solsticeSweep.endAngle - this.solsticeSweep.startAngle;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      const az = this.solsticeSweep.startAngle + dAng * ease;
      this.camera.position.set(
        earthPosNew.x + Math.cos(az) * this.solsticeSweep.dist,
        earthPosNew.y + this.solsticeSweep.elevY,
        earthPosNew.z + Math.sin(az) * this.solsticeSweep.dist
      );
      this.controls.target.copy(earthPosNew);
      this.camera.lookAt(earthPosNew);
      if (u >= 1) {
        this.solsticeSweep.active = false;
        this.earthIntro.phase = 'orbit';
        this.earthIntro.orbitStartTimeMs = nowPerf;
        this.earthIntro.orbitAngle = az;
        this.earthIntro.orbitHorizR = this.solsticeSweep.dist;
        this.earthIntro.orbitElevY = this.solsticeSweep.elevY;
        this.callbacks.onEarthIntroPhaseChange?.('orbit');
      }
    } else if (this.earthIntro.phase === 'dot' || this.earthIntro.phase === 'approach') {
      const elapsedSec = (nowPerf - this.earthIntro.startTimeMs) / 1000;
      const { holdSec, approachSec, startDist, endDist, startAz, endAz, startElevYNorm, endElevYNorm } =
        this.earthIntro;

      // Shortest signed angle difference between startAz and endAz
      let dAz = endAz - startAz;
      while (dAz > Math.PI) dAz -= Math.PI * 2;
      while (dAz < -Math.PI) dAz += Math.PI * 2;

      const dHoldEnd = startDist * 0.96;

      if (elapsedSec < holdSec) {
        // Shot 1: Pale Blue Dot brief serene hold with micro-drift
        const uHold = Math.max(0, Math.min(1, elapsedSec / holdSec));
        const d = startDist * (1 - 0.04 * uHold);
        const az = startAz + dAz * (0.015 * uHold);
        const ey = startElevYNorm;
        const hR = Math.sqrt(Math.max(0, 1 - ey * ey));
        _v4.set(Math.cos(az) * hR, ey, Math.sin(az) * hR);
        this.camera.position.copy(earthPosNew).addScaledVector(_v4, d);
        this.controls.target.copy(earthPosNew);
        this.camera.lookAt(earthPosNew);
        this.sceneBgColor.copy(this.introBgDeep);
        if (this.starFieldMat) this.starFieldMat.opacity = 0.38;
      } else if (elapsedSec < holdSec + approachSec) {
        if (this.earthIntro.phase !== 'approach') {
          this.earthIntro.phase = 'approach';
          this.callbacks.onEarthIntroPhaseChange?.('approach');
        }
        // Shot 2: ~5s continuous eased logarithmic-distance approach
        const u = Math.max(0, Math.min(1, (elapsedSec - holdSec) / approachSec));
        const cubic = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        const quint = u < 0.5 ? 16 * Math.pow(u, 5) : 1 - Math.pow(-2 * u + 2, 5) / 2;
        const e = 0.55 * cubic + 0.45 * quint;

        const d = dHoldEnd * Math.pow(endDist / dHoldEnd, e);
        const az = startAz + dAz * (0.015 + 0.985 * e);
        const ey = startElevYNorm + (endElevYNorm - startElevYNorm) * e;
        const hR = Math.sqrt(Math.max(0, 1 - ey * ey));
        _v4.set(Math.cos(az) * hR, ey, Math.sin(az) * hR);

        // Adapt camera near clipping plane smoothly along vast distance range
        const desiredNear = Math.max(0.0005, Math.min(2.0, d * 0.004));
        if (Math.abs(desiredNear - this.earthIntro.lastNear) / this.earthIntro.lastNear > 0.1) {
          this.camera.near = desiredNear;
          this.camera.updateProjectionMatrix();
          this.earthIntro.lastNear = desiredNear;
        }

        // Smoothly lift deep black void and stars back toward normal space luminance
        const bgBlend = Math.max(0, Math.min(1, (u - 0.3) / 0.7));
        this.sceneBgColor.lerpColors(this.introBgDeep, this.introBgNormal, bgBlend);
        if (this.starFieldMat) {
          this.starFieldMat.opacity = 0.38 + (0.92 - 0.38) * bgBlend;
        }

        this.camera.position.copy(earthPosNew).addScaledVector(_v4, d);
        this.controls.target.copy(earthPosNew);
        this.camera.lookAt(earthPosNew);
      } else {
        // Seamless arrival at exact Earth Explorer default framing -> Shot 3 gentle orbit
        const hR = Math.sqrt(Math.max(0, 1 - endElevYNorm * endElevYNorm));
        _v4.set(Math.cos(endAz) * hR, endElevYNorm, Math.sin(endAz) * hR);
        _v5.copy(earthPosNew).addScaledVector(_v4, endDist);
        this.restoreIntroVisuals();
        this.camera.position.copy(_v5);
        this.controls.target.copy(earthPosNew);
        this.camera.lookAt(earthPosNew);
        this.controls.update();

        this.earthIntro.phase = 'orbit';
        this.earthIntro.orbitStartTimeMs = nowPerf;
        this.earthIntro.orbitAngle = endAz;
        this.earthIntro.orbitHorizR = hR * endDist;
        this.earthIntro.orbitElevY = endElevYNorm * endDist;
        this.callbacks.onEarthIntroPhaseChange?.('orbit');
      }
    } else if (this.earthIntro.phase === 'orbit' && !this.state.standOnEarthMode) {
      // Shot 3: Slow, graceful post-intro camera orbit independent of Earth's rotation
      const orbitElapsed = Math.max(0, (nowPerf - this.earthIntro.orbitStartTimeMs) / 1000);
      const tRamp = Math.min(1, orbitElapsed / 1.4);
      const rampFactor = tRamp * tRamp * (3 - 2 * tRamp);
      this.earthIntro.orbitAngle += this.earthIntro.orbitAngleSpeed * rampFactor * deltaSec;
      const az = this.earthIntro.orbitAngle;
      this.camera.position.set(
        earthPosNew.x + Math.cos(az) * this.earthIntro.orbitHorizR,
        earthPosNew.y + this.earthIntro.orbitElevY,
        earthPosNew.z + Math.sin(az) * this.earthIntro.orbitHorizR
      );
      this.controls.target.copy(earthPosNew);
      this.camera.lookAt(earthPosNew);
    } else if (this.camTransition.active && !this.state.standOnEarthMode) {
      const k = 1 - Math.exp(-5.0 * deltaSec);
      this.camera.position.lerp(this.camTransition.targetPos, k);
      this.controls.target.lerp(this.camTransition.targetLook, k);
      if (
        this.camera.position.distanceTo(this.camTransition.targetPos) < 0.08 &&
        this.controls.target.distanceTo(this.camTransition.targetLook) < 0.05
      ) {
        this.camTransition.active = false;
      }
    }

    // 7. Update Stand on Earth sky dome if active
    if (this.state.standOnEarthMode) {
      const sky = computeObserverSky(
        date,
        this.state.observer,
        this.state.overrides.axialTiltDeg
      );
      this.skyDome.updateFromSky(sky);
    }

    // 8. Throttled screen-space label projection (~20 Hz)
    const now = performance.now();
    if (now - this.lastLabelEmitMs > 50) {
      this.lastLabelEmitMs = now;
      this.emitProjectedLabels(date, solar, sunDirVec, effectiveTilt, earthPosNew, eRadius);
    }
  }

  private emitProjectedLabels(
    date: Date,
    solar: ReturnType<typeof computeSolarIllumination>,
    sunDirVec: THREE.Vector3,
    effectiveTiltDeg: number,
    earthPos: THREE.Vector3,
    eRadius: number
  ) {
    const isolated = Boolean(this.state.isolatedEarthMode);
    const dv = this.state.daylightViz;
    if (
      this.state.standOnEarthMode ||
      this.earthIntro.hideClutter ||
      (isolated && dv?.comparisonMode)
    ) {
      this.callbacks.onLabelsUpdate([]);
      return;
    }

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const labels: ProjectedLabel[] = [];

    const project = (
      worldPos: THREE.Vector3,
      id: string,
      text: string,
      color: string,
      sub?: string,
      kind: ProjectedLabel['kind'] = 'body',
      detailLines?: string[]
    ): ProjectedLabel | null => {
      _v3.copy(worldPos).project(this.camera);
      if (_v3.z < -1 || _v3.z > 1) return null;
      const sx = (_v3.x * 0.5 + 0.5) * w;
      const sy = (-_v3.y * 0.5 + 0.5) * h;
      if (sx < 16 || sx > w - 16 || sy < 48 || sy > h - 60) return null;
      const entry: ProjectedLabel = { id, text, x: sx, y: sy, color, sub, kind, detailLines };
      labels.push(entry);
      return entry;
    };

    const camDistToEarth = this.camera.position.distanceTo(earthPos);
    const closeToEarth = camDistToEarth < Math.max(24, eRadius * 14);
    const toCamDir = this.camera.position.clone().sub(earthPos).normalize();

    // Live Subsolar Point floating label (always responsive to subsolar toggles)
    let subsolarScreenPos: { x: number; y: number } | null = null;
    if (this.state.layers.subsolarMarker && camDistToEarth < Math.max(46, eRadius * 24)) {
      const sunFacingCam = sunDirVec.dot(toCamDir);
      if (sunFacingCam > -0.10) {
        const markerWorld = earthPos.clone().addScaledVector(sunDirVec, eRadius * 1.19);
        const detailLines: string[] = [];
        if (this.state.layers.subsolarCoordinates) {
          const latStr = `${Math.abs(solar.subsolarLatDeg).toFixed(2)}° ${solar.subsolarLatDeg >= 0 ? 'N' : 'S'}`;
          const lonStr = `${Math.abs(solar.subsolarLonDeg).toFixed(2)}° ${solar.subsolarLonDeg >= 0 ? 'E' : 'W'}`;
          const utcStr = `${date.toISOString().slice(11, 19)} UTC`;
          detailLines.push(`${latStr} · ${lonStr}`, utcStr);
        }
        const emitted = project(
          markerWorld,
          'subsolar-point',
          'SUBSOLAR POINT',
          '#fde68a',
          undefined,
          'subsolar',
          detailLines.length > 0 ? detailLines : undefined
        );
        if (emitted) subsolarScreenPos = { x: emitted.x, y: emitted.y };
      }
    }

    if (!this.state.layers.labels) {
      this.callbacks.onLabelsUpdate(labels);
      return;
    }

    // Body labels (hide Solar System clutter when isolated Earth mode or zoomed close to Earth)
    if (!isolated) {
      project(this.sunRig.root.position, 'sun', 'Sun', '#fbbf24');
      if (!closeToEarth) {
        project(earthPos, 'earth', 'Earth', '#38bdf8');
      }
      const moonRig = this.planetRigs.get('moon');
      if (moonRig && camDistToEarth < 65 && (!closeToEarth || this.state.selectedBody === 'moon')) {
        project(moonRig.root.position, 'moon', 'Moon', '#cbd5e1');
      }

      if (!closeToEarth) {
        for (const id of ORBIT_BODY_IDS) {
          if (id === 'earth') continue;
          const rig = this.planetRigs.get(id);
          if (!rig) continue;
          project(rig.root.position, id, BODIES[id].name, BODIES[id].color);
        }
        if (this.state.layers.orbits) {
          for (const meta of this.eventMarkerMeta) {
            project(meta.pos, `ev-${meta.label}`, meta.label, meta.color, undefined, 'event');
          }
        }
      }
    } else if (this.latestIncidence) {
      // Label SURFACE NORMAL & SOLAR ZENITH ANGLE cleanly in Daylight Visualization mode
      const normalTipWorld = this.earthRig.normalTipScaleLocal.clone();
      this.earthRig.scaleGroup.localToWorld(normalTipWorld);
      project(normalTipWorld, 'surface-normal', 'SURFACE NORMAL', '#7dd3fc', undefined, 'normal');

      const arcMidWorld = this.earthRig.zenithArcMidScaleLocal.clone();
      this.earthRig.scaleGroup.localToWorld(arcMidWorld);
      const angleLabel = `${this.latestIncidence.solarZenithAngleDeg.toFixed(1)}°`;
      project(
        arcMidWorld,
        'solar-zenith-angle',
        'SOLAR ZENITH ANGLE',
        this.latestIncidence.directSunlight ? '#fbbf24' : '#fb7185',
        angleLabel,
        'angle'
      );
    }

    // Five essential reference circle labels on front hemisphere when viewing Earth
    if (closeToEarth) {
      const camLocal = this.earthRig.spinGroup.worldToLocal(this.camera.position.clone());
      const camLonRad = Math.atan2(-camLocal.z, camLocal.x);
      const tropicLat = Math.abs(effectiveTiltDeg);
      const polarLat = 90 - tropicLat;

      const circleDefs: Array<{
        id: string;
        enabled: boolean;
        latDeg: number;
        text: string;
        color: string;
      }> = [
        {
          id: 'ref-equator',
          enabled: this.state.layers.equator,
          latDeg: 0,
          text: 'EQUATOR (0°)',
          color: '#7dd3fc',
        },
        {
          id: 'ref-cancer',
          enabled: this.state.layers.tropics,
          latDeg: tropicLat,
          text: `TROPIC OF CANCER (${tropicLat.toFixed(2)}° N)`,
          color: '#e8b85a',
        },
        {
          id: 'ref-capricorn',
          enabled: this.state.layers.tropics,
          latDeg: -tropicLat,
          text: `TROPIC OF CAPRICORN (${tropicLat.toFixed(2)}° S)`,
          color: '#e8b85a',
        },
        {
          id: 'ref-arctic',
          enabled: this.state.layers.polarCircles,
          latDeg: polarLat,
          text: `ARCTIC CIRCLE (${polarLat.toFixed(2)}° N)`,
          color: '#93c5fd',
        },
        {
          id: 'ref-antarctic',
          enabled: this.state.layers.polarCircles,
          latDeg: -polarLat,
          text: `ANTARCTIC CIRCLE (${polarLat.toFixed(2)}° S)`,
          color: '#93c5fd',
        },
      ];

      for (const c of circleDefs) {
        if (!c.enabled) continue;
        const latRad = c.latDeg * DEG2RAD;
        const tryOffsets = [-0.58, 0.58, 0.0];
        let placed = false;

        for (const offset of tryOffsets) {
          const lon = camLonRad + offset;
          const r = 1.015;
          const localPt = new THREE.Vector3(
            r * Math.cos(latRad) * Math.cos(lon),
            r * Math.sin(latRad),
            -r * Math.cos(latRad) * Math.sin(lon)
          );
          const worldPt = localPt.clone();
          this.earthRig.spinGroup.localToWorld(worldPt);
          const worldNormal = worldPt.clone().sub(earthPos).normalize();
          if (worldNormal.dot(toCamDir) < 0.25) continue;

          // Avoid colliding directly with the subsolar badge
          _v3.copy(worldPt).project(this.camera);
          if (_v3.z < -1 || _v3.z > 1) continue;
          const sx = (_v3.x * 0.5 + 0.5) * w;
          const sy = (-_v3.y * 0.5 + 0.5) * h;
          if (sx < 40 || sx > w - 40 || sy < 52 || sy > h - 68) continue;
          if (
            subsolarScreenPos &&
            Math.hypot(sx - subsolarScreenPos.x, sy - subsolarScreenPos.y) < 62 &&
            offset !== 0.0
          ) {
            continue;
          }

          labels.push({
            id: c.id,
            text: c.text,
            x: sx,
            y: sy,
            color: c.color,
            kind: 'circle',
          });
          placed = true;
          break;
        }
        void placed;
      }
    }

    // Clear scientific labels for Axial Tilt, North/South Poles, Earth Rotation, and Orbital Direction
    if (closeToEarth) {
      if (this.state.layers.axialTiltGizmo) {
        const tiltLabelPos = this.earthRig.tiltArcMidLocal.clone();
        this.earthRig.scaleGroup.localToWorld(tiltLabelPos);
        project(
          tiltLabelPos,
          'tilt-angle',
          `AXIAL TILT: ${effectiveTiltDeg.toFixed(2)}°`,
          '#fbbf24',
          this.state.overrides.axialTiltDeg !== null ? 'Hypothetical' : undefined
        );

        const nPolePos = new THREE.Vector3(0, 2.18, 0);
        this.earthRig.tiltGroup.localToWorld(nPolePos);
        project(nPolePos, 'north-pole', 'NORTH POLE', '#7dd3fc');

        const sPolePos = new THREE.Vector3(0, -2.08, 0);
        this.earthRig.tiltGroup.localToWorld(sPolePos);
        project(sPolePos, 'south-pole', 'SOUTH POLE', '#cbd5e1');
      }

      if (!isolated && this.state.layers.rotationArrow) {
        const rotTipWorld = this.earthRig.rotationArrowTipLocal.clone();
        this.earthRig.rotationArrowGroup.localToWorld(rotTipWorld);
        project(rotTipWorld, 'earth-rotation', 'EARTH ROTATION', '#7dd3fc', 'W → E');
      }

      if (!isolated && (this.state.layers.orbitalDirection || this.state.layers.vectors)) {
        project(
          this.velocityTipWorld,
          'orbital-direction',
          'ORBITAL DIRECTION',
          '#22d3ee',
          `${this.earthSpeedKmS.toFixed(2)} km/s`
        );
      }

      if (isolated && dv?.highlightedLatDeg !== null && dv?.highlightedLatDeg !== undefined) {
        const hLat = dv.highlightedLatDeg;
        const camLocal = this.earthRig.spinGroup.worldToLocal(this.camera.position.clone());
        const camLonRad = Math.atan2(-camLocal.z, camLocal.x);
        const hLatRad = hLat * DEG2RAD;
        const r = 1.025;
        const worldPt = new THREE.Vector3(
          r * Math.cos(hLatRad) * Math.cos(camLonRad),
          r * Math.sin(hLatRad),
          -r * Math.cos(hLatRad) * Math.sin(camLonRad)
        );
        this.earthRig.spinGroup.localToWorld(worldPt);
        const hrs = computeDaylightHoursAnalytic(hLat, solar.solarDeclinationDeg, -0.833);
        const latTag = `${Math.abs(hLat).toFixed(1)}° ${hLat >= 0 ? 'N' : 'S'}`;
        project(worldPt, 'highlight-lat', `LAT ${latTag}`, '#22d3ee', `${hrs.toFixed(1)}h day`);
      }
    }

    this.callbacks.onLabelsUpdate(labels);
  }

  private handleResize() {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w < 2 || h < 2) return;
    const aspect = w / h;
    // Widen vertical FOV slightly on portrait phones so planets remain framed
    const portraitBoost = aspect < 1 ? Math.min(20, (1 - aspect) * 32) : 0;
    this.camera.fov = 44 + portraitBoost;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.skyCamera.fov = 58 + portraitBoost * 0.5;
    this.skyCamera.aspect = aspect;
    this.skyCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 8);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 8);
  }

  private renderComparisonFourUp(dateMs: number) {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w < 4 || h < 4) return;

    const year = new Date(dateMs).getUTCFullYear();
    const events = getAnnualEvents(year).filter((e) => e.type === 'solstice' || e.type === 'equinox');
    const dec = events.find((e) => e.id.startsWith('dec-'));
    const mar = events.find((e) => e.id.startsWith('mar-'));
    const jun = events.find((e) => e.id.startsWith('jun-'));
    const sep = events.find((e) => e.id.startsWith('sep-'));
    const ordered = [dec, mar, jun, sep].filter((e): e is NonNullable<typeof e> => Boolean(e));
    if (ordered.length < 4) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const halfW = Math.floor(w / 2);
    const halfH = Math.floor(h / 2);
    const quadRects: Array<[number, number, number, number]> = [
      [0, halfH, halfW, h - halfH], // Top-Left: Dec Solstice
      [halfW, halfH, w - halfW, h - halfH], // Top-Right: Mar Equinox
      [0, 0, halfW, halfH], // Bottom-Left: Jun Solstice
      [halfW, 0, w - halfW, halfH], // Bottom-Right: Sep Equinox
    ];

    const savedPos = this.camera.position.clone();
    const savedTarget = this.controls.target.clone();
    const savedAspect = this.camera.aspect;
    const savedFov = this.camera.fov;
    const savedEarthPos = this.earthRig.root.position.clone();

    const ySign = this.state.observer.latDeg < 0 ? -1 : 1;
    // Preserve ONE identical inertial camera viewing direction & scale across all 4 quadrants!
    const offset = savedPos.clone().sub(savedTarget);
    const dist = Math.max(1e-3, offset.length());
    const eR = getScaleProfile(this.state.scaleMode).getBodyRadius('earth');
    if (dist < eR * 1.5 || dist > eR * 25) {
      offset.set(eR * 2.5, ySign * eR * 3.1, eR * 2.1);
    }

    this.renderer.setScissorTest(true);
    const quadAspect = Math.max(0.4, halfW / Math.max(1, halfH));
    this.camera.aspect = quadAspect;
    this.camera.fov = quadAspect < 1 ? Math.min(58, 44 + (1 - quadAspect) * 24) : 44;
    this.camera.updateProjectionMatrix();
    this.earthRig.root.position.set(0, 0, 0);
    this.camera.position.copy(offset);
    this.camera.lookAt(0, 0, 0);

    for (let i = 0; i < 4; i++) {
      // Evaluate each seasonal comparison at equivalent Local Solar Noon for the selected point
      const evDate = snapDateToLocalSolarTime(
        ordered[i].date,
        this.state.observer.lonDeg,
        12,
        this.state.overrides
      );
      const orient = computeEarthOrientation(
        evDate,
        this.state.overrides.axialTiltDeg,
        this.state.overrides.exaggeratePrecession
      );
      const solar = computeSolarIllumination(evDate, this.state.overrides);
      const inc = computeSurfaceIncidence(evDate, this.state.observer, this.state.overrides);
      const ncpT = eclipticToThree(orient.ncpEcliptic);
      _v3.set(ncpT.x, ncpT.y, ncpT.z).normalize();
      _q1.setFromUnitVectors(_up, _v3);
      this.earthRig.tiltGroup.quaternion.copy(_q1);
      this.earthRig.spinGroup.rotation.y = inc.gmstRad;

      const sunDirT = eclipticToThree(solar.sunDirEcliptic);
      const sunDirVec = _v2.set(sunDirT.x, sunDirT.y, sunDirT.z).normalize();
      this.earthRig.surfaceMat.uniforms.uSunDir.value.copy(sunDirVec);
      this.earthRig.surfaceMat.uniforms.uSolarDecRad.value = solar.solarDeclinationDeg * DEG2RAD;
      this.earthRig.cloudMat.uniforms.uSunDir.value.copy(sunDirVec);
      this.earthRig.innerHazeMat.uniforms.uSunDir.value.copy(sunDirVec);
      this.earthRig.atmoMat.uniforms.uSunDir.value.copy(sunDirVec);
      this.earthRig.subsolarPin.quaternion.setFromUnitVectors(_up, sunDirVec);
      if (this.earthRig.subsolarLatLine.visible) {
        this.earthRig.updateSubsolarLat(solar.subsolarLatDeg);
      }
      if (this.earthRig.sunlightVectorGroup.visible) {
        this.earthRig.sunlightVectorGroup.quaternion.setFromUnitVectors(_up, sunDirVec);
      }
      const effectiveTilt =
        this.state.overrides.axialTiltDeg !== null
          ? this.state.overrides.axialTiltDeg
          : orient.trueObliquityDeg;
      this.earthRig.updateTiltArc(effectiveTilt, _v3);

      // Update Surface Normal & Solar Zenith Angle arc on each of the 4 seasonal globes
      const locPt = latLonToSphereLocal(
        this.state.observer.latDeg,
        this.state.observer.lonDeg,
        1.006
      );
      _incOrigin
        .set(locPt.x, locPt.y, locPt.z)
        .applyAxisAngle(_up, inc.gmstRad)
        .applyQuaternion(this.earthRig.tiltGroup.quaternion);
      _incNorm.set(inc.normalWorld.x, inc.normalWorld.y, inc.normalWorld.z);
      _incSun.set(
        inc.sunDirFromSurfaceWorld.x,
        inc.sunDirFromSurfaceWorld.y,
        inc.sunDirFromSurfaceWorld.z
      );
      this.earthRig.updateSurfaceIncidence(_incOrigin, _incNorm, _incSun, inc.directSunlight);

      const [vx, vy, vw, vh] = quadRects[i];
      this.renderer.setViewport(vx, vy, vw, vh);
      this.renderer.setScissor(vx, vy, vw, vh);
      this.renderer.render(this.scene, this.camera);
    }

    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, w, h);
    this.earthRig.root.position.copy(savedEarthPos);
    this.camera.position.copy(savedPos);
    this.controls.target.copy(savedTarget);
    this.camera.aspect = savedAspect;
    this.camera.fov = savedFov;
    this.camera.updateProjectionMatrix();
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const deltaSec = Math.min(0.1, (now - this.lastRenderTimeMs) / 1000);
      this.lastRenderTimeMs = now;

      const curDateMs = this.simTimeProvider();
      // Drain at most one progressive Earth NASA map per frame (zero GPU hitch)
      this.earthRig.flushPendingTexture();
      // Bake deferred non-Earth procedural planet textures one per frame after initial Earth paint
      if (this.loopFrameCount >= 2 && this.pendingPlanetTextures.length > 0) {
        const nextId = this.pendingPlanetTextures.shift()!;
        const rig = this.planetRigs.get(nextId);
        if (rig) {
          const mat = rig.mesh.material as THREE.MeshStandardMaterial;
          mat.map = getPlanetTexture(nextId, this.maxAniso);
          mat.color.setHex(0xffffff);
        }
      }
      this.loopFrameCount++;
      this.rebuildOrbitsAndEvents(false);
      this.syncSimulationToScene(curDateMs, deltaSec);

      if (this.state.standOnEarthMode) {
        this.skyControls.update();
        this.renderer.render(this.skyDome.scene, this.skyCamera);
      } else if (this.state.isolatedEarthMode && this.state.daylightViz?.comparisonMode) {
        this.controls.update();
        this.renderComparisonFourUp(curDateMs);
      } else {
        // Bypass OrbitControls during Shot 1/2 and memorial choreography so extreme distances aren't clamped
        if (
          !this.memorial.active &&
          !this.solsticeSweep.active &&
          this.earthIntro.phase !== 'dot' &&
          this.earthIntro.phase !== 'approach'
        ) {
          this.controls.update();
        }
        this.renderer.render(this.scene, this.camera);
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResizeBound);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDownBound);
    dom.removeEventListener('pointerup', this.onPointerUpBound);
    dom.removeEventListener('dblclick', this.onDblClickBound);
    dom.removeEventListener('webglcontextlost', this.onContextLostBound);
    dom.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.earthRig.disposeAsync();
    this.pendingPlanetTextures.length = 0;
    this.controls.dispose();
    this.skyControls.dispose();
    this.skyDome.dispose();
    this.memorialParticles.dispose();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });

    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
