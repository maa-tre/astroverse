import * as THREE from 'three';
import {
  MEMORIAL_NARRATION_CUES,
  MEMORIAL_STAGE_TIMINGS,
  type MemorialFrameSnapshot,
  type MemorialStage,
} from './memorialTypes';

const DEG2RAD = Math.PI / 180;

const _camDir = new THREE.Vector3();
const _earthVisualPos = new THREE.Vector3();

function smoothstep01(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function smootherstep01(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function logLerp(a: number, b: number, t: number): number {
  const u = Math.max(0, Math.min(1, t));
  const safeA = Math.max(1e-5, a);
  const safeB = Math.max(1e-5, b);
  return safeA * Math.pow(safeB / safeA, u);
}

function evalFadeEnvelope(
  t: number,
  start: number,
  end: number,
  fadeIn: number,
  fadeOut: number
): number {
  if (t <= start || t >= end) return 0;
  const aIn = fadeIn > 0 ? smoothstep01((t - start) / fadeIn) : 1;
  const aOut = fadeOut > 0 ? smoothstep01((end - t) / fadeOut) : 1;
  return Math.min(aIn, aOut);
}

export interface MemorialStartFraming {
  earthPos: THREE.Vector3;
  earthRadius: number;
  toSun: THREE.Vector3;
  perp: THREE.Vector3;
  endOffset: THREE.Vector3;
  endDist: number;
  endDir: THREE.Vector3;
  pbdDist: number;
  southernHemisphere: boolean;
}

export interface MemorialStepOutput {
  finished: boolean;
  stageChanged: boolean;
  stage: MemorialStage;
  earthDriftOffset: THREE.Vector3;
  cameraPos: THREE.Vector3;
  cameraLookAt: THREE.Vector3;
  cameraNear: number;
  cameraFar: number;
  starOpacity: number;
  bgDarkness: number;
  showSolsticeGuides: boolean;
  orbitAngle: number;
  orbitHorizR: number;
  orbitElevY: number;
  snapshot: MemorialFrameSnapshot;
}

/**
 * Continuous 12-scene 3D controller for:
 *   "The Vastness, The Journey and The Return — Winter Solstice 2026"
 *   Dedicated to Apshan Thapa Magar.
 *
 * Earth itself is the central moving subject during departure (temporary visual offset only;
 * real orbital mechanics, axial tilt, rotation, and Sun direction remain 100% authentic).
 */
export class MemorialSequenceController {
  public active = false;
  public stage: MemorialStage = 'idle';

  private startTimeMs = 0;
  private earthRadius = 1.75;
  private endDist = 7.2;
  private pbdDist = 540;
  private endAz = 0;
  private endElevYNorm = 0.1;
  private orbitHorizR = 7.1;
  private orbitElevY = 0.74;
  private orbitAngle = 0;
  private lastNear = 0.01;
  private southernHemisphere = false;

  // Orthonormal departure corridor anchored to real sunlit Voyager phase angle
  private pbdDir = new THREE.Vector3(1, 0.12, 0);
  private driftDir = new THREE.Vector3(-1, -0.12, 0);
  private pbdAz = 0;
  private pbdElevYNorm = 0.12;

  private readonly outEarthDriftOffset = new THREE.Vector3();
  private readonly outCameraPos = new THREE.Vector3();
  private readonly outLookAt = new THREE.Vector3();
  private readonly outSnapshot: MemorialFrameSnapshot = {
    active: false,
    stage: 'idle',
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

  public start(framing: MemorialStartFraming, nowMs: number) {
    this.active = true;
    this.stage = 'scene-1-home';
    this.startTimeMs = nowMs;

    this.earthRadius = Math.max(0.001, framing.earthRadius);
    this.endDist = framing.endDist;
    this.pbdDist = framing.pbdDist;
    this.endAz = Math.atan2(framing.endDir.z, framing.endDir.x);
    this.endElevYNorm = framing.endDir.y;
    this.orbitHorizR = Math.hypot(framing.endOffset.x, framing.endOffset.z);
    this.orbitElevY = framing.endOffset.y;
    this.orbitAngle = this.endAz;
    this.southernHemisphere = framing.southernHemisphere;

    this.pbdDir
      .copy(framing.toSun)
      .multiplyScalar(Math.cos(36 * DEG2RAD))
      .addScaledVector(framing.perp, Math.sin(36 * DEG2RAD))
      .add(new THREE.Vector3(0, 0.12, 0))
      .normalize();
    this.driftDir.copy(this.pbdDir).negate();
    this.pbdAz = Math.atan2(this.pbdDir.z, this.pbdDir.x);
    this.pbdElevYNorm = this.pbdDir.y;

    this.lastNear = Math.max(0.0005, Math.min(0.25, this.endDist * 0.015));
    this.outEarthDriftOffset.set(0, 0, 0);
    this.updateSnapshot('scene-1-home', 0, 0);
  }

  public stop(finalStage: MemorialStage = 'idle') {
    this.active = false;
    this.stage = finalStage;
    this.outEarthDriftOffset.set(0, 0, 0);
    this.updateSnapshot(finalStage, 0, 0);
  }

  public getSnapshot(): MemorialFrameSnapshot {
    return this.outSnapshot;
  }

  private updateSnapshot(stage: MemorialStage, elapsedSec: number, stageProgress: number) {
    const T = MEMORIAL_STAGE_TIMINGS;
    let cueId = 0;
    let cueText = '';
    let cueOpacity = 0;
    let cueElapsed = 0;
    let cueDuration = 0;
    let cueFadeIn = 0;
    let cueFadeOut = 0;

    for (let i = 0; i < MEMORIAL_NARRATION_CUES.length; i++) {
      const cue = MEMORIAL_NARRATION_CUES[i];
      if (elapsedSec >= cue.startSec && elapsedSec <= cue.endSec) {
        cueId = cue.id;
        cueText = this.southernHemisphere && cue.southernText ? cue.southernText : cue.text;
        cueElapsed = elapsedSec - cue.startSec;
        cueDuration = Math.max(0.01, cue.endSec - cue.startSec);
        cueFadeIn = cue.fadeInSec;
        cueFadeOut = cue.fadeOutSec;
        cueOpacity = evalFadeEnvelope(
          elapsedSec,
          cue.startSec,
          cue.endSec,
          cue.fadeInSec,
          cue.fadeOutSec
        );
        break;
      }
    }

    // Scene 12 — Final three-part dedication (8.0s closing hold)
    const dedStart = T.s11HopeEnd;
    const dedEnd = T.s12DedicationEnd;
    const dedDuration = Math.max(0.01, dedEnd - dedStart);
    const dedElapsed = Math.max(0, elapsedSec - dedStart);
    const nameOp = evalFadeEnvelope(elapsedSec, dedStart + 0.5, dedEnd - 0.3, 1.05, 1.1);
    const subOp = evalFadeEnvelope(elapsedSec, dedStart + 1.6, dedEnd - 0.3, 1.0, 1.1);
    const closeOp = evalFadeEnvelope(elapsedSec, dedStart + 3.4, dedEnd - 0.3, 1.0, 1.1);

    // Subtle astronomical condition indicator during Scene 7 solstice
    const solsticeOp = evalFadeEnvelope(
      elapsedSec,
      T.s6ReturnDotEnd + 0.35,
      T.s7SolsticeEnd - 0.25,
      0.75,
      0.8
    );

    this.outSnapshot.active = this.active;
    this.outSnapshot.stage = stage;
    this.outSnapshot.elapsedSec = elapsedSec;
    this.outSnapshot.stageProgress = stageProgress;
    this.outSnapshot.activeCueId = cueId;
    this.outSnapshot.activeCueText = cueText;
    this.outSnapshot.activeCueOpacity = cueOpacity;
    this.outSnapshot.activeCueElapsedSec = cueElapsed;
    this.outSnapshot.activeCueDurationSec = cueDuration;
    this.outSnapshot.activeCueFadeInSec = cueFadeIn;
    this.outSnapshot.activeCueFadeOutSec = cueFadeOut;
    this.outSnapshot.dedicationElapsedSec = dedElapsed;
    this.outSnapshot.dedicationDurationSec = dedDuration;
    this.outSnapshot.dedicationNameOpacity = nameOp;
    this.outSnapshot.dedicationSubOpacity = subOp;
    this.outSnapshot.dedicationCloseOpacity = closeOp;
    this.outSnapshot.solsticeBadgeOpacity = solsticeOp;
  }

  public step(earthPos: THREE.Vector3, nowMs: number): MemorialStepOutput {
    const T = MEMORIAL_STAGE_TIMINGS;
    const elapsedSec = Math.max(0, (nowMs - this.startTimeMs) / 1000);
    const eR = this.earthRadius;

    // Distance milestones (camera-to-Earth perspective gap)
    const gapHome = this.endDist * 1.04;
    const gapJourneyEnd = this.endDist * 1.24;
    const gapDistEnd = Math.max(eR * 28.0, this.pbdDist * 0.16);
    const gapDotEnd = this.pbdDist; // Voyager 1 Pale Blue Dot (~5.5px desktop / 6.5px mobile)
    const gapLostEnd = this.pbdDist * 5.2; // <1px — almost indistinguishable in blackness
    const gapReturnMid = Math.max(eR * 11.5, this.endDist * 2.8);
    const gapSolstice = this.endDist * 1.22; // side-on solstice framing revealing axis & tilt
    const gapLightEnd = this.endDist * 1.05;
    const gapHopeEnd = this.endDist * 1.28;

    // Camera drift travel milestones through starfield (creates genuine depth parallax)
    const camJourney = eR * 6.5;
    const camDistance = eR * 24.0;
    const camDot = eR * 35.0;
    const camLost = eR * 37.5;

    let nextStage: MemorialStage = 'scene-1-home';
    let finished = false;
    let stageProgress = 0;

    let earthTravel = 0;
    let camTravel = 0;
    let gap = gapHome;
    let az = this.pbdAz;
    let ey = this.pbdElevYNorm;
    let starOpacity = 0.84;
    let bgDarkness = 0.35;
    let showSolsticeGuides = false;
    let useOrbitAngles = false;

    const shortestDAz = (from: number, to: number) => {
      let d = to - from;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return d;
    };
    const dAzPbdToEnd = shortestDAz(this.pbdAz, this.endAz);

    if (elapsedSec < T.s1HomeEnd) {
      // ── SCENE 1: OUR HOME (0 → 5.2s) ───────────────────────────────
      nextStage = 'scene-1-home';
      stageProgress = elapsedSec / T.s1HomeEnd;
      const u = smoothstep01(stageProgress);

      useOrbitAngles = true;
      az = this.pbdAz - 0.14 + 0.14 * u;
      ey = this.pbdElevYNorm + 0.02 * (1 - u);
      gap = gapHome;
      starOpacity = 0.84;
      bgDarkness = 0.35;
    } else if (elapsedSec < T.s2JourneyEnd) {
      // ── SCENE 2: THE BEGINNING OF THE JOURNEY (5.2 → 10.6s) ────────
      nextStage = 'scene-2-journey';
      stageProgress = (elapsedSec - T.s1HomeEnd) / (T.s2JourneyEnd - T.s1HomeEnd);
      const u = smootherstep01(stageProgress);

      camTravel = camJourney * u;
      gap = logLerp(gapHome, gapJourneyEnd, u);
      earthTravel = camTravel + (gap - gapHome);
      starOpacity = 0.84 - 0.12 * u;
      bgDarkness = 0.35 + 0.12 * u;
    } else if (elapsedSec < T.s3DistanceEnd) {
      // ── SCENE 3: THE GROWING DISTANCE (10.6 → 16.6s) ───────────────
      nextStage = 'scene-3-distance';
      stageProgress = (elapsedSec - T.s2JourneyEnd) / (T.s3DistanceEnd - T.s2JourneyEnd);
      const u = smoothstep01(stageProgress);

      camTravel = camJourney + (camDistance - camJourney) * u;
      gap = logLerp(gapJourneyEnd, gapDistEnd, u);
      earthTravel = camTravel + (gap - gapHome);
      starOpacity = 0.72 - 0.2 * u;
      bgDarkness = 0.47 + 0.24 * u;
    } else if (elapsedSec < T.s4DistantPointEnd) {
      // ── SCENE 4: OUR WORLD BECOMES A DISTANT POINT (16.6 → 23.0s) ──
      nextStage = 'scene-4-distant-point';
      stageProgress =
        (elapsedSec - T.s3DistanceEnd) / (T.s4DistantPointEnd - T.s3DistanceEnd);
      const uCam = 1 - Math.pow(1 - stageProgress, 2.2);
      const uGap = smootherstep01(stageProgress);

      camTravel = camDistance + (camDot - camDistance) * uCam;
      gap = logLerp(gapDistEnd, gapDotEnd, uGap);
      earthTravel = camTravel + (gap - gapHome);
      starOpacity = 0.52 - 0.18 * uGap;
      bgDarkness = 0.71 + 0.2 * uGap;
    } else if (elapsedSec < T.s5VastnessEnd) {
      // ── SCENE 5: INTO THE VASTNESS OF NOTHINGNESS (23.0 → 31.8s) ───
      nextStage = 'scene-5-vastness';
      stageProgress = (elapsedSec - T.s4DistantPointEnd) / (T.s5VastnessEnd - T.s4DistantPointEnd);
      // Drift out over first ~32% (~2.8s), then hold pure vast stillness before Quote 5 speaks
      const uTravel = smootherstep01(Math.min(1, stageProgress / 0.32));

      camTravel = camDot + (camLost - camDot) * uTravel;
      gap = logLerp(gapDotEnd, gapLostEnd, uTravel);
      earthTravel = camTravel + (gap - gapHome);
      starOpacity = 0.34 - 0.18 * uTravel;
      bgDarkness = 0.91 + 0.09 * uTravel;
    } else if (elapsedSec < T.s6ReturnDotEnd) {
      // ── SCENE 6: THE RETURN OF OUR LITTLE WORLD (31.8 → 37.6s) ─────
      nextStage = 'scene-6-return-dot';
      stageProgress = (elapsedSec - T.s5VastnessEnd) / (T.s6ReturnDotEnd - T.s5VastnessEnd);
      const u = smootherstep01(stageProgress);

      camTravel = camLost * (1 - u);
      gap = logLerp(gapLostEnd, gapReturnMid, u);
      earthTravel = (camLost + (gapLostEnd - gapHome)) * (1 - u);
      starOpacity = 0.16 + 0.42 * u;
      bgDarkness = 1.0 - 0.52 * u;
      useOrbitAngles = true;
      az = this.pbdAz + dAzPbdToEnd * (0.38 * u);
      ey = this.pbdElevYNorm + (this.endElevYNorm - this.pbdElevYNorm) * (0.38 * u);
    } else if (elapsedSec < T.s7SolsticeEnd) {
      // ── SCENE 7: RETURN THROUGH THE WINTER SOLSTICE (37.6 → 44.8s) ─
      nextStage = 'scene-7-solstice';
      stageProgress = (elapsedSec - T.s6ReturnDotEnd) / (T.s7SolsticeEnd - T.s6ReturnDotEnd);
      const uApproach = smootherstep01(Math.min(1, stageProgress / 0.52));

      useOrbitAngles = true;
      gap = logLerp(gapReturnMid, gapSolstice, uApproach);
      az = this.pbdAz + dAzPbdToEnd * (0.38 + 0.62 * uApproach) + 0.02 * stageProgress;
      ey = this.pbdElevYNorm + (this.endElevYNorm - this.pbdElevYNorm) * (0.38 + 0.62 * uApproach);
      starOpacity = 0.58 + 0.28 * uApproach;
      bgDarkness = 0.48 * (1 - uApproach);
      showSolsticeGuides = true;
    } else if (elapsedSec < T.s8LightEnd) {
      // ── SCENE 8: THE RETURN OF LIGHT (44.8 → 50.2s) ────────────────
      nextStage = 'scene-8-light';
      stageProgress = (elapsedSec - T.s7SolsticeEnd) / (T.s8LightEnd - T.s7SolsticeEnd);
      const u = smootherstep01(stageProgress);

      useOrbitAngles = true;
      gap = logLerp(gapSolstice, gapLightEnd, u);
      az = this.endAz + 0.02 - 0.02 * u;
      ey = this.endElevYNorm;
      starOpacity = 0.86 + 0.06 * u;
      bgDarkness = 0;
      showSolsticeGuides = false;
    } else if (elapsedSec < T.s9HomeAgainEnd) {
      // ── SCENE 9: QUIET RETURN TO EARTH (50.2 → 52.4s) ──────────────
      nextStage = 'scene-9-home-again';
      stageProgress = (elapsedSec - T.s8LightEnd) / (T.s9HomeAgainEnd - T.s8LightEnd);
      const u = smootherstep01(stageProgress);

      useOrbitAngles = true;
      gap = logLerp(gapLightEnd, this.endDist, u);
      az = this.endAz;
      ey = this.endElevYNorm;
      starOpacity = 0.92;
      bgDarkness = 0;
    } else if (elapsedSec < T.s10ReflectionEnd) {
      // ── SCENE 10: REFLECTION (52.4 → 57.8s) ────────────────────────
      nextStage = 'scene-10-reflection';
      stageProgress = (elapsedSec - T.s9HomeAgainEnd) / (T.s10ReflectionEnd - T.s9HomeAgainEnd);

      useOrbitAngles = true;
      gap = this.endDist;
      az = this.endAz + 0.24 * stageProgress;
      ey = this.endElevYNorm;
      starOpacity = 0.92;
      bgDarkness = 0;
    } else if (elapsedSec < T.s11HopeEnd) {
      // ── SCENE 11: THE HOPE OF MEETING AGAIN (57.8 → 63.4s) ─────────
      nextStage = 'scene-11-hope';
      stageProgress = (elapsedSec - T.s10ReflectionEnd) / (T.s11HopeEnd - T.s10ReflectionEnd);
      const u = smootherstep01(stageProgress);

      useOrbitAngles = true;
      gap = logLerp(this.endDist, gapHopeEnd, u);
      az = this.endAz + 0.24 + 0.1 * u;
      ey = this.endElevYNorm + 0.025 * u;
      starOpacity = 0.92 - 0.1 * u;
      bgDarkness = 0.18 * u;
    } else if (elapsedSec < T.s12DedicationEnd) {
      // ── SCENE 12: FINAL DEDICATION (63.4 → 71.4s) ──────────────────
      nextStage = 'scene-12-dedication';
      stageProgress = (elapsedSec - T.s11HopeEnd) / (T.s12DedicationEnd - T.s11HopeEnd);
      const u = smoothstep01(stageProgress);

      useOrbitAngles = true;
      gap = logLerp(gapHopeEnd, this.endDist * 1.12, u);
      az = this.endAz + 0.34 - 0.34 * u;
      ey = this.endElevYNorm + 0.025 * (1 - u);
      starOpacity = 0.82 + 0.1 * u;
      bgDarkness = 0.18 * (1 - u);
    } else {
      // Seamless handoff to Earth Explorer (App.tsx enables 3 hr/s simulation speed!)
      nextStage = 'complete';
      finished = true;
      stageProgress = 1;
      useOrbitAngles = true;
      gap = this.endDist;
      az = this.endAz;
      ey = this.endElevYNorm;
      starOpacity = 0.92;
      bgDarkness = 0;
      this.active = false;
    }

    if (useOrbitAngles) {
      this.outEarthDriftOffset.set(0, 0, 0);
      const hR = Math.sqrt(Math.max(0, 1 - ey * ey));
      _camDir.set(Math.cos(az) * hR, ey, Math.sin(az) * hR);
      this.outCameraPos.copy(earthPos).addScaledVector(_camDir, gap);
      this.outLookAt.copy(earthPos);
      // In Scene 6 return from vast dot, keep smooth visual Earth pull-back if offset > 0
      if (nextStage === 'scene-6-return-dot') {
        this.outEarthDriftOffset.copy(this.driftDir).multiplyScalar(earthTravel);
        _earthVisualPos.copy(earthPos).add(this.outEarthDriftOffset);
        this.outCameraPos.copy(_earthVisualPos).addScaledVector(_camDir, gap);
        this.outLookAt.copy(_earthVisualPos);
      }
    } else {
      this.outEarthDriftOffset.copy(this.driftDir).multiplyScalar(earthTravel);
      _earthVisualPos.copy(earthPos).add(this.outEarthDriftOffset);
      this.outCameraPos
        .copy(earthPos)
        .addScaledVector(this.pbdDir, gapHome)
        .addScaledVector(this.driftDir, camTravel);
      this.outLookAt.copy(_earthVisualPos);
    }

    const desiredNear = Math.max(0.0005, Math.min(2.0, gap * 0.005));
    const desiredFar = Math.max(24000, this.pbdDist * 16);

    const stageChanged = this.stage !== nextStage;
    this.stage = nextStage;
    this.updateSnapshot(nextStage, elapsedSec, stageProgress);

    let applyNear = this.lastNear;
    if (Math.abs(desiredNear - this.lastNear) / Math.max(1e-6, this.lastNear) > 0.08) {
      applyNear = desiredNear;
      this.lastNear = desiredNear;
    }

    return {
      finished,
      stageChanged,
      stage: nextStage,
      earthDriftOffset: this.outEarthDriftOffset,
      cameraPos: this.outCameraPos,
      cameraLookAt: this.outLookAt,
      cameraNear: applyNear,
      cameraFar: desiredFar,
      starOpacity,
      bgDarkness,
      showSolsticeGuides,
      orbitAngle: az,
      orbitHorizR: Math.hypot(
        this.outCameraPos.x - earthPos.x,
        this.outCameraPos.z - earthPos.z
      ),
      orbitElevY: this.outCameraPos.y - earthPos.y,
      snapshot: this.outSnapshot,
    };
  }
}
