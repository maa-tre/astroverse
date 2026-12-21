export type MemorialStage =
  | 'idle'
  | 'scene-1-home'
  | 'scene-2-journey'
  | 'scene-3-distance'
  | 'scene-4-distant-point'
  | 'scene-5-vastness'
  | 'scene-6-return-dot'
  | 'scene-7-solstice'
  | 'scene-8-light'
  | 'scene-9-home-again'
  | 'scene-10-reflection'
  | 'scene-11-hope'
  | 'scene-12-dedication'
  | 'complete';

export const MEMORIAL_STAGE_TIMINGS = {
  s1HomeEnd: 5.2, // Scene 1 — Our Home (5.2s)
  s2JourneyEnd: 10.6, // Scene 2 — The Beginning of the Journey (5.4s)
  s3DistanceEnd: 16.6, // Scene 3 — The Growing Distance (6.0s)
  s4DistantPointEnd: 23.0, // Scene 4 — Our World Becomes a Distant Point (6.4s)
  s5VastnessEnd: 31.8, // Scene 5 — Into the Vastness (8.8s incl. 4.0s pure silence)
  s6ReturnDotEnd: 37.6, // Scene 6 — The Return of Our Little World (5.8s)
  s7SolsticeEnd: 44.8, // Scene 7 — Return Through the Winter/Summer Solstice (7.2s)
  s8LightEnd: 50.2, // Scene 8 — The Return of Light (5.4s)
  s9HomeAgainEnd: 52.4, // Scene 9 — Quiet Return to Earth (2.2s visual breath)
  s10ReflectionEnd: 57.8, // Scene 10 — Reflection (5.4s)
  s11HopeEnd: 63.4, // Scene 11 — The Hope of Meeting Again (5.6s)
  s12DedicationEnd: 71.4, // Scene 12 — Final Dedication (8.0s)
} as const;

export interface NarrationCue {
  id: number;
  startSec: number;
  endSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  text: string;
  southernText?: string;
}

/**
 * Curated 10-quote memorial narration sequence (70 words total).
 * Quote 7 adapts accurately when the observer is in the Southern Hemisphere.
 */
export const MEMORIAL_NARRATION_CUES: readonly NarrationCue[] = [
  {
    id: 1,
    startSec: 0.8,
    endSec: 4.6,
    fadeInSec: 0.85,
    fadeOutSec: 0.85,
    text: 'Every life we love lives here.',
  },
  {
    id: 2,
    startSec: 5.8,
    endSec: 9.9,
    fadeInSec: 0.8,
    fadeOutSec: 0.8,
    text: 'Small moments matter most as memories.',
  },
  {
    id: 3,
    startSec: 11.3,
    endSec: 15.8,
    fadeInSec: 0.85,
    fadeOutSec: 0.85,
    text: 'Someone leaves, and nothing stays the same.',
  },
  {
    id: 4,
    startSec: 17.3,
    endSec: 22.3,
    fadeInSec: 1.0,
    fadeOutSec: 1.05,
    text: 'So small a world; so vast an absence.',
  },
  // Deliberate complete visual stillness & silence: 23.0s -> 27.0s (4.0s)
  {
    id: 5,
    startSec: 27.0,
    endSec: 31.2,
    fadeInSec: 0.9,
    fadeOutSec: 0.85,
    text: 'Time passes, yet the lives we touch stay.',
  },
  {
    id: 6,
    startSec: 32.5,
    endSec: 36.9,
    fadeInSec: 0.85,
    fadeOutSec: 0.85,
    text: 'Still, in all this vastness, Earth turns on.',
  },
  {
    id: 7,
    startSec: 38.4,
    endSec: 44.0,
    fadeInSec: 0.95,
    fadeOutSec: 0.95,
    text: 'The Winter Solstice. Slowly, daylight returns.',
    southernText: 'The Summer Solstice. Slowly, long light turns.',
  },
  {
    id: 8,
    startSec: 45.5,
    endSec: 49.5,
    fadeInSec: 0.8,
    fadeOutSec: 0.85,
    text: 'Light returns, yet some absences remain.',
  },
  // Quiet visual breath arriving back beside Earth: 50.2s -> 52.4s (2.2s)
  {
    id: 9,
    startSec: 53.0,
    endSec: 57.3,
    fadeInSec: 0.85,
    fadeOutSec: 0.85,
    text: 'Brief as we are, memories keep us close.',
  },
  {
    id: 10,
    startSec: 58.4,
    endSec: 62.7,
    fadeInSec: 0.9,
    fadeOutSec: 0.95,
    text: 'Still, I hope our paths meet again.',
  },
];

export const MEMORIAL_DEDICATION = {
  name: 'APSHAN THAPA MAGAR',
  rememberedLine: 'Remembered beyond distance, held in memory.',
  closingLine: 'Until we meet again.',
  subtitle: 'Remembered beyond distance, held in memory.',
  footerLabel: 'In remembrance of Apshan Thapa Magar',
  modeLabel: 'Memorial Experience',
  replayLabel: 'Replay Dedication Experience',
} as const;

export interface MemorialFrameSnapshot {
  active: boolean;
  stage: MemorialStage;
  elapsedSec: number;
  stageProgress: number;
  activeCueId: number; // 0 when between cues / during silence
  activeCueText: string;
  activeCueOpacity: number;
  activeCueElapsedSec: number;
  activeCueDurationSec: number;
  activeCueFadeInSec: number;
  activeCueFadeOutSec: number;
  dedicationElapsedSec: number;
  dedicationDurationSec: number;
  dedicationNameOpacity: number;
  dedicationSubOpacity: number;
  dedicationCloseOpacity: number;
  solsticeBadgeOpacity: number;
  // Live projected screen-space position & apparent radius of Earth (0..1 normalized)
  earthScreenX: number;
  earthScreenY: number;
  earthScreenRadiusFrac: number;
}

export interface MemorialSettings {
  particlesEnabled: boolean;
  soundEnabled: boolean;
  soundVolume: number; // 0..1
}

/**
 * Extension contract reserved for a separate future memorial archive integration.
 * Intentionally unused in the current observatory release.
 */
export interface MemorialArchiveSlot {
  id: string;
  title: string;
  dateISO?: string;
}
