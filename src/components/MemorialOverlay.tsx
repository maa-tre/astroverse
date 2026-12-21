import { useEffect, useRef } from 'react';
import { Sparkles, Volume2, VolumeX } from 'lucide-react';
import {
  MEMORIAL_DEDICATION,
  type MemorialFrameSnapshot,
  type MemorialStage,
} from '../memorial/memorialTypes';
import {
  getCinemaFontFamily,
  MEMORIAL_DEDICATION_STYLE,
  MEMORIAL_TYPOGRAPHY_CUES,
  type CinemaAnchor,
  type TypographyCueConfig,
} from '../memorial/memorialTypography';

interface MemorialOverlayProps {
  stage: MemorialStage;
  isSouthernHemisphere: boolean;
  getSnapshot: () => MemorialFrameSnapshot;
  particlesEnabled: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  onToggleParticles: () => void;
  onToggleSound: () => void;
  onChangeVolume: (volume: number) => void;
  onSkip: () => void;
}

function isMemorialActiveStage(stage: MemorialStage): boolean {
  return (
    stage === 'scene-1-home' ||
    stage === 'scene-2-journey' ||
    stage === 'scene-3-distance' ||
    stage === 'scene-4-distant-point' ||
    stage === 'scene-5-vastness' ||
    stage === 'scene-6-return-dot' ||
    stage === 'scene-7-solstice' ||
    stage === 'scene-8-light' ||
    stage === 'scene-9-home-again' ||
    stage === 'scene-10-reflection' ||
    stage === 'scene-11-hope' ||
    stage === 'scene-12-dedication'
  );
}

function smooth01(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3);
}

function easeInQuad(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t;
}

function parseEm(val: string): number {
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : 0;
}

interface ResolvedPlacement {
  left?: string;
  right?: string;
  top?: string;
  bottom?: string;
  transformBase: string;
  textAlign: 'left' | 'right' | 'center';
  maxWidth: string;
}

/**
 * Resolves a scene-aware negative-space screen placement avoiding Earth's live projected bounds.
 */
