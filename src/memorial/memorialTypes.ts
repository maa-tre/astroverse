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
  s1HomeEnd: 7.5, // Scene 1 — Our Home (7.5s)
  s2JourneyEnd: 15.0, // Scene 2 — The Beginning of the Journey (7.5s)
  s3DistanceEnd: 26.5, // Scene 3 — The Growing Distance (11.5s)
  s4DistantPointEnd: 38.0, // Scene 4 — Our World Becomes a Distant Point (11.5s incl. extended Cue 6 hold)
  s5VastnessEnd: 52.0, // Scene 5 — Into the Vastness of Nothingness (14.0s incl. silent stillness)
  s6ReturnDotEnd: 61.0, // Scene 6 — The Return of Our Little World (9.0s)
  s7SolsticeEnd: 75.5, // Scene 7 — Return Through the Winter Solstice (14.5s)
  s8LightEnd: 84.5, // Scene 8 — The Return of Light (9.0s)
  s9HomeAgainEnd: 91.5, // Scene 9 — Our Return to Earth (7.0s)
  s10ReflectionEnd: 111.5, // Scene 10 — Reflection on Temporary Nature of Life (20.0s)
  s11HopeEnd: 126.5, // Scene 11 — The Hope of Meeting Again (15.0s incl. extra pause around Cue 22)
  s12DedicationEnd: 136.0, // Scene 12 — Final Dedication (9.5s)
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
 * Exact 26-line narration sequence in strict order.
 * Lines 11–13 adapt accurately when the observer is in the Southern Hemisphere.
 */
export const MEMORIAL_NARRATION_CUES: readonly NarrationCue[] = [
  {
    id: 1,
    startSec: 0.9,
    endSec: 6.6,
    fadeInSec: 1.1,
    fadeOutSec: 1.15,
    text: 'All our lives, all our memories, exist on this small world.',
  },
  {
    id: 2,
    startSec: 8.2,
    endSec: 14.2,
    fadeInSec: 1.0,
    fadeOutSec: 1.0,
    text: 'Life is often made of ordinary moments, whose value we understand only when they become memories.',
  },
  {
    id: 3,
    startSec: 15.6,
    endSec: 20.9,
    fadeInSec: 0.85,
    fadeOutSec: 1.05,
    text: 'Sometimes, someone is gone, and the world is never quite the same.',
  },
  {
    id: 4,
    startSec: 21.6,
    endSec: 25.9,
    fadeInSec: 0.8,
    fadeOutSec: 0.9,
    text: 'The days continue, the seasons change, but something is no longer there.',
  },
  {
    id: 5,
    startSec: 27.1,
    endSec: 32.1,
    fadeInSec: 0.9,
    fadeOutSec: 0.95,
    text: 'We spend so little time here, yet somehow, the people we meet become such a meaningful part of our world.',
  },
  {
    id: 6,
    startSec: 32.9,
    endSec: 37.6,
    fadeInSec: 1.1,
    fadeOutSec: 1.25,
    text: 'Some absences never feel small.',
  },
  // Deliberate complete visual stillness & silence: 37.6s -> 43.2s
  {
    id: 7,
    startSec: 43.2,
    endSec: 47.4,
    fadeInSec: 1.15,
    fadeOutSec: 1.05,
    text: 'We cannot hold on to time, or bring back the moments that have passed.',
  },
  {
    id: 8,
    startSec: 48.0,
    endSec: 51.5,
    fadeInSec: 0.85,
    fadeOutSec: 0.9,
    text: 'But the lives we touch become part of the lives we leave behind.',
  },
  {
    id: 9,
    startSec: 52.6,
    endSec: 56.4,
    fadeInSec: 0.85,
    fadeOutSec: 0.85,
    text: 'Somewhere in all this vastness, our little world continues its journey.',
  },
  {
    id: 10,
    startSec: 57.0,
    endSec: 60.5,
    fadeInSec: 0.75,
    fadeOutSec: 0.8,
    text: 'The Earth keeps turning, carrying countless lives, stories and memories.',
  },
  {
    id: 11,
    startSec: 61.7,
    endSec: 65.8,
    fadeInSec: 0.85,
    fadeOutSec: 0.85,
    text: 'Here, in the Northern Hemisphere, winter reaches its longest night.',
    southernText: 'Here, in the Southern Hemisphere, summer reaches its longest day.',
  },
  {
    id: 12,
    startSec: 66.5,
    endSec: 70.8,
    fadeInSec: 0.85,
    fadeOutSec: 0.9,
    text: "The Winter Solstice. A turning point in our planet's journey around the Sun.",
    southernText: "The Summer Solstice. A turning point in our planet's journey around the Sun.",
  },
  {
    id: 13,
    startSec: 71.4,
    endSec: 75.1,
    fadeInSec: 0.8,
    fadeOutSec: 0.85,
    text: 'From this point onward, daylight slowly begins to return, one little moment at a time.',
    southernText: 'From this point onward, the long light slowly begins to turn, one little moment at a time.',
  },
  {
    id: 14,
    startSec: 76.2,
    endSec: 79.5,
    fadeInSec: 0.8,
    fadeOutSec: 0.85,
    text: 'Light returns to our days, slowly and quietly.',
  },
  {
    id: 15,
    startSec: 80.2,
    endSec: 84.1,
    fadeInSec: 0.95,
    fadeOutSec: 1.05,
    text: 'But some absences remain beyond the reach of time.',
  },
  {
    id: 16,
    startSec: 85.2,
    endSec: 90.6,
    fadeInSec: 0.95,
    fadeOutSec: 1.05,
    text: 'This is our home. Fragile, temporary, and filled with lives that matter.',
  },
  {
    id: 17,
    startSec: 92.2,
    endSec: 96.8,
    fadeInSec: 0.85,
    fadeOutSec: 0.85,
    text: 'Our time here is brief. We arrive, we share a little part of this world, and eventually, we leave.',
  },
  {
    id: 18,
    startSec: 97.4,
    endSec: 101.9,
    fadeInSec: 0.8,
    fadeOutSec: 0.85,
    text: 'Perhaps we understand the value of ordinary days only when they become memories.',
  },
  {
    id: 19,
    startSec: 102.5,
    endSec: 107.1,
    fadeInSec: 0.8,
    fadeOutSec: 0.85,
    text: "We never truly know how much someone's presence means until we have to live with their absence.",
  },
  {
    id: 20,
    startSec: 107.6,
    endSec: 111.0,
    fadeInSec: 0.75,
    fadeOutSec: 0.85,
    text: 'We cannot keep every moment, but we can carry the memories forward.',
  },
  {
    id: 21,
    startSec: 112.2,
    endSec: 115.6,
    fadeInSec: 0.9,
    fadeOutSec: 0.85,
    text: "I don't know what lies beyond this life, or where you are now.",
  },
  // Extra deliberate silence before the centerpiece hope line (115.6 -> 116.8)
  {
    id: 22,
    startSec: 116.8,
    endSec: 122.2,
    fadeInSec: 1.15,
    fadeOutSec: 1.25,
    text: 'But I hope that somewhere, beyond everything we know, our paths will meet again.',
  },
  {
    id: 23,
    startSec: 123.1,
    endSec: 126.1,
    fadeInSec: 0.75,
    fadeOutSec: 0.85,
    text: 'Until that day, you remain a part of the world we carry within us.',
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
