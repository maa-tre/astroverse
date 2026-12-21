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
  /** Exact verbatim text (preserved untouched) */
  text: string;
  /** Optional Southern Hemisphere astronomical variant (cues 11–13) */
  southernText?: string;
  /** Optional deliberate line break before this fragment */
  breakBefore?: boolean;
  /** Start delay offset relative to cue duration (0..0.55) */
  delayFrac?: number;
  /** Optional override for how long this fragment takes to fade in (sec) */
  revealSec?: number;
  /** Extra hold multiplier at exit: negative starts exit later so phrase lingers softly! */
  lingerExitSec?: number;
  /** Selective typographic emphasis (never bolds the entire sentence) */
  fontRole?: CinemaFontRole;
  weight?: 300 | 400 | 500 | 600;
  italic?: boolean;
  sizeScale?: number;
  letterSpacing?: string;
  color?: string;
  uppercase?: boolean;
  opacityMult?: number;
  /** Display as its own editorial block with small spacing gap */
  blockGapTopPx?: number;
  /** Small eyebrow label shown above this cue (non-narration astronomical context) */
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
  /** Restrained astronomical context eyebrow (used strictly for Scene G editorial framing) */
  eyebrowNorth?: string;
  eyebrowSouth?: string;
  /** Optional subtle decorative hairline rule for monumental treatments */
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
 * Art-directed typography specification for all 23 shortened narration cues (Scenes 1–11).
 * Every approved shortened sentence is preserved verbatim in exact order — broken into
 * intentional phrases with bespoke hierarchy, negative-space placement, pacing,
 * entry/exit choreography, and subtle optical polish.
 */
