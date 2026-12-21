import * as THREE from 'three';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export const GROUND_OBSERVER_EYE_HEIGHT = 1.6;
export const GROUND_FOV_MIN = 10;
export const GROUND_FOV_MAX = 86;
export const GROUND_PITCH_MIN_DEG = -6;
export const GROUND_PITCH_MAX_DEG = 89.5;

export interface GroundObserverHeading {
  azDeg: number;
  altDeg: number;
  fovDeg: number;
  isDragging: boolean;
}

export interface GroundObserverControlsOptions {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLElement;
  initialAzDeg?: number;
  initialAltDeg?: number;
  initialFovDeg?: number;
  onToggleGuides?: () => void;
  onResetView?: () => void;
}

export interface GroundObserverControls {
  /** Frame-rate independent update; call once per animation frame */
  update: (dtSec: number) => void;
  /** Smoothly glide gaze & optical FOV toward an Alt/Az target using shortest azimuth path */
  glideTo: (altDeg: number, azDeg: number, fovDeg?: number, instant?: boolean) => void;
  /** Multiplicatively adjust optical FOV (factor < 1 zooms in, > 1 zooms out) */
  zoomByFactor: (factor: number) => void;
  /** Set target optical FOV directly (clamped to valid range) */
  setTargetFov: (fovDeg: number) => void;
  /** Get current normalized gaze direction & FOV */
  getHeading: () => GroundObserverHeading;
  /** Remove event listeners and clean up pointer state */
  dispose: () => void;
}

function normalizeDeg360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

