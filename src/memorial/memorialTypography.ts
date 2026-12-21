import type { MemorialStage } from './memorialTypes';

export type CinemaFontRole = 'serif' | 'sans' | 'display' | 'mono';

export type CinemaEntryAnim =
  | 'upward-emerge'
  | 'blur-focus'
  | 'phrase-stagger'
  | 'slow-appear'
  | 'scale-settle'
  | 'tracking-settle'
  | 'still-fade'
  | 'warm-rise';

export type CinemaExitAnim =
  | 'gentle-fade'
  | 'slow-dissolve'
  | 'upward-drift'
  | 'gradual-defocus'
  | 'tracking-expand';

export type CinemaAnchor =
  | 'auto-opposite-mid'
  | 'auto-opposite-lower'
  | 'left-mid'
  | 'left-upper'
  | 'left-lower'
  | 'right-mid'
  | 'right-upper'
  | 'right-lower'
  | 'upper-center'
  | 'lower-center'
  | 'center-vast';

export interface TypographyFragment {
  /** Exact verbatim text matching MEMORIAL_NARRATION_CUES */
  text: string;
  /** Optional Southern Hemisphere astronomical variant (Quote 7) */
  southernText?: string;
  /** Optional deliberate line break before this fragment */
  breakBefore?: boolean;
  /** Start delay offset relative to cue duration (0..0.55) */
  delayFrac?: number;
  /** Override for how long this fragment takes to fade in (sec) */
  revealSec?: number;
  /** Extra hold at exit so a key phrase lingers softly */
  lingerExitSec?: number;
  /** Selective typographic emphasis */
  fontRole?: CinemaFontRole;
  weight?: 300 | 400 | 500 | 600;
  italic?: boolean;
  sizeScale?: number;
  letterSpacing?: string;
  color?: string;
  uppercase?: boolean;
  opacityMult?: number;
  blockGapTopPx?: number;
}

export interface TypographyCueConfig {
  id: number;
  scene: MemorialStage;
  fontRole: CinemaFontRole;
  weight: 300 | 400 | 500 | 600;
  italic?: boolean;
  sizeDesktop: string;
  sizeMobile: string;
  maxWidthDesktop: string;
  maxWidthMobile: string;
  lineHeight: number;
  letterSpacingStart: string;
  letterSpacingEnd: string;
  letterSpacingExit: string;
  alignDesktop: 'left' | 'right' | 'center';
  alignMobile: 'left' | 'right' | 'center';
  anchorDesktop: CinemaAnchor;
  anchorMobile: CinemaAnchor;
  color: string;
  entryAnim: CinemaEntryAnim;
  exitAnim: CinemaExitAnim;
  movePx: number;
  blurStartPx: number;
  blurExitPx: number;
  scaleStart: number;
  scaleEnd: number;
  maxOpacity: number;
  backdrop: 'none' | 'soft-scrim';
  /** Restrained astronomical context eyebrow (Scene 7 Solstice editorial framing) */
  eyebrowNorth?: string;
  eyebrowSouth?: string;
  /** Subtle decorative hairline rule for monumental treatments */
  showRule?: boolean;
  fragments: readonly TypographyFragment[];
}

export interface DedicationTypographyConfig {
  nameFontRole: CinemaFontRole;
  subFontRole: CinemaFontRole;
  closeFontRole: CinemaFontRole;
  nameSizeDesktop: string;
  nameSizeMobile: string;
  subSizeDesktop: string;
  subSizeMobile: string;
  closeSizeDesktop: string;
  closeSizeMobile: string;
  nameTrackingStart: string;
  nameTrackingEnd: string;
  nameColor: string;
  subColor: string;
  closeColor: string;
}

/**
 * Gallery-grade motion typography specification for the 10 curated memorial quotes.
 * Each quote owns its chapter with distinct font pairing, placement opposite Earth's
 * live silhouette, unhurried reveal timing, and delicate optical exit.
 */
