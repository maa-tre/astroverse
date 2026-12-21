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
  s1HomeEnd: 5.0, // Scene 1 — Our Home (5.0s)
  s2JourneyEnd: 10.2, // Scene 2 — The Beginning of the Journey (5.2s)
  s3DistanceEnd: 17.8, // Scene 3 — The Growing Distance (7.6s)
  s4DistantPointEnd: 25.4, // Scene 4 — Our World Becomes a Distant Point (7.6s)
  s5VastnessEnd: 36.2, // Scene 5 — Into the Vastness of Nothingness (10.8s incl. 4.0s silence)
  s6ReturnDotEnd: 42.8, // Scene 6 — The Return of Our Little World (6.6s)
  s7SolsticeEnd: 52.4, // Scene 7 — Return Through the Winter Solstice (9.6s)
  s8LightEnd: 58.6, // Scene 8 — The Return of Light (6.2s)
  s9HomeAgainEnd: 63.2, // Scene 9 — Our Return to Earth (4.6s)
  s10ReflectionEnd: 75.8, // Scene 10 — Reflection on Temporary Nature of Life (12.6s)
  s11HopeEnd: 86.2, // Scene 11 — The Hope of Meeting Again (10.4s incl. quiet pause before Cue 22)
  s12DedicationEnd: 94.2, // Scene 12 — Final Dedication (8.0s)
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
 * Shortened 23-line narration sequence in strict order (291 -> 152 words).
 * Lines 11–13 adapt accurately when the observer is in the Southern Hemisphere.
 */
export const MEMORIAL_NARRATION_CUES: readonly NarrationCue[] = [
  {
    id: 1,
    startSec: 0.7,
    endSec: 4.4,
    fadeInSec: 0.8,
    fadeOutSec: 0.8,
    text: 'Our lives, our memories, live here.',
  },
  {
    id: 2,
    startSec: 5.5,
    endSec: 9.6,
    fadeInSec: 0.75,
    fadeOutSec: 0.75,
    text: 'Small moments matter most once they are memories.',
  },
  {
    id: 3,
    startSec: 10.7,
    endSec: 14.2,
    fadeInSec: 0.7,
    fadeOutSec: 0.8,
    text: 'Someone leaves, and nothing stays the same.',
  },
  {
    id: 4,
    startSec: 14.7,
    endSec: 17.4,
    fadeInSec: 0.65,
    fadeOutSec: 0.7,
    text: 'Seasons turn, yet something is missing.',
  },
  {
    id: 5,
    startSec: 18.3,
    endSec: 21.8,
    fadeInSec: 0.75,
    fadeOutSec: 0.75,
    text: 'So little time, yet people become our world.',
  },
  {
    id: 6,
    startSec: 22.3,
    endSec: 25.1,
    fadeInSec: 0.75,
    fadeOutSec: 0.85,
    text: 'Absence never feels small.',
  },
  // Deliberate complete visual stillness & silence: 25.4s -> 29.4s (4.0s)
  {
    id: 7,
    startSec: 29.4,
    endSec: 32.6,
    fadeInSec: 0.8,
    fadeOutSec: 0.75,
    text: 'We cannot hold time, nor bring it back.',
  },
  {
    id: 8,
    startSec: 33.0,
    endSec: 35.9,
    fadeInSec: 0.7,
    fadeOutSec: 0.75,
    text: 'Yet lives we touch remain within ours.',
  },
  {
    id: 9,
    startSec: 36.7,
    endSec: 39.5,
    fadeInSec: 0.7,
    fadeOutSec: 0.65,
    text: 'In all this vastness, Earth travels on.',
  },
  {
    id: 10,
    startSec: 39.9,
    endSec: 42.5,
    fadeInSec: 0.65,
    fadeOutSec: 0.65,
    text: 'Earth turns, holding every story and memory.',
  },
  {
    id: 11,
    startSec: 43.4,
    endSec: 46.1,
    fadeInSec: 0.65,
    fadeOutSec: 0.65,
    text: 'Here, winter holds its longest night.',
    southernText: 'Here, summer holds its longest day.',
  },
  {
    id: 12,
    startSec: 46.5,
    endSec: 49.4,
    fadeInSec: 0.7,
    fadeOutSec: 0.7,
    text: 'The Winter Solstice. Our quiet turning point.',
    southernText: 'The Summer Solstice. Our quiet turning point.',
  },
  {
    id: 13,
    startSec: 49.8,
    endSec: 52.1,
    fadeInSec: 0.6,
    fadeOutSec: 0.65,
    text: 'From here, daylight slowly returns.',
    southernText: 'From here, the long light slowly turns.',
  },
  {
    id: 14,
    startSec: 52.9,
    endSec: 55.4,
    fadeInSec: 0.65,
    fadeOutSec: 0.65,
    text: 'Light returns, slow and quiet.',
  },
  {
    id: 15,
    startSec: 55.8,
    endSec: 58.3,
    fadeInSec: 0.7,
    fadeOutSec: 0.75,
    text: 'Some absences outlast time itself.',
  },
  {
    id: 16,
    startSec: 59.1,
    endSec: 62.7,
    fadeInSec: 0.75,
    fadeOutSec: 0.75,
    text: 'Our home. Fragile, fleeting, full of life.',
  },
  {
    id: 17,
    startSec: 63.8,
    endSec: 66.6,
    fadeInSec: 0.65,
    fadeOutSec: 0.65,
    text: 'We arrive, we share this world, we leave.',
  },
  {
    id: 18,
    startSec: 67.0,
    endSec: 69.6,
    fadeInSec: 0.65,
    fadeOutSec: 0.65,
    text: 'Ordinary days shine brightest looking back.',
  },
  {
    id: 19,
    startSec: 70.0,
    endSec: 72.7,
    fadeInSec: 0.65,
    fadeOutSec: 0.65,
    text: 'We learn what presence meant only in absence.',
  },
  {
    id: 20,
    startSec: 73.1,
    endSec: 75.5,
    fadeInSec: 0.6,
    fadeOutSec: 0.65,
    text: 'Moments pass; we carry the memories forward.',
  },
  {
    id: 21,
    startSec: 76.3,
    endSec: 78.9,
    fadeInSec: 0.65,
    fadeOutSec: 0.65,
    text: 'What lies beyond, I cannot say.',
  },
  // Deliberate quiet breath before the centerpiece hope line (78.9 -> 79.7)
  {
    id: 22,
    startSec: 79.7,
    endSec: 83.1,
    fadeInSec: 0.8,
    fadeOutSec: 0.85,
    text: 'Still, I hope our paths meet again.',
  },
  {
    id: 23,
    startSec: 83.5,
    endSec: 85.9,
    fadeInSec: 0.6,
    fadeOutSec: 0.65,
    text: 'Until then, you live within our world.',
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