function shortestAngleDeltaRad(fromRad: number, toRad: number): number {
  let diff = (toRad - fromRad) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * True eye-level first-person ground-observer camera controller.
 * Uses Euler YXZ ordering so the horizon remains perfectly level at all azimuths
 * with zero orbital parallax, smooth zoom-scaled inertial drag, multi-touch pinch
 * zooming, smooth wheel/trackpad optical zoom, and shortest-path animated glides.
 *
 * Coordinate frame matches SkyDomeScene:
 *   az = 0° -> North (-Z), az = 90° -> East (+X), alt = 90° -> Zenith (+Y).
 */
export function createGroundObserverControls({
  camera,
  domElement,
  initialAzDeg = 180,
  initialAltDeg = 20,
  initialFovDeg = 56,
  onToggleGuides,
  onResetView,
}: GroundObserverControlsOptions): GroundObserverControls {
  camera.position.set(0, GROUND_OBSERVER_EYE_HEIGHT, 0);
  camera.rotation.order = 'YXZ';

  const reducedMotionQuery =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  const isReducedMotion = () => Boolean(reducedMotionQuery?.matches);

  // Core orientation state (radians internally for zero trig overhead)
  let az = initialAzDeg * DEG2RAD;
  let alt = THREE.MathUtils.clamp(initialAltDeg, GROUND_PITCH_MIN_DEG, GROUND_PITCH_MAX_DEG) * DEG2RAD;
  let fov = THREE.MathUtils.clamp(initialFovDeg, GROUND_FOV_MIN, GROUND_FOV_MAX);
  let targetFov = fov;

  // Inertial angular velocity (rad/sec)
  let velAz = 0;
  let velAlt = 0;
  let dragStartTime = 0;
  let lastMoveTime = 0;

  // Smooth scripted target glide state
  let isGliding = false;
  let glideTargetAz = az;
  let glideTargetAlt = alt;

  // Keyboard hold state
  const keysHeld = new Set<string>();

  // Multi-pointer tracking for seamless 1-finger look <-> 2-finger pinch zoom
  const activePointers = new Map<number, { x: number; y: number }>();
  let lastPinchDist = 0;
  let isDragging = false;

  const applyCameraTransform = () => {
    camera.position.set(0, GROUND_OBSERVER_EYE_HEIGHT, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = -az;
    camera.rotation.x = alt;
    camera.rotation.z = 0;

    if (Math.abs(camera.fov - fov) > 0.005) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  };

  const setCursor = (dragging: boolean) => {
    domElement.style.cursor = dragging ? 'grabbing' : 'grab';
  };

  const cancelGlide = () => {
    isGliding = false;
  };

  const radPerPixel = (): number => {
    const h = Math.max(200, domElement.clientHeight || window.innerHeight);
    const vFovRad = fov * DEG2RAD;
    // Slight >1 feel makes swiping across the sky feel crisp and effortless
    return (vFovRad / h) * 1.12;
  };

  const getPinchDistance = (): number => {
    const it = activePointers.values();
    const a = it.next().value;
    const b = it.next().value;
    if (!a || !b) return 0;
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    domElement.focus({ preventScroll: true });
    try {
      domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture support
    }
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cancelGlide();

    const now = performance.now();
    if (activePointers.size === 1) {
      isDragging = true;
      velAz = 0;
      velAlt = 0;
      dragStartTime = now;
      lastMoveTime = now;
      lastPinchDist = 0;
      setCursor(true);
    } else if (activePointers.size === 2) {
      lastPinchDist = getPinchDistance();
      velAz = 0;
      velAlt = 0;
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const prev = activePointers.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    const now = performance.now();

    if (activePointers.size === 2) {
      const dist = getPinchDistance();
      if (lastPinchDist > 8 && dist > 8) {
        // Pinch apart zooms in (smaller FOV), pinch together zooms out (larger FOV)
        const ratio = lastPinchDist / dist;
        targetFov = THREE.MathUtils.clamp(targetFov * ratio, GROUND_FOV_MIN, GROUND_FOV_MAX);
        // Also gently pan with pinch midpoint when user shifts both fingers
        const scale = radPerPixel() * 0.45;
        az -= dx * scale;
        alt = THREE.MathUtils.clamp(
          alt + dy * scale,
          GROUND_PITCH_MIN_DEG * DEG2RAD,
          GROUND_PITCH_MAX_DEG * DEG2RAD
        );
      }
      lastPinchDist = dist;
      lastMoveTime = now;
      return;
    }

    if (activePointers.size === 1) {
      const scale = radPerPixel();
      const dAz = -dx * scale;
      const dAlt = dy * scale;

      az += dAz;
      alt = THREE.MathUtils.clamp(
        alt + dAlt,
        GROUND_PITCH_MIN_DEG * DEG2RAD,
        GROUND_PITCH_MAX_DEG * DEG2RAD
      );

      // Compute smoothed angular velocity for buttery inertial release
      const dtMs = Math.max(8, Math.min(64, now - lastMoveTime));
      const instVelAz = dAz / (dtMs / 1000);
      const instVelAlt = dAlt / (dtMs / 1000);
      const blend = now - dragStartTime < 45 ? 0.85 : 0.45;
      velAz = THREE.MathUtils.lerp(velAz, THREE.MathUtils.clamp(instVelAz, -4.5, 4.5), blend);
      velAlt = THREE.MathUtils.lerp(velAlt, THREE.MathUtils.clamp(instVelAlt, -3.2, 3.2), blend);
      lastMoveTime = now;
    }
  };

  const onPointerUpOrCancel = (e: PointerEvent) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);
    try {
      if (domElement.hasPointerCapture(e.pointerId)) {
        domElement.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Safe no-op
    }

    if (activePointers.size < 2) {
      lastPinchDist = 0;
    }
    if (activePointers.size === 0) {
      isDragging = false;
      setCursor(false);
      // If pointer stopped moving for >85ms before release, bleed off inertia cleanly
      const pauseMs = performance.now() - lastMoveTime;
      if (pauseMs > 85 || isReducedMotion()) {
        velAz = 0;
        velAlt = 0;
      } else if (pauseMs > 30) {
        const bleed = 1 - (pauseMs - 30) / 55;
        velAz *= Math.max(0, bleed);
        velAlt *= Math.max(0, bleed);
      }
    }
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    let delta = e.deltaY;
    if (e.deltaMode === 1) delta *= 32; // lines -> px
    else if (e.deltaMode === 2) delta *= 420; // pages -> px
    delta = THREE.MathUtils.clamp(delta, -180, 180);

    // Log-space scaling makes wheel & trackpad pinch feel uniform at both 86° and 10° FOV
    const sensitivity = e.ctrlKey ? 0.0065 : 0.00145;
    const zoomFactor = Math.exp(delta * sensitivity);
    targetFov = THREE.MathUtils.clamp(targetFov * zoomFactor, GROUND_FOV_MIN, GROUND_FOV_MAX);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
    ) {
      return;
    }

    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      cancelGlide();
      keysHeld.add(e.key);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      targetFov = THREE.MathUtils.clamp(targetFov * 0.84, GROUND_FOV_MIN, GROUND_FOV_MAX);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      targetFov = THREE.MathUtils.clamp(targetFov * 1.19, GROUND_FOV_MIN, GROUND_FOV_MAX);
    } else if (e.key === 'g' || e.key === 'G') {
      onToggleGuides?.();
    } else if (e.key === 'r' || e.key === 'R') {
      onResetView?.();
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    keysHeld.delete(e.key);
  };

  const onBlur = () => {
    keysHeld.clear();
    activePointers.clear();
    isDragging = false;
    setCursor(false);
    velAz = 0;
    velAlt = 0;
  };

  setCursor(false);
  domElement.style.touchAction = 'none';
  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUpOrCancel);
  domElement.addEventListener('pointercancel', onPointerUpOrCancel);
  domElement.addEventListener('wheel', onWheel, { passive: false });
  domElement.addEventListener('keydown', onKeyDown);
  domElement.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  applyCameraTransform();

  const update = (dtRaw: number) => {
    const dt = Math.min(0.05, Math.max(0.001, dtRaw));
    const reduced = isReducedMotion();

    // Keyboard panning scaled smoothly by current FOV
    if (keysHeld.size > 0) {
      const keySpeedRad = Math.max(0.18, (fov / 56) * 0.92);
      if (keysHeld.has('ArrowLeft')) az -= keySpeedRad * dt;
      if (keysHeld.has('ArrowRight')) az += keySpeedRad * dt;
      if (keysHeld.has('ArrowUp')) alt += keySpeedRad * 0.72 * dt;
      if (keysHeld.has('ArrowDown')) alt -= keySpeedRad * 0.72 * dt;
      alt = THREE.MathUtils.clamp(
        alt,
        GROUND_PITCH_MIN_DEG * DEG2RAD,
        GROUND_PITCH_MAX_DEG * DEG2RAD
      );
      velAz = 0;
      velAlt = 0;
    }

    // Scripted shortest-path glide toward celestial target
    if (isGliding) {
      const lambda = reduced ? 28 : 6.2;
      const dAz = shortestAngleDeltaRad(az, glideTargetAz);
      const dAlt = glideTargetAlt - alt;
      const step = 1 - Math.exp(-lambda * dt);
      az += dAz * step;
      alt += dAlt * step;
      if (Math.abs(dAz) < 0.0012 && Math.abs(dAlt) < 0.0012) {
        az = glideTargetAz;
        alt = glideTargetAlt;
        isGliding = false;
      }
    } else if (!isDragging && (Math.abs(velAz) > 0.0005 || Math.abs(velAlt) > 0.0005)) {
      // Natural inertial coasting with gentle exponential friction
      az += velAz * dt;
      alt += velAlt * dt;

      const minAltRad = GROUND_PITCH_MIN_DEG * DEG2RAD;
      const maxAltRad = GROUND_PITCH_MAX_DEG * DEG2RAD;
      if (alt <= minAltRad) {
        alt = minAltRad;
        velAlt = 0;
      } else if (alt >= maxAltRad) {
        alt = maxAltRad;
        velAlt = 0;
      }

      const decay = Math.exp(-(reduced ? 22 : 5.2) * dt);
      velAz *= decay;
      velAlt *= decay;
      if (Math.abs(velAz) < 0.0008) velAz = 0;
      if (Math.abs(velAlt) < 0.0008) velAlt = 0;
    }

    // Smooth optical FOV damping
    const fovLambda = reduced ? 30 : 10.5;
    fov = damp(fov, targetFov, fovLambda, dt);
    if (Math.abs(fov - targetFov) < 0.01) fov = targetFov;

    applyCameraTransform();
  };

  const glideTo = (altDeg: number, azDeg: number, fovDeg?: number, instant = false) => {
    const clampedAlt = THREE.MathUtils.clamp(
      altDeg,
      GROUND_PITCH_MIN_DEG,
      GROUND_PITCH_MAX_DEG
    );
    const wrappedAz = normalizeDeg360(azDeg) * DEG2RAD;
    const targetAltRad = clampedAlt * DEG2RAD;
    const clampedFov =
      fovDeg !== undefined
        ? THREE.MathUtils.clamp(fovDeg, GROUND_FOV_MIN, GROUND_FOV_MAX)
        : targetFov;

    velAz = 0;
    velAlt = 0;
    targetFov = clampedFov;

    if (instant || isReducedMotion()) {
      az = wrappedAz;
      alt = targetAltRad;
      fov = clampedFov;
      isGliding = false;
      applyCameraTransform();
      return;
    }

    glideTargetAz = wrappedAz;
    glideTargetAlt = targetAltRad;
    isGliding = true;
  };

  const zoomByFactor = (factor: number) => {
    targetFov = THREE.MathUtils.clamp(targetFov * factor, GROUND_FOV_MIN, GROUND_FOV_MAX);
  };

  const setTargetFov = (fovDeg: number) => {
    targetFov = THREE.MathUtils.clamp(fovDeg, GROUND_FOV_MIN, GROUND_FOV_MAX);
  };

  const getHeading = (): GroundObserverHeading => ({
    azDeg: normalizeDeg360(az * RAD2DEG),
    altDeg: alt * RAD2DEG,
    fovDeg: fov,
    isDragging,
  });

  const dispose = () => {
    domElement.removeEventListener('pointerdown', onPointerDown);
    domElement.removeEventListener('pointermove', onPointerMove);
    domElement.removeEventListener('pointerup', onPointerUpOrCancel);
    domElement.removeEventListener('pointercancel', onPointerUpOrCancel);
    domElement.removeEventListener('wheel', onWheel);
    domElement.removeEventListener('keydown', onKeyDown);
    domElement.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    activePointers.clear();
    keysHeld.clear();
  };

  return {
    update,
    glideTo,
    zoomByFactor,
    setTargetFov,
    getHeading,
    dispose,
  };
}