export const MEMORIAL_TYPOGRAPHY_CUES: Record<number, TypographyCueConfig> = {
  // ── SCENE A — OUR HOME ──────────────────────────────────────────────────
  1: {
    id: 1,
    scene: 'scene-1-home',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(23px, 3vw, 35px)',
    sizeMobile: 'clamp(19px, 5vw, 23px)',
    maxWidthDesktop: '19ch',
    maxWidthMobile: '21ch',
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
      { text: 'Our lives, our memories,', revealSec: 0.78 },
      {
        text: 'live here.',
        breakBefore: true,
        delayFrac: 0.16,
        revealSec: 0.75,
        italic: true,
        weight: 400,
        color: '#f8f3ea',
      },
    ],
  },

  // ── SCENE B — THE BEGINNING OF DEPARTURE ────────────────────────────────
  2: {
    id: 2,
    scene: 'scene-2-journey',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(18px, 1.95vw, 24px)',
    sizeMobile: 'clamp(16px, 4.2vw, 19px)',
    maxWidthDesktop: '23ch',
    maxWidthMobile: '22ch',
    lineHeight: 1.44,
    letterSpacingStart: '0.025em',
    letterSpacingEnd: '0.01em',
    letterSpacingExit: '0.018em',
    alignDesktop: 'right',
    alignMobile: 'left',
    anchorDesktop: 'right-lower',
    anchorMobile: 'left-lower',
    color: '#e9e8e3',
    entryAnim: 'blur-focus',
    exitAnim: 'gradual-defocus',
    movePx: 8,
    blurStartPx: 3.8,
    blurExitPx: 2.6,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.92,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Small moments', revealSec: 0.7, italic: true, weight: 400 },
      { text: 'matter most', delayFrac: 0.1, revealSec: 0.7 },
      { text: 'once they are memories.', breakBefore: true, delayFrac: 0.24, revealSec: 0.78 },
    ],
  },

  // ── SCENE C — THE GROWING DISTANCE ──────────────────────────────────────
  3: {
    id: 3,
    scene: 'scene-3-distance',
    fontRole: 'sans',
    weight: 300,
    sizeDesktop: 'clamp(16px, 1.75vw, 21px)',
    sizeMobile: 'clamp(14.5px, 3.8vw, 17px)',
    maxWidthDesktop: '24ch',
    maxWidthMobile: '23ch',
    lineHeight: 1.46,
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
      {
        text: 'Someone leaves,',
        revealSec: 0.65,
        opacityMult: 0.86,
      },
      {
        text: 'and nothing',
        breakBefore: true,
        delayFrac: 0.14,
        revealSec: 0.6,
        opacityMult: 0.82,
      },
      {
        text: 'stays the same.',
        breakBefore: true,
        delayFrac: 0.24,
        revealSec: 0.8,
        lingerExitSec: 0.4,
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

  4: {
    id: 4,
    scene: 'scene-3-distance',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(19px, 2.1vw, 26px)',
    sizeMobile: 'clamp(16px, 4.2vw, 19px)',
    maxWidthDesktop: '22ch',
    maxWidthMobile: '22ch',
    lineHeight: 1.4,
    letterSpacingStart: '0.028em',
    letterSpacingEnd: '0.012em',
    letterSpacingExit: '0.02em',
    alignDesktop: 'right',
    alignMobile: 'right',
    anchorDesktop: 'right-mid',
    anchorMobile: 'right-lower',
    color: '#e3e7ee',
    entryAnim: 'upward-emerge',
    exitAnim: 'upward-drift',
    movePx: 11,
    blurStartPx: 1.0,
    blurExitPx: 1.4,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.91,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Seasons turn,', revealSec: 0.6 },
      {
        text: 'yet something is missing.',
        breakBefore: true,
        delayFrac: 0.18,
        revealSec: 0.72,
        italic: true,
        color: '#f2ece1',
        blockGapTopPx: 2,
      },
    ],
  },

  // ── SCENE D — EARTH BECOMES A DISTANT POINT ─────────────────────────────
  5: {
    id: 5,
    scene: 'scene-4-distant-point',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(18px, 1.9vw, 24px)',
    sizeMobile: 'clamp(15.5px, 4vw, 18.5px)',
    maxWidthDesktop: '24ch',
    maxWidthMobile: '23ch',
    lineHeight: 1.48,
    letterSpacingStart: '0.02em',
    letterSpacingEnd: '0.01em',
    letterSpacingExit: '0.02em',
    alignDesktop: 'left',
    alignMobile: 'left',
    anchorDesktop: 'left-lower',
    anchorMobile: 'left-lower',
    color: '#e6e8ec',
    entryAnim: 'blur-focus',
    exitAnim: 'gradual-defocus',
    movePx: 6,
    blurStartPx: 3.0,
    blurExitPx: 2.2,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.9,
    backdrop: 'none',
    fragments: [
      { text: 'So little time,', revealSec: 0.65 },
      {
        text: 'yet people become our world.',
        breakBefore: true,
        delayFrac: 0.2,
        revealSec: 0.78,
        italic: true,
        color: '#f4eee4',
      },
    ],
  },

  // Iconic centerpiece moment beside the Pale Blue Dot
  6: {
    id: 6,
    scene: 'scene-4-distant-point',
    fontRole: 'serif',
    weight: 400,
    sizeDesktop: 'clamp(28px, 4.1vw, 48px)',
    sizeMobile: 'clamp(22px, 6.2vw, 28px)',
    maxWidthDesktop: '14ch',
    maxWidthMobile: '15ch',
    lineHeight: 1.18,
    letterSpacingStart: '0.11em',
    letterSpacingEnd: '0.055em',
    letterSpacingExit: '0.12em',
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
      { text: 'Absence', revealSec: 0.82 },
      {
        text: 'never feels small.',
        breakBefore: true,
        delayFrac: 0.2,
        revealSec: 0.88,
        italic: true,
        weight: 400,
        color: '#f8f0df',
      },
    ],
  },

  // ── SCENE E — INTO THE VASTNESS (INTENTIONAL STILLNESS) ─────────────────
  7: {
    id: 7,
    scene: 'scene-5-vastness',
    fontRole: 'sans',
    weight: 300,
    sizeDesktop: 'clamp(14px, 1.35vw, 17px)',
    sizeMobile: 'clamp(13px, 3.4vw, 15px)',
    maxWidthDesktop: '22ch',
    maxWidthMobile: '21ch',
    lineHeight: 1.66,
    letterSpacingStart: '0.045em',
    letterSpacingEnd: '0.045em',
    letterSpacingExit: '0.045em',
    alignDesktop: 'left',
    alignMobile: 'center',
    anchorDesktop: 'left-mid',
    anchorMobile: 'center-vast',
    color: '#c9d0da',
    entryAnim: 'still-fade',
    exitAnim: 'gentle-fade',
    movePx: 0,
    blurStartPx: 0,
    blurExitPx: 0,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.84,
    backdrop: 'none',
    fragments: [
      { text: 'We cannot hold time,', revealSec: 0.88 },
      { text: 'nor bring it back.', breakBefore: true, delayFrac: 0.18, revealSec: 0.85 },
    ],
  },

  8: {
    id: 8,
    scene: 'scene-5-vastness',
    fontRole: 'serif',
    weight: 300,
    italic: true,
    sizeDesktop: 'clamp(17px, 1.85vw, 22px)',
    sizeMobile: 'clamp(15.5px, 4vw, 18.5px)',
    maxWidthDesktop: '22ch',
    maxWidthMobile: '21ch',
    lineHeight: 1.46,
    letterSpacingStart: '0.025em',
    letterSpacingEnd: '0.018em',
    letterSpacingExit: '0.028em',
    alignDesktop: 'right',
    alignMobile: 'center',
    anchorDesktop: 'right-lower',
    anchorMobile: 'lower-center',
    color: '#dee2e8',
    entryAnim: 'still-fade',
    exitAnim: 'gradual-defocus',
    movePx: 0,
    blurStartPx: 0.6,
    blurExitPx: 2.2,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.88,
    backdrop: 'none',
    fragments: [
      { text: 'Yet lives we touch', revealSec: 0.72 },
      { text: 'remain within ours.', breakBefore: true, delayFrac: 0.18, revealSec: 0.78 },
    ],
  },

  // ── SCENE F — RETURN TO EARTH (SHIFT TO WARMTH) ─────────────────────────
  9: {
    id: 9,
    scene: 'scene-6-return-dot',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(21px, 2.35vw, 29px)',
    sizeMobile: 'clamp(17.5px, 4.5vw, 21px)',
    maxWidthDesktop: '22ch',
    maxWidthMobile: '22ch',
    lineHeight: 1.36,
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
      { text: 'In all this vastness,', revealSec: 0.68 },
      {
        text: 'Earth travels on.',
        breakBefore: true,
        delayFrac: 0.18,
        revealSec: 0.72,
        italic: true,
        color: '#f9e8c8',
      },
    ],
  },

  10: {
    id: 10,
    scene: 'scene-6-return-dot',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(19px, 2.15vw, 26px)',
    sizeMobile: 'clamp(16.5px, 4.2vw, 19.5px)',
    maxWidthDesktop: '24ch',
    maxWidthMobile: '22ch',
    lineHeight: 1.38,
    letterSpacingStart: '0.028em',
    letterSpacingEnd: '0.012em',
    letterSpacingExit: '0.02em',
    alignDesktop: 'right',
    alignMobile: 'left',
    anchorDesktop: 'right-upper',
    anchorMobile: 'left-lower',
    color: '#f4e9d6',
    entryAnim: 'warm-rise',
    exitAnim: 'slow-dissolve',
    movePx: 12,
    blurStartPx: 0.8,
    blurExitPx: 0.6,
    scaleStart: 0.985,
    scaleEnd: 1.0,
    maxOpacity: 0.93,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Earth turns,', revealSec: 0.6 },
      {
        text: 'holding every story and memory.',
        breakBefore: true,
        delayFrac: 0.16,
        revealSec: 0.68,
      },
    ],
  },

  // ── SCENE G — WINTER SOLSTICE (ASTRONOMICAL EDITORIAL) ──────────────────
  11: {
    id: 11,
    scene: 'scene-7-solstice',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(20px, 2.25vw, 28px)',
    sizeMobile: 'clamp(17px, 4.4vw, 20.5px)',
    maxWidthDesktop: '21ch',
    maxWidthMobile: '21ch',
    lineHeight: 1.36,
    letterSpacingStart: '0.03em',
    letterSpacingEnd: '0.015em',
    letterSpacingExit: '0.02em',
    alignDesktop: 'left',
    alignMobile: 'left',
    anchorDesktop: 'left-mid',
    anchorMobile: 'left-lower',
    color: '#f2ece2',
    entryAnim: 'upward-emerge',
    exitAnim: 'gentle-fade',
    movePx: 10,
    blurStartPx: 0.5,
    blurExitPx: 0.4,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.95,
    backdrop: 'soft-scrim',
    eyebrowNorth: 'NORTHERN HEMISPHERE · 23.44° OBLIQUITY',
    eyebrowSouth: 'SOUTHERN HEMISPHERE · 23.44° OBLIQUITY',
    fragments: [
      {
        text: 'Here,',
        revealSec: 0.58,
      },
      {
        text: 'winter holds its longest night.',
        southernText: 'summer holds its longest day.',
        breakBefore: true,
        delayFrac: 0.15,
        revealSec: 0.72,
        italic: true,
        color: '#f7e5be',
      },
    ],
  },

  12: {
    id: 12,
    scene: 'scene-7-solstice',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(16px, 1.75vw, 21px)',
    sizeMobile: 'clamp(14.5px, 3.8vw, 17px)',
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
        revealSec: 0.72,
        uppercase: true,
      },
      {
        text: 'Our quiet turning point.',
        breakBefore: true,
        delayFrac: 0.2,
        revealSec: 0.75,
        fontRole: 'serif',
        italic: true,
        sizeScale: 1.12,
        color: '#ebe6dd',
        blockGapTopPx: 8,
      },
    ],
  },

  13: {
    id: 13,
    scene: 'scene-7-solstice',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(19px, 2.15vw, 26px)',
    sizeMobile: 'clamp(16.5px, 4.2vw, 19.5px)',
    maxWidthDesktop: '23ch',
    maxWidthMobile: '22ch',
    lineHeight: 1.4,
    letterSpacingStart: '0.025em',
    letterSpacingEnd: '0.012em',
    letterSpacingExit: '0.02em',
    alignDesktop: 'right',
    alignMobile: 'left',
    anchorDesktop: 'right-lower',
    anchorMobile: 'left-lower',
    color: '#f6ead2',
    entryAnim: 'warm-rise',
    exitAnim: 'upward-drift',
    movePx: 14,
    blurStartPx: 0.6,
    blurExitPx: 0.5,
    scaleStart: 0.99,
    scaleEnd: 1.0,
    maxOpacity: 0.95,
    backdrop: 'soft-scrim',
    fragments: [
      {
        text: 'From here,',
        revealSec: 0.58,
      },
      {
        text: 'daylight slowly returns.',
        southernText: 'the long light slowly turns.',
        breakBefore: true,
        delayFrac: 0.16,
        revealSec: 0.68,
        italic: true,
        color: '#fae9c5',
      },
    ],
  },

  // ── SCENE H — THE RETURN OF LIGHT ───────────────────────────────────────
  14: {
    id: 14,
    scene: 'scene-8-light',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(21px, 2.4vw, 29px)',
    sizeMobile: 'clamp(18px, 4.6vw, 21.5px)',
    maxWidthDesktop: '20ch',
    maxWidthMobile: '20ch',
    lineHeight: 1.36,
    letterSpacingStart: '0.04em',
    letterSpacingEnd: '0.016em',
    letterSpacingExit: '0.024em',
    alignDesktop: 'left',
    alignMobile: 'left',
    anchorDesktop: 'left-upper',
    anchorMobile: 'left-lower',
    color: '#f6ecda',
    entryAnim: 'warm-rise',
    exitAnim: 'upward-drift',
    movePx: 10,
    blurStartPx: 0.6,
    blurExitPx: 0.6,
    scaleStart: 0.99,
    scaleEnd: 1.0,
    maxOpacity: 0.93,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Light returns,', revealSec: 0.62 },
      {
        text: 'slow and quiet.',
        breakBefore: true,
        delayFrac: 0.18,
        revealSec: 0.7,
        italic: true,
      },
    ],
  },

  15: {
    id: 15,
    scene: 'scene-8-light',
    fontRole: 'serif',
    weight: 300,
    italic: true,
    sizeDesktop: 'clamp(17px, 1.8vw, 22px)',
    sizeMobile: 'clamp(15.5px, 4vw, 18.5px)',
    maxWidthDesktop: '20ch',
    maxWidthMobile: '20ch',
    lineHeight: 1.5,
    letterSpacingStart: '0.03em',
    letterSpacingEnd: '0.02em',
    letterSpacingExit: '0.026em',
    alignDesktop: 'right',
    alignMobile: 'center',
    anchorDesktop: 'right-lower',
    anchorMobile: 'lower-center',
    color: '#dde2ea',
    entryAnim: 'still-fade',
    exitAnim: 'slow-dissolve',
    movePx: 0,
    blurStartPx: 0.8,
    blurExitPx: 1.4,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.88,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Some absences', revealSec: 0.72 },
      { text: 'outlast time itself.', breakBefore: true, delayFrac: 0.2, revealSec: 0.78 },
    ],
  },

  // ── SCENE I — THE MEANING OF OUR HOME ───────────────────────────────────
  16: {
    id: 16,
    scene: 'scene-9-home-again',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(22px, 2.7vw, 33px)',
    sizeMobile: 'clamp(18px, 4.8vw, 23px)',
    maxWidthDesktop: '24ch',
    maxWidthMobile: '22ch',
    lineHeight: 1.32,
    letterSpacingStart: '0.045em',
    letterSpacingEnd: '0.015em',
    letterSpacingExit: '0.025em',
    alignDesktop: 'center',
    alignMobile: 'center',
    anchorDesktop: 'lower-center',
    anchorMobile: 'lower-center',
    color: '#f3efe7',
    entryAnim: 'phrase-stagger',
    exitAnim: 'slow-dissolve',
    movePx: 12,
    blurStartPx: 0.8,
    blurExitPx: 0.6,
    scaleStart: 0.985,
    scaleEnd: 1.0,
    maxOpacity: 0.96,
    backdrop: 'soft-scrim',
    fragments: [
      {
        text: 'Our home.',
        fontRole: 'sans',
        weight: 400,
        sizeScale: 0.56,
        letterSpacing: '0.16em',
        uppercase: true,
        color: '#c9d4e2',
        revealSec: 0.65,
      },
      {
        text: 'Fragile, fleeting,',
        breakBefore: true,
        delayFrac: 0.16,
        revealSec: 0.72,
        italic: true,
        weight: 500,
        sizeScale: 1.18,
        color: '#f7f1e5',
        blockGapTopPx: 5,
      },
      {
        text: 'full of life.',
        breakBefore: true,
        delayFrac: 0.3,
        revealSec: 0.78,
        weight: 300,
        sizeScale: 0.98,
        color: '#edeae3',
        blockGapTopPx: 2,
      },
    ],
  },

  // ── SCENE J — THE REALIZATION OF LIFE ───────────────────────────────────
  17: {
    id: 17,
    scene: 'scene-10-reflection',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(19px, 2.05vw, 25px)',
    sizeMobile: 'clamp(16px, 4.1vw, 19px)',
    maxWidthDesktop: '23ch',
    maxWidthMobile: '22ch',
    lineHeight: 1.42,
    letterSpacingStart: '0.025em',
    letterSpacingEnd: '0.012em',
    letterSpacingExit: '0.02em',
    alignDesktop: 'left',
    alignMobile: 'left',
    anchorDesktop: 'auto-opposite-mid',
    anchorMobile: 'left-lower',
    color: '#edece8',
    entryAnim: 'phrase-stagger',
    exitAnim: 'gentle-fade',
    movePx: 10,
    blurStartPx: 0.6,
    blurExitPx: 0.5,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.93,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'We arrive,', revealSec: 0.58, weight: 400 },
      {
        text: 'we share this world,',
        breakBefore: true,
        delayFrac: 0.16,
        revealSec: 0.65,
      },
      {
        text: 'we leave.',
        breakBefore: true,
        delayFrac: 0.32,
        revealSec: 0.72,
        italic: true,
        color: '#f5efe4',
      },
    ],
  },

  18: {
    id: 18,
    scene: 'scene-10-reflection',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(18px, 1.95vw, 24px)',
    sizeMobile: 'clamp(16px, 4.1vw, 19px)',
    maxWidthDesktop: '21ch',
    maxWidthMobile: '21ch',
    lineHeight: 1.46,
    letterSpacingStart: '0.024em',
    letterSpacingEnd: '0.01em',
    letterSpacingExit: '0.02em',
    alignDesktop: 'right',
    alignMobile: 'right',
    anchorDesktop: 'right-lower',
    anchorMobile: 'right-lower',
    color: '#dde1e8',
    entryAnim: 'blur-focus',
    exitAnim: 'gradual-defocus',
    movePx: 8,
    blurStartPx: 2.6,
    blurExitPx: 1.8,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.94,
    backdrop: 'soft-scrim',
    fragments: [
      {
        text: 'Ordinary days',
        revealSec: 0.68,
        italic: true,
        weight: 500,
        color: '#f6ead4',
      },
      { text: 'shine brightest', breakBefore: true, delayFrac: 0.14, revealSec: 0.65 },
      {
        text: 'looking back.',
        delayFrac: 0.24,
        revealSec: 0.72,
        italic: true,
        weight: 500,
        color: '#f6ead4',
      },
    ],
  },

  19: {
    id: 19,
    scene: 'scene-10-reflection',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(19px, 2.05vw, 25px)',
    sizeMobile: 'clamp(16px, 4.1vw, 19px)',
    maxWidthDesktop: '23ch',
    maxWidthMobile: '22ch',
    lineHeight: 1.44,
    letterSpacingStart: '0.04em',
    letterSpacingEnd: '0.014em',
    letterSpacingExit: '0.024em',
    alignDesktop: 'left',
    alignMobile: 'left',
    anchorDesktop: 'left-lower',
    anchorMobile: 'left-lower',
    color: '#e8eaee',
    entryAnim: 'tracking-settle',
    exitAnim: 'gradual-defocus',
    movePx: 6,
    blurStartPx: 1.2,
    blurExitPx: 2.0,
    scaleStart: 0.995,
    scaleEnd: 1.0,
    maxOpacity: 0.93,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'We learn what presence meant', revealSec: 0.68 },
      {
        text: 'only in absence.',
        breakBefore: true,
        delayFrac: 0.22,
        revealSec: 0.74,
        italic: true,
        color: '#f6f1e7',
      },
    ],
  },

  20: {
    id: 20,
    scene: 'scene-10-reflection',
    fontRole: 'serif',
    weight: 300,
    sizeDesktop: 'clamp(19px, 2.15vw, 26px)',
    sizeMobile: 'clamp(16.5px, 4.2vw, 19.5px)',
    maxWidthDesktop: '22ch',
    maxWidthMobile: '21ch',
    lineHeight: 1.4,
    letterSpacingStart: '0.028em',
    letterSpacingEnd: '0.012em',
    letterSpacingExit: '0.025em',
    alignDesktop: 'right',
    alignMobile: 'left',
    anchorDesktop: 'right-mid',
    anchorMobile: 'left-lower',
    color: '#f0ece4',
    entryAnim: 'warm-rise',
    exitAnim: 'upward-drift',
    movePx: 12,
    blurStartPx: 0.6,
    blurExitPx: 0.8,
    scaleStart: 0.99,
    scaleEnd: 1.0,
    maxOpacity: 0.93,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Moments pass;', revealSec: 0.58 },
      {
        text: 'we carry the memories forward.',
        breakBefore: true,
        delayFrac: 0.18,
        revealSec: 0.68,
        italic: true,
        color: '#f7ebd5',
      },
    ],
  },

  // ── SCENE K — THE HOPE OF MEETING AGAIN ─────────────────────────────────
  21: {
    id: 21,
    scene: 'scene-11-hope',
    fontRole: 'sans',
    weight: 300,
    sizeDesktop: 'clamp(15px, 1.55vw, 19px)',
    sizeMobile: 'clamp(14px, 3.6vw, 16px)',
    maxWidthDesktop: '22ch',
    maxWidthMobile: '21ch',
    lineHeight: 1.52,
    letterSpacingStart: '0.03em',
    letterSpacingEnd: '0.02em',
    letterSpacingExit: '0.02em',
    alignDesktop: 'left',
    alignMobile: 'center',
    anchorDesktop: 'left-upper',
    anchorMobile: 'lower-center',
    color: '#d8dde6',
    entryAnim: 'slow-appear',
    exitAnim: 'gentle-fade',
    movePx: 4,
    blurStartPx: 0.6,
    blurExitPx: 0.4,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.88,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'What lies beyond,', revealSec: 0.68 },
      { text: 'I cannot say.', breakBefore: true, delayFrac: 0.2, revealSec: 0.7 },
    ],
  },

  // Most spacious, deliberate passage of the entire sequence
  22: {
    id: 22,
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
      { text: 'Still, I hope', revealSec: 0.82, italic: true, color: '#f8eedc' },
      {
        text: 'our paths meet again.',
        breakBefore: true,
        delayFrac: 0.22,
        revealSec: 0.9,
        weight: 400,
        color: '#fcf8ef',
      },
    ],
  },

  23: {
    id: 23,
    scene: 'scene-11-hope',
    fontRole: 'serif',
    weight: 300,
    italic: true,
    sizeDesktop: 'clamp(18px, 1.95vw, 23px)',
    sizeMobile: 'clamp(15.5px, 4vw, 18.5px)',
    maxWidthDesktop: '22ch',
    maxWidthMobile: '21ch',
    lineHeight: 1.46,
    letterSpacingStart: '0.03em',
    letterSpacingEnd: '0.018em',
    letterSpacingExit: '0.032em',
    alignDesktop: 'right',
    alignMobile: 'center',
    anchorDesktop: 'right-lower',
    anchorMobile: 'lower-center',
    color: '#e6e2da',
    entryAnim: 'still-fade',
    exitAnim: 'slow-dissolve',
    movePx: 0,
    blurStartPx: 0.5,
    blurExitPx: 0.8,
    scaleStart: 1.0,
    scaleEnd: 1.0,
    maxOpacity: 0.9,
    backdrop: 'soft-scrim',
    fragments: [
      { text: 'Until then,', revealSec: 0.58 },
      {
        text: 'you live within our world.',
        breakBefore: true,
        delayFrac: 0.18,
        revealSec: 0.68,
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