export const MEMORIAL_TYPOGRAPHY_CUES: Record<number, TypographyCueConfig> = {
  // ── 1 · SCENE 1 — OUR HOME ──────────────────────────────────────────────
  1: {
    id: 1,
    scene: 'scene-1-home',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(24px, 3.1vw, 36px)',
    sizeMobile: 'clamp(19px, 5vw, 24px)',
    maxWidthDesktop: '19ch',
    maxWidthMobile: '20ch',
    lineHeight: 1.24,
    letterSpacingStart: '0.06em',
    letterSpacingEnd: '0.015em',
    letterSpacingExit: '0.03em',
    alignDesktop: 'left',
    alignMobile: 'left',
    anchorDesktop: 'left-mid',
    anchorMobile: 'left-lower',
    color: '#f4efe6',
    entryAnim: 'upward-emerge',
    exitAnim: 'slow-dissolve',
    movePx: 14,
    blurStartPx: 0.8,
    blurExitPx: 0.5,
    scaleStart: 0.992,
    scaleEnd: 1.0,
    maxOpacity: 0.96,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Every life we love', revealSec: 0.82 },
      {
        text: 'lives here.',
        breakBefore: true,
        delayFrac: 0.16,
        revealSec: 0.78,
        italic: true,
        weight: 400,
        color: '#f8f3ea',
      },
    ],
  },

  // ── 2 · SCENE 2 — BEGINNING OF DEPARTURE ────────────────────────────────
  2: {
    id: 2,
    scene: 'scene-2-journey',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(19px, 2.05vw, 26px)',
    sizeMobile: 'clamp(16.5px, 4.3vw, 20px)',
    maxWidthDesktop: '21ch',
    maxWidthMobile: '21ch',
    lineHeight: 1.42,
    letterSpacingStart: '0.028em',
    letterSpacingEnd: '0.012em',
    letterSpacingExit: '0.02em',
    alignDesktop: 'right',
    alignMobile: 'left',
    anchorDesktop: 'right-lower',
    anchorMobile: 'left-lower',
    color: '#e9e8e3',
    entryAnim: 'blur-focus',
    exitAnim: 'gradual-defocus',
    movePx: 8,
    blurStartPx: 3.4,
    blurExitPx: 2.2,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.93,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Small moments', revealSec: 0.76, italic: true, weight: 400 },
      {
        text: 'matter most as memories.',
        breakBefore: true,
        delayFrac: 0.2,
        revealSec: 0.84,
      },
    ],
  },

  // ── 3 · SCENE 3 — GROWING DISTANCE ──────────────────────────────────────
  3: {
    id: 3,
    scene: 'scene-3-distance',
    fontRole: 'sans',
    weight: 300,
    sizeDesktop: 'clamp(17px, 1.85vw, 22px)',
    sizeMobile: 'clamp(15px, 3.9vw, 18px)',
    maxWidthDesktop: '24ch',
    maxWidthMobile: '22ch',
    lineHeight: 1.44,
    letterSpacingStart: '0.03em',
    letterSpacingEnd: '0.015em',
    letterSpacingExit: '0.025em',
    alignDesktop: 'left',
    alignMobile: 'left',
    anchorDesktop: 'left-upper',
    anchorMobile: 'left-lower',
    color: '#d4dae4',
    entryAnim: 'phrase-stagger',
    exitAnim: 'slow-dissolve',
    movePx: 10,
    blurStartPx: 1.2,
    blurExitPx: 0.6,
    scaleStart: 0.99,
    scaleEnd: 1.0,
    maxOpacity: 0.96,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Someone leaves,', revealSec: 0.75, opacityMult: 0.86 },
      {
        text: 'and nothing',
        breakBefore: true,
        delayFrac: 0.14,
        revealSec: 0.7,
        opacityMult: 0.84,
      },
      {
        text: 'stays the same.',
        breakBefore: true,
        delayFrac: 0.26,
        revealSec: 0.92,
        lingerExitSec: 0.45,
        fontRole: 'serif',
        italic: true,
        weight: 500,
        sizeScale: 1.38,
        letterSpacing: '0.03em',
        color: '#f5efe4',
        blockGapTopPx: 4,
      },
    ],
  },

  // ── 4 · SCENE 4 — PALE BLUE DOT CENTERPIECE ─────────────────────────────
  4: {
    id: 4,
    scene: 'scene-4-distant-point',
    fontRole: 'serif',
    weight: 400,
    sizeDesktop: 'clamp(26px, 3.8vw, 44px)',
    sizeMobile: 'clamp(21px, 5.8vw, 27px)',
    maxWidthDesktop: '16ch',
    maxWidthMobile: '16ch',
    lineHeight: 1.2,
    letterSpacingStart: '0.1em',
    letterSpacingEnd: '0.045em',
    letterSpacingExit: '0.11em',
    alignDesktop: 'right',
    alignMobile: 'center',
    anchorDesktop: 'auto-opposite-mid',
    anchorMobile: 'lower-center',
    color: '#f5f2eb',
    entryAnim: 'tracking-settle',
    exitAnim: 'tracking-expand',
    movePx: 0,
    blurStartPx: 1.4,
    blurExitPx: 1.6,
    scaleStart: 0.985,
    scaleEnd: 1.0,
    maxOpacity: 0.97,
    backdrop: 'none',
    fragments: [
      { text: 'So small a world;', revealSec: 0.95 },
      {
        text: 'so vast an absence.',
        breakBefore: true,
        delayFrac: 0.24,
        revealSec: 1.05,
        italic: true,
        weight: 400,
        color: '#f8f0df',
      },
    ],
  },

  // ── 5 · SCENE 5 — VASTNESS (AFTER 4.0s PURE SILENCE) ────────────────────
  5: {
    id: 5,
    scene: 'scene-5-vastness',
    fontRole: 'sans',
    weight: 300,
    sizeDesktop: 'clamp(15px, 1.5vw, 19px)',
    sizeMobile: 'clamp(14px, 3.6vw, 16px)',
    maxWidthDesktop: '23ch',
    maxWidthMobile: '22ch',
    lineHeight: 1.62,
    letterSpacingStart: '0.042em',
    letterSpacingEnd: '0.042em',
    letterSpacingExit: '0.042em',
    alignDesktop: 'left',
    alignMobile: 'center',
    anchorDesktop: 'left-mid',
    anchorMobile: 'center-vast',
    color: '#cfd5df',
    entryAnim: 'still-fade',
    exitAnim: 'gentle-fade',
    movePx: 0,
    blurStartPx: 0,
    blurExitPx: 0,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.87,
    backdrop: 'none',
    fragments: [
      { text: 'Time passes,', revealSec: 0.92 },
      {
        text: 'yet the lives we touch stay.',
        breakBefore: true,
        delayFrac: 0.18,
        revealSec: 0.96,
      },
    ],
  },

  // ── 6 · SCENE 6 — RETURN OF OUR LITTLE WORLD ────────────────────────────
  6: {
    id: 6,
    scene: 'scene-6-return-dot',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(21px, 2.35vw, 29px)',
    sizeMobile: 'clamp(17.5px, 4.5vw, 21px)',
    maxWidthDesktop: '23ch',
    maxWidthMobile: '22ch',
    lineHeight: 1.38,
    letterSpacingStart: '0.04em',
    letterSpacingEnd: '0.018em',
    letterSpacingExit: '0.025em',
    alignDesktop: 'left',
    alignMobile: 'left',
    anchorDesktop: 'auto-opposite-lower',
    anchorMobile: 'left-lower',
    color: '#f5ebd8',
    entryAnim: 'warm-rise',
    exitAnim: 'upward-drift',
    movePx: 14,
    blurStartPx: 1.2,
    blurExitPx: 0.6,
    scaleStart: 0.975,
    scaleEnd: 1.0,
    maxOpacity: 0.94,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Still, in all this vastness,', revealSec: 0.82 },
      {
        text: 'Earth turns on.',
        breakBefore: true,
        delayFrac: 0.2,
        revealSec: 0.86,
        italic: true,
        color: '#f9e8c8',
      },
    ],
  },

  // ── 7 · SCENE 7 — SOLSTICE EDITORIAL CENTERPIECE ────────────────────────
  7: {
    id: 7,
    scene: 'scene-7-solstice',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(17px, 1.85vw, 22px)',
    sizeMobile: 'clamp(15px, 3.9vw, 18px)',
    maxWidthDesktop: '24ch',
    maxWidthMobile: '23ch',
    lineHeight: 1.44,
    letterSpacingStart: '0.03em',
    letterSpacingEnd: '0.018em',
    letterSpacingExit: '0.028em',
    alignDesktop: 'left',
    alignMobile: 'left',
    anchorDesktop: 'left-lower',
    anchorMobile: 'left-lower',
    color: '#e8e2d8',
    entryAnim: 'scale-settle',
    exitAnim: 'slow-dissolve',
    movePx: 8,
    blurStartPx: 0.8,
    blurExitPx: 0.6,
    scaleStart: 0.975,
    scaleEnd: 1.0,
    maxOpacity: 0.97,
    backdrop: 'soft-scrim',
    eyebrowNorth: 'NORTHERN HEMISPHERE · 23.44° OBLIQUITY',
    eyebrowSouth: 'SOUTHERN HEMISPHERE · 23.44° OBLIQUITY',
    showRule: true,
    fragments: [
      {
        text: 'The Winter Solstice.',
        southernText: 'The Summer Solstice.',
        fontRole: 'display',
        weight: 400,
        sizeScale: 1.48,
        letterSpacing: '0.13em',
        color: '#f6dfb0',
        revealSec: 0.92,
        uppercase: true,
      },
      {
        text: 'Slowly, daylight returns.',
        southernText: 'Slowly, long light turns.',
        breakBefore: true,
        delayFrac: 0.22,
        revealSec: 0.92,
        fontRole: 'serif',
        italic: true,
        sizeScale: 1.15,
        color: '#f5efe2',
        blockGapTopPx: 8,
      },
    ],
  },

  // ── 8 · SCENE 8 — RETURN OF LIGHT ───────────────────────────────────────
  8: {
    id: 8,
    scene: 'scene-8-light',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(20px, 2.2vw, 27px)',
    sizeMobile: 'clamp(17px, 4.4vw, 20.5px)',
    maxWidthDesktop: '22ch',
    maxWidthMobile: '21ch',
    lineHeight: 1.42,
    letterSpacingStart: '0.032em',
    letterSpacingEnd: '0.016em',
    letterSpacingExit: '0.024em',
    alignDesktop: 'right',
    alignMobile: 'center',
    anchorDesktop: 'right-lower',
    anchorMobile: 'lower-center',
    color: '#e8e6e0',
    entryAnim: 'still-fade',
    exitAnim: 'gradual-defocus',
    movePx: 0,
    blurStartPx: 0.8,
    blurExitPx: 1.5,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.91,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Light returns,', revealSec: 0.78, color: '#f6ead4' },
      {
        text: 'yet some absences remain.',
        breakBefore: true,
        delayFrac: 0.2,
        revealSec: 0.85,
        italic: true,
        color: '#dde2ea',
      },
    ],
  },

  // ── 9 · SCENE 10 — REFLECTION (AFTER 2.2s ORBITAL ARRIVAL BREATH) ───────
  9: {
    id: 9,
    scene: 'scene-10-reflection',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(21px, 2.4vw, 29px)',
    sizeMobile: 'clamp(17.5px, 4.5vw, 21.5px)',
    maxWidthDesktop: '23ch',
    maxWidthMobile: '22ch',
    lineHeight: 1.38,
    letterSpacingStart: '0.036em',
    letterSpacingEnd: '0.014em',
    letterSpacingExit: '0.024em',
    alignDesktop: 'left',
    alignMobile: 'left',
    anchorDesktop: 'auto-opposite-mid',
    anchorMobile: 'left-lower',
    color: '#f2efe9',
    entryAnim: 'warm-rise',
    exitAnim: 'upward-drift',
    movePx: 12,
    blurStartPx: 0.7,
    blurExitPx: 0.7,
    scaleStart: 0.988,
    scaleEnd: 1.0,
    maxOpacity: 0.95,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Brief as we are,', revealSec: 0.78 },
      {
        text: 'memories keep us close.',
        breakBefore: true,
        delayFrac: 0.18,
        revealSec: 0.86,
        italic: true,
        color: '#f7ebd5',
      },
    ],
  },

  // ── 10 · SCENE 11 — THE HOPE OF MEETING AGAIN ───────────────────────────
  10: {
    id: 10,
    scene: 'scene-11-hope',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(25px, 3.25vw, 39px)',
    sizeMobile: 'clamp(20px, 5.2vw, 24px)',
    maxWidthDesktop: '22ch',
    maxWidthMobile: '21ch',
    lineHeight: 1.32,
    letterSpacingStart: '0.055em',
    letterSpacingEnd: '0.022em',
    letterSpacingExit: '0.04em',
    alignDesktop: 'center',
    alignMobile: 'center',
    anchorDesktop: 'lower-center',
    anchorMobile: 'lower-center',
    color: '#f6f2ea',
    entryAnim: 'slow-appear',
    exitAnim: 'slow-dissolve',
    movePx: 6,
    blurStartPx: 1.2,
    blurExitPx: 1.2,
    scaleStart: 0.988,
    scaleEnd: 1.0,
    maxOpacity: 0.97,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Still, I hope', revealSec: 0.88, italic: true, color: '#f8eedc' },
      {
        text: 'our paths meet again.',
        breakBefore: true,
        delayFrac: 0.22,
        revealSec: 0.96,
        weight: 400,
        color: '#fcf8ef',
      },
    ],
  },
};

export const MEMORIAL_DEDICATION_STYLE: DedicationTypographyConfig = {
  nameFontRole: 'display',
  subFontRole: 'serif',
  closeFontRole: 'serif',
  nameSizeDesktop: 'clamp(22px, 3vw, 34px)',
  nameSizeMobile: 'clamp(17.5px, 5vw, 22px)',
  subSizeDesktop: 'clamp(15px, 1.55vw, 19px)',
  subSizeMobile: 'clamp(13.5px, 3.6vw, 15.5px)',
  closeSizeDesktop: 'clamp(16px, 1.75vw, 21px)',
  closeSizeMobile: 'clamp(14.5px, 3.9vw, 17px)',
  nameTrackingStart: '0.34em',
  nameTrackingEnd: '0.24em',
  nameColor: '#f8f4ec',
  subColor: '#d5dae3',
  closeColor: '#f3e7cf',
};

export function getCinemaFontFamily(role: CinemaFontRole): string {
  switch (role) {
    case 'serif':
      return 'var(--font-cinema-serif)';
    case 'display':
      return 'var(--font-cinema-display)';
    case 'mono':
      return 'var(--font-mono)';
    case 'sans':
    default:
      return 'var(--font-body)';
  }
}