function resolvePlacement(
  cfg: TypographyCueConfig,
  isMobile: boolean,
  earthX: number,
  earthY: number,
  earthRFrac: number,
  viewportAspect: number
): ResolvedPlacement {
  const anchorRaw: CinemaAnchor = isMobile ? cfg.anchorMobile : cfg.anchorDesktop;
  const align: 'left' | 'right' | 'center' = isMobile ? cfg.alignMobile : cfg.alignDesktop;
  const maxWidth = isMobile ? cfg.maxWidthMobile : cfg.maxWidthDesktop;

  // Approximate Earth horizontal radius fraction in viewport width
  const earthRX = earthRFrac / Math.max(0.5, viewportAspect);
  const sideMargin = isMobile ? '6%' : 'clamp(36px, 6.2vw, 96px)';

  // Resolve automatic mirroring into whichever half of the frame offers more open space
  let anchor: CinemaAnchor = anchorRaw;
  if (anchor === 'auto-opposite-mid') {
    anchor = earthX >= 0.5 ? 'left-mid' : 'right-mid';
  } else if (anchor === 'auto-opposite-lower') {
    anchor = earthX >= 0.5 ? 'left-lower' : 'right-lower';
  }

  // When Earth is large & centered on desktop, keep side copy strictly outside its limb
  const clampedSideMax =
    !isMobile && earthRFrac > 0.14 && earthX > 0.36 && earthX < 0.64
      ? `min(${maxWidth}, ${Math.max(22, Math.round((0.5 - earthRX - 0.085) * 100))}vw)`
      : maxWidth;

  if (isMobile) {
    // Compact safe mobile boundaries — never overlap Earth center or bottom controls
    const earthNearBottom = earthY > 0.6 && earthRFrac > 0.12;
    if (anchor === 'center-vast' && !earthNearBottom) {
      return {
        left: '50%',
        top: '56%',
        transformBase: 'translate(-50%, -50%)',
        textAlign: align,
        maxWidth,
      };
    }
    if (earthNearBottom) {
      return {
        left: '50%',
        top: '13%',
        transformBase: 'translateX(-50%)',
        textAlign: align,
        maxWidth,
      };
    }
    if (align === 'left') {
      return {
        left: sideMargin,
        bottom: '13%',
        transformBase: 'translate(0, 0)',
        textAlign: 'left',
        maxWidth,
      };
    }
    if (align === 'right') {
      return {
        right: sideMargin,
        bottom: '13%',
        transformBase: 'translate(0, 0)',
        textAlign: 'right',
        maxWidth,
      };
    }
    return {
      left: '50%',
      bottom: '12.5%',
      transformBase: 'translateX(-50%)',
      textAlign: 'center',
      maxWidth,
    };
  }

  switch (anchor) {
    case 'left-upper':
      return { left: sideMargin, top: '18%', transformBase: 'translate(0, 0)', textAlign: align, maxWidth: clampedSideMax };
    case 'left-mid':
      return { left: sideMargin, top: '50%', transformBase: 'translate(0, -50%)', textAlign: align, maxWidth: clampedSideMax };
    case 'left-lower':
      return { left: sideMargin, bottom: '12%', transformBase: 'translate(0, 0)', textAlign: align, maxWidth: clampedSideMax };
    case 'right-upper':
      return { right: sideMargin, top: '18%', transformBase: 'translate(0, 0)', textAlign: align, maxWidth: clampedSideMax };
    case 'right-mid':
      return { right: sideMargin, top: '50%', transformBase: 'translate(0, -50%)', textAlign: align, maxWidth: clampedSideMax };
    case 'right-lower':
      return { right: sideMargin, bottom: '12.5%', transformBase: 'translate(0, 0)', textAlign: align, maxWidth: clampedSideMax };
    case 'upper-center':
      return { left: '50%', top: '13%', transformBase: 'translateX(-50%)', textAlign: 'center', maxWidth };
    case 'center-vast':
      return {
        left: '50%',
        top: earthY < 0.48 ? '62%' : '36%',
        transformBase: 'translate(-50%, -50%)',
        textAlign: 'center',
        maxWidth,
      };
    case 'lower-center':
    default:
      return { left: '50%', bottom: '10.5%', transformBase: 'translateX(-50%)', textAlign: 'center', maxWidth };
  }
}

interface MountedFragment {
  el: HTMLSpanElement;
  delayFrac: number;
  revealSec: number;
  lingerExitSec: number;
  baseOpacityMult: number;
}

/**
 * Dynamic, scene-aware cinematic motion typography overlay for the 12-scene Memorial Experience.
 * - Zero React re-renders per frame (driven directly via RAF reading engine snapshots).
 * - Each of the 23 narration cues + Scene 12 dedication has bespoke font pairing, hierarchy,
 *   negative-space placement, optical reveal/exit choreography, and phrase-level timing.
 * - Respects prefers-reduced-motion automatically.
 */
export function MemorialOverlay({
  stage,
  isSouthernHemisphere,
  getSnapshot,
  particlesEnabled,
  soundEnabled,
  soundVolume,
  onToggleParticles,
  onToggleSound,
  onChangeVolume,
  onSkip,
}: MemorialOverlayProps) {
  const isActive = isMemorialActiveStage(stage);

  const stageRootRef = useRef<HTMLDivElement | null>(null);
  const cueWrapRef = useRef<HTMLDivElement | null>(null);
  const cueScrimRef = useRef<HTMLDivElement | null>(null);
  const cueEyebrowRef = useRef<HTMLDivElement | null>(null);
  const cueBodyRef = useRef<HTMLDivElement | null>(null);
  const cueRuleRef = useRef<HTMLDivElement | null>(null);
  const solsticeBadgeRef = useRef<HTMLDivElement | null>(null);

  const dedWrapRef = useRef<HTMLDivElement | null>(null);
  const dedNameRef = useRef<HTMLParagraphElement | null>(null);
  const dedRuleRef = useRef<HTMLDivElement | null>(null);
  const dedSubRef = useRef<HTMLParagraphElement | null>(null);
  const dedCloseRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    if (!isActive) return;

    const motionQuery =
      typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let prefersReducedMotion = Boolean(motionQuery?.matches);
    const onMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches;
    };
    motionQuery?.addEventListener?.('change', onMotionChange);

    let lastCueId = -1;
    let activeCfg: TypographyCueConfig | null = null;
    let mountedFrags: MountedFragment[] = [];
    let currentTransformBase = 'translate(0, 0)';
    let currentMobileMode = false;
    let raf = 0;

    const clearCueDom = () => {
      if (cueBodyRef.current) cueBodyRef.current.textContent = '';
      if (cueEyebrowRef.current) {
        cueEyebrowRef.current.textContent = '';
        cueEyebrowRef.current.style.display = 'none';
      }
      if (cueRuleRef.current) cueRuleRef.current.style.display = 'none';
      mountedFrags = [];
      activeCfg = null;
    };

    const mountCueDom = (cfg: TypographyCueConfig, snap: MemorialFrameSnapshot) => {
      const wrap = cueWrapRef.current;
      const body = cueBodyRef.current;
      const eyebrow = cueEyebrowRef.current;
      const rule = cueRuleRef.current;
      if (!wrap || !body) return;

      const w = stageRootRef.current?.clientWidth || window.innerWidth;
      const h = stageRootRef.current?.clientHeight || window.innerHeight;
      const isMobile = w < 768;
      currentMobileMode = isMobile;
      const aspect = Math.max(0.45, w / Math.max(1, h));

      const place = resolvePlacement(
        cfg,
        isMobile,
        snap.earthScreenX,
        snap.earthScreenY,
        snap.earthScreenRadiusFrac,
        aspect
      );
      currentTransformBase = place.transformBase;

      wrap.style.left = place.left ?? 'auto';
      wrap.style.right = place.right ?? 'auto';
      wrap.style.top = place.top ?? 'auto';
      wrap.style.bottom = place.bottom ?? 'auto';
      wrap.style.maxWidth = place.maxWidth;
      wrap.style.textAlign = place.textAlign;

      // Subtle eyebrow label strictly for astronomical editorial cues (Scene G)
      if (eyebrow) {
        const eb = isSouthernHemisphere ? cfg.eyebrowSouth : cfg.eyebrowNorth;
        if (eb) {
          eyebrow.textContent = eb;
          eyebrow.style.display = 'block';
          eyebrow.style.textAlign = place.textAlign;
        } else {
          eyebrow.textContent = '';
          eyebrow.style.display = 'none';
        }
      }

      if (rule) {
        if (cfg.showRule) {
          rule.style.display = 'block';
          rule.style.marginLeft = place.textAlign === 'center' ? 'auto' : place.textAlign === 'right' ? 'auto' : '0';
          rule.style.marginRight = place.textAlign === 'center' ? 'auto' : place.textAlign === 'left' ? 'auto' : '0';
          rule.style.transformOrigin =
            place.textAlign === 'center' ? 'center' : place.textAlign === 'right' ? 'right' : 'left';
        } else {
          rule.style.display = 'none';
        }
      }

      body.style.fontFamily = getCinemaFontFamily(cfg.fontRole);
      body.style.fontWeight = String(cfg.weight);
      body.style.fontStyle = cfg.italic ? 'italic' : 'normal';
      body.style.fontSize = isMobile ? cfg.sizeMobile : cfg.sizeDesktop;
      body.style.lineHeight = String(cfg.lineHeight);
      body.style.color = cfg.color;
      body.style.textShadow = '0 2px 24px rgba(0, 0, 0, 0.72)';

      // Build structured phrase fragments once per cue transition
      body.textContent = '';
      mountedFrags = [];

      for (let i = 0; i < cfg.fragments.length; i++) {
        const f = cfg.fragments[i];
        if (f.breakBefore) {
          body.appendChild(document.createElement('br'));
        } else if (i > 0) {
          body.appendChild(document.createTextNode(' '));
        }
        const rawText = isSouthernHemisphere && f.southernText ? f.southernText : f.text;
        const span = document.createElement('span');
        span.textContent = rawText.trim();
        span.style.display = 'inline-block';
        span.style.willChange = 'opacity, transform, filter';
        if (f.fontRole) span.style.fontFamily = getCinemaFontFamily(f.fontRole);
        if (f.weight) span.style.fontWeight = String(f.weight);
        if (f.italic !== undefined) span.style.fontStyle = f.italic ? 'italic' : 'normal';
        if (f.sizeScale) span.style.fontSize = `${f.sizeScale}em`;
        if (f.letterSpacing) span.style.letterSpacing = f.letterSpacing;
        if (f.color) span.style.color = f.color;
        if (f.uppercase) span.style.textTransform = 'uppercase';
        if (f.blockGapTopPx) span.style.marginTop = `${f.blockGapTopPx}px`;
        span.style.opacity = '0';
        body.appendChild(span);

        mountedFrags.push({
          el: span,
          delayFrac: f.delayFrac ?? 0,
          revealSec: f.revealSec ?? 0.9,
          lingerExitSec: f.lingerExitSec ?? 0,
          baseOpacityMult: f.opacityMult ?? 1,
        });
      }

      if (cueScrimRef.current) {
        cueScrimRef.current.style.display = cfg.backdrop === 'soft-scrim' ? 'block' : 'none';
      }

      activeCfg = cfg;
    };

    const update = () => {
      const snap = getSnapshot();
      const cueId = snap.activeCueId;

      if (cueId !== lastCueId) {
        lastCueId = cueId;
        if (cueId === 0 || !MEMORIAL_TYPOGRAPHY_CUES[cueId]) {
          clearCueDom();
          if (cueWrapRef.current) cueWrapRef.current.style.opacity = '0';
          if (cueScrimRef.current) cueScrimRef.current.style.opacity = '0';
        } else {
          mountCueDom(MEMORIAL_TYPOGRAPHY_CUES[cueId], snap);
        }
      }

      // Animate active cue container + individual phrase fragments
      if (activeCfg && cueWrapRef.current) {
        const cfg = activeCfg;
        const w = stageRootRef.current?.clientWidth || window.innerWidth;
        const isMobile = w < 768;
        if (isMobile !== currentMobileMode) {
          mountCueDom(cfg, snap);
        }

        const dur = Math.max(0.1, snap.activeCueDurationSec);
        const t = Math.max(0, Math.min(dur, snap.activeCueElapsedSec));
        const tNorm = t / dur;
        const fadeInEnd = Math.max(0.25, snap.activeCueFadeInSec);
        const exitStart = Math.max(fadeInEnd, dur - Math.max(0.3, snap.activeCueFadeOutSec));

        const enterU = easeOutCubic(t / fadeInEnd);
        const exitU = t > exitStart ? easeInQuad((t - exitStart) / Math.max(0.25, dur - exitStart)) : 0;

        // Container subtle motion (disabled when reduced motion or still-fade)
        let dy = 0;
        let scale = 1;
        let blur = 0;
        let tracking = cfg.letterSpacingEnd;

        if (!prefersReducedMotion) {
          const lsStart = parseEm(cfg.letterSpacingStart);
          const lsEnd = parseEm(cfg.letterSpacingEnd);
          const lsExit = parseEm(cfg.letterSpacingExit);

          if (exitU > 0) {
            const kTrack = lsEnd + (lsExit - lsEnd) * exitU;
            tracking = `${kTrack.toFixed(4)}em`;
            if (cfg.exitAnim === 'upward-drift') {
              dy = -cfg.movePx * 0.65 * exitU;
            }
            if (cfg.exitAnim === 'gradual-defocus' || cfg.exitAnim === 'tracking-expand') {
              blur = cfg.blurExitPx * exitU;
            }
          } else {
            const kTrack = lsStart + (lsEnd - lsStart) * enterU;
            tracking = `${kTrack.toFixed(4)}em`;
            if (cfg.entryAnim === 'upward-emerge' || cfg.entryAnim === 'warm-rise') {
              dy = cfg.movePx * (1 - enterU);
            } else if (cfg.entryAnim === 'blur-focus' || cfg.entryAnim === 'tracking-settle') {
              dy = cfg.movePx * 0.45 * (1 - enterU);
            }
            if (cfg.blurStartPx > 0) {
              blur = cfg.blurStartPx * (1 - enterU);
            }
            if (cfg.scaleStart !== cfg.scaleEnd) {
              scale = cfg.scaleStart + (cfg.scaleEnd - cfg.scaleStart) * enterU;
            }
          }
        }

        // Container visibility follows envelope
        const anyFragVisible = mountedFrags.length > 0;
        cueWrapRef.current.style.opacity = anyFragVisible ? '1' : '0';
        cueWrapRef.current.style.transform = `${currentTransformBase} translate3d(0, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        if (cueBodyRef.current) {
          cueBodyRef.current.style.letterSpacing = tracking;
          cueBodyRef.current.style.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : 'none';
        }

        // Soft background scrim feather strictly matching peak readability envelope
        if (cueScrimRef.current && cfg.backdrop === 'soft-scrim') {
          cueScrimRef.current.style.opacity = (snap.activeCueOpacity * 0.72).toFixed(4);
        }

        // Eyebrow fade (slightly leads the body phrase)
        if (cueEyebrowRef.current && cueEyebrowRef.current.style.display !== 'none') {
          const ebOp = Math.min(1, snap.activeCueOpacity * 1.05) * 0.78;
          cueEyebrowRef.current.style.opacity = ebOp.toFixed(4);
        }

        // Editorial hairline rule expands subtly from anchor edge
        if (cueRuleRef.current && cueRuleRef.current.style.display !== 'none') {
          const ruleIn = prefersReducedMotion ? enterU : easeOutCubic(Math.min(1, t / 1.1));
          const ruleOut = 1 - exitU;
          cueRuleRef.current.style.opacity = (ruleIn * ruleOut * 0.55).toFixed(4);
          cueRuleRef.current.style.transform = `scaleX(${(prefersReducedMotion ? 1 : ruleIn).toFixed(4)})`;
        }

        // Per-fragment phrase-stagger reveal & optional lingering exit
        for (let i = 0; i < mountedFrags.length; i++) {
          const f = mountedFrags[i];
          const fStartSec = f.delayFrac * dur;
          const fIn = smooth01((t - fStartSec) / Math.max(0.25, f.revealSec));

          // Fragments with lingerExitSec stay readable slightly after earlier phrases fade
          const maxLinger = Math.max(0, ...mountedFrags.map((mf) => mf.lingerExitSec));
          const fExitStart =
            f.lingerExitSec > 0
              ? Math.max(exitStart + f.lingerExitSec * 0.55, dur - 0.55)
              : Math.max(fStartSec + 0.4, exitStart - maxLinger * 0.45);
          const fExitEnd =
            f.lingerExitSec > 0 ? dur : Math.max(fExitStart + 0.25, dur - maxLinger * 0.55);

          const fOut = t > fExitStart ? 1 - smooth01((t - fExitStart) / Math.max(0.2, fExitEnd - fExitStart)) : 1;
          const fragAlpha = fIn * fOut * cfg.maxOpacity * f.baseOpacityMult;

          f.el.style.opacity = fragAlpha.toFixed(4);
          if (!prefersReducedMotion && cfg.movePx > 0) {
            const fDy = (1 - fIn) * (cfg.entryAnim === 'phrase-stagger' ? 7 : 4);
            f.el.style.transform = `translate3d(0, ${fDy.toFixed(2)}px, 0)`;
          } else {
            f.el.style.transform = 'none';
          }
          void tNorm;
        }
      }

      // Scene 7 top astronomical solstice indicator
      if (solsticeBadgeRef.current) {
        solsticeBadgeRef.current.style.opacity = (snap.solsticeBadgeOpacity * 0.85).toFixed(4);
      }

      // Scene 12 — Monumental three-part dedication to Apshan Thapa Magar
      if (
        dedWrapRef.current &&
        dedNameRef.current &&
        dedRuleRef.current &&
        dedSubRef.current &&
        dedCloseRef.current
      ) {
        const dOp = Math.max(
          snap.dedicationNameOpacity,
          snap.dedicationSubOpacity,
          snap.dedicationCloseOpacity
        );
        dedWrapRef.current.style.opacity = dOp > 0.002 ? '1' : '0';

        const dElapsed = snap.dedicationElapsedSec;
        const dDur = Math.max(0.1, snap.dedicationDurationSec);
        const settleU = easeOutCubic(Math.min(1, dElapsed / 2.8));
        const dedStyle = MEMORIAL_DEDICATION_STYLE;

        const nameScale = prefersReducedMotion ? 1 : 0.978 + 0.022 * settleU;
        const trStart = parseEm(dedStyle.nameTrackingStart);
        const trEnd = parseEm(dedStyle.nameTrackingEnd);
        const nameTrack = prefersReducedMotion ? trEnd : trStart + (trEnd - trStart) * settleU;

        dedNameRef.current.style.opacity = snap.dedicationNameOpacity.toFixed(4);
        dedNameRef.current.style.letterSpacing = `${nameTrack.toFixed(4)}em`;
        dedNameRef.current.style.transform = `scale(${nameScale.toFixed(4)})`;

        const ruleIn = easeOutCubic(Math.min(1, Math.max(0, (dElapsed - 1.0) / 1.2)));
        const ruleOut = dElapsed > dDur - 1.3 ? 1 - smooth01((dElapsed - (dDur - 1.3)) / 1.0) : 1;
        dedRuleRef.current.style.opacity = (ruleIn * ruleOut * 0.5).toFixed(4);
        dedRuleRef.current.style.transform = `scaleX(${(prefersReducedMotion ? 1 : ruleIn).toFixed(4)})`;

        const subDy = prefersReducedMotion ? 0 : (1 - easeOutCubic(Math.min(1, Math.max(0, (dElapsed - 1.5) / 1.1)))) * 6;
        dedSubRef.current.style.opacity = snap.dedicationSubOpacity.toFixed(4);
        dedSubRef.current.style.transform = `translate3d(0, ${subDy.toFixed(2)}px, 0)`;

        const closeDy = prefersReducedMotion ? 0 : (1 - easeOutCubic(Math.min(1, Math.max(0, (dElapsed - 3.3) / 1.1)))) * 7;
        dedCloseRef.current.style.opacity = snap.dedicationCloseOpacity.toFixed(4);
        dedCloseRef.current.style.transform = `translate3d(0, ${closeDy.toFixed(2)}px, 0)`;
      }

      raf = requestAnimationFrame(update);
    };

    raf = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(raf);
      motionQuery?.removeEventListener?.('change', onMotionChange);
    };
  }, [isActive, getSnapshot, isSouthernHemisphere]);

  if (!isActive) return null;

  const dedStyle = MEMORIAL_DEDICATION_STYLE;

  return (
    <div ref={stageRootRef} className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {/* Subtle lower-edge vignette purely for readable light text over bright starfields or clouds */}
      <div
        ref={cueScrimRef}
        aria-hidden="true"
        style={{ opacity: 0, display: 'none' }}
        className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#020408]/68 via-[#020408]/20 to-transparent"
      />

      {/* Restrained Scene 7 astronomical context readout */}
      <div
        ref={solsticeBadgeRef}
        style={{ opacity: 0 }}
        className="absolute top-5 inset-x-0 px-6 text-center text-[10px] font-mono-tabular tracking-[0.18em] uppercase text-amber-200/80"
      >
        {isSouthernHemisphere
          ? 'December Solstice · 23.44° Axial Tilt · Southern Summer Solstice'
          : 'December Solstice · 23.44° Axial Tilt · Northern Longest Night'}
      </div>

      {/* Dynamic Scene-Aware Narration Container */}
      <div
        ref={cueWrapRef}
        aria-live="polite"
        style={{ opacity: 0 }}
        className="absolute z-10"
      >
        <div
          ref={cueEyebrowRef}
          style={{ display: 'none', opacity: 0, fontFamily: getCinemaFontFamily('mono') }}
          className="mb-2 text-[9.5px] sm:text-[10px] tracking-[0.18em] uppercase text-amber-200/75"
        />
        <div
          ref={cueRuleRef}
          aria-hidden="true"
          style={{ display: 'none', opacity: 0, width: '48px', height: '1px' }}
          className="mb-3 bg-gradient-to-r from-amber-200/65 to-amber-100/15"
        />
        <div ref={cueBodyRef} />
      </div>

      {/* Scene 12 — Monumental Three-Part Dedication to Apshan Thapa Magar */}
      <div
        ref={dedWrapRef}
        style={{ opacity: 0, bottom: '12%' }}
        className="absolute inset-x-0 px-6 text-center flex flex-col items-center"
      >
        <p
          ref={dedNameRef}
          style={{
            opacity: 0,
            fontFamily: getCinemaFontFamily(dedStyle.nameFontRole),
            fontSize: 'clamp(19px, 3vw, 34px)',
            color: dedStyle.nameColor,
            textShadow: '0 2px 26px rgba(0,0,0,0.75)',
          }}
          className="font-normal uppercase leading-tight"
        >
          {MEMORIAL_DEDICATION.name}
        </p>

        <div
          ref={dedRuleRef}
          aria-hidden="true"
          style={{ opacity: 0, width: '68px', height: '1px' }}
          className="my-3.5 bg-gradient-to-r from-transparent via-amber-200/60 to-transparent"
        />

        <p
          ref={dedSubRef}
          style={{
            opacity: 0,
            fontFamily: getCinemaFontFamily(dedStyle.subFontRole),
            fontSize: 'clamp(14.5px, 1.55vw, 19px)',
            color: dedStyle.subColor,
            textShadow: '0 2px 18px rgba(0,0,0,0.72)',
          }}
          className="italic font-light tracking-[0.03em] leading-relaxed"
        >
          {MEMORIAL_DEDICATION.rememberedLine}
        </p>

        <p
          ref={dedCloseRef}
          style={{
            opacity: 0,
            fontFamily: getCinemaFontFamily(dedStyle.closeFontRole),
            fontSize: 'clamp(16px, 1.8vw, 22px)',
            color: dedStyle.closeColor,
            textShadow: '0 2px 20px rgba(0,0,0,0.72)',
          }}
          className="mt-2.5 font-normal tracking-[0.08em]"
        >
          {MEMORIAL_DEDICATION.closingLine}
        </p>
      </div>

      {/* Unobtrusive bottom-right controls */}
      <div className="pointer-events-auto absolute bottom-4 right-4 z-20 flex items-center gap-1.5">
        {soundEnabled && (
          <div className="hidden sm:flex items-center gap-2 h-7 px-2.5 rounded-md bg-[#060a11]/75 border border-slate-700/55">
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={soundVolume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              aria-label="Ambient sound volume"
              className="obs-slider w-16"
            />
          </div>
        )}

        <button
          type="button"
          onClick={onToggleSound}
          title={soundEnabled ? 'Mute ambient sound' : 'Enable ambient sound'}
          aria-label={soundEnabled ? 'Mute ambient sound' : 'Enable ambient sound'}
          aria-pressed={soundEnabled}
          className={`h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
            soundEnabled
              ? 'bg-[#0b1322]/85 border-amber-300/45 text-amber-200'
              : 'bg-[#060a11]/75 border-slate-700/55 text-slate-300 hover:border-slate-400/70 hover:text-white'
          }`}
        >
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onToggleParticles}
          title={particlesEnabled ? 'Disable deep-space particles' : 'Enable deep-space particles'}
          aria-label={
            particlesEnabled ? 'Disable deep-space particles' : 'Enable deep-space particles'
          }
          aria-pressed={particlesEnabled}
          className={`h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
            particlesEnabled
              ? 'bg-[#0b1322]/85 border-sky-400/45 text-sky-200'
              : 'bg-[#060a11]/75 border-slate-700/55 text-slate-300 hover:border-slate-400/70 hover:text-white'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onSkip}
          className="h-7 px-3 rounded-md bg-[#060a11]/75 border border-slate-700/55 hover:border-slate-400/70 hover:text-white text-slate-300 text-[10.5px] font-medium tracking-wide cursor-pointer transition-colors"
        >
          Skip
        </button>
      </div>
    </div>
  );
}
