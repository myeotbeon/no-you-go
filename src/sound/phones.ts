export type Three = readonly [number, number, number]
export type Place = 'lips' | 'teeth' | 'ridge' | 'palate' | 'back'

export interface Sound {
  /** the three resonances that make a sound what it is, Hz */
  f: Three
  /** where a diphthong ends up */
  to?: Three
  /** how sharply they ring, Hz */
  b?: Three
  ms: number
  /** vocal cords, 0 to 1 */
  voice: number
  /** breath through the throat */
  air?: number
  /** noise at the teeth: how loud (dB below a vowel), how high, how wide */
  hiss?: Three
  /** the mouth is shut first, then this bursts open, for so many ms */
  burst?: readonly [db: number, hz: number, width: number, ms: number]
  place?: Place
  vowel?: true
  nose?: true
}

/**
 * Thirty-seven sounds of English. The starting values are textbook (Klatt 1980). Then `tools/ear` nudged
 * one number after the other, asked two speech recognisers what they had heard, and kept whatever helped.
 */
export const SOUNDS: Record<string, Sound> = {
  IY: { f: [300, 2070, 2960], to: [285, 2150, 2980], b: [50, 180, 380], ms: 142, voice: 1, vowel: true },
  IH: { f: [410, 1945, 2570], to: [460, 1770, 2600], b: [50, 100, 145], ms: 112, voice: 1, vowel: true },
  EH: { f: [575, 1700, 2500], to: [645, 1580, 2530], b: [60, 90, 200], ms: 128, voice: 1, vowel: true },
  AE: { f: [670, 1690, 2430], to: [710, 1530, 2470], b: [70, 140, 280], ms: 178, voice: 1, vowel: true },
  AA: { f: [710, 1200, 2600], b: [110, 70, 160], ms: 180, voice: 1, vowel: true },
  AH: { f: [625, 1220, 2550], b: [80, 60, 150], ms: 118, voice: 1, vowel: true },
  AO: { f: [600, 960, 2570], b: [90, 100, 90], ms: 185, voice: 1, vowel: true },
  UH: { f: [450, 1100, 2350], to: [490, 1170, 2390], b: [80, 100, 90], ms: 120, voice: 1, vowel: true },
  UW: { f: [345, 1200, 2230], to: [315, 920, 2200], b: [65, 110, 140], ms: 160, voice: 1, vowel: true },
  ER: { f: [460, 1280, 1560], b: [90, 70, 110], ms: 120, voice: 1, vowel: true },
  AX: { f: [510, 1420, 2500], b: [70, 80, 160], ms: 74, voice: 0.85, vowel: true },
  EY: { f: [490, 1730, 2520], to: [330, 2060, 2640], b: [65, 110, 200], ms: 162, voice: 1, vowel: true },
  AY: { f: [680, 1190, 2550], to: [390, 1920, 2520], b: [90, 80, 170], ms: 200, voice: 1, vowel: true },
  OY: { f: [550, 940, 2400], to: [360, 1840, 2450], b: [80, 70, 130], ms: 220, voice: 1, vowel: true },
  AW: { f: [680, 1240, 2550], to: [410, 920, 2350], b: [80, 75, 140], ms: 208, voice: 1, vowel: true },
  OW: { f: [540, 1080, 2300], to: [420, 860, 2300], b: [80, 65, 80], ms: 215, voice: 1, vowel: true },
  W: { f: [290, 620, 2150], b: [50, 80, 60], ms: 70, voice: 0.72 },
  Y: { f: [265, 2090, 3020], b: [40, 200, 400], ms: 62, voice: 0.72 },
  R: { f: [350, 1070, 1400], b: [70, 100, 120], ms: 72, voice: 0.76 },
  L: { f: [330, 1060, 2850], b: [50, 100, 280], ms: 70, voice: 0.74 },
  M: { f: [470, 1150, 2130], b: [50, 220, 220], ms: 74, voice: 0.8, place: 'lips', nose: true },
  N: { f: [470, 1305, 2470], b: [50, 320, 320], ms: 68, voice: 0.8, place: 'ridge', nose: true },
  NG: { f: [470, 1900, 2700], b: [50, 340, 340], ms: 84, voice: 0.8, place: 'back', nose: true },
  P: { f: [400, 1100, 2150], ms: 66, voice: 0, burst: [-16, 900, 1500, 13], place: 'lips' },
  B: { f: [220, 1100, 2150], ms: 58, voice: 0.12, burst: [-17, 700, 1200, 8], place: 'lips' },
  T: { f: [400, 1650, 2650], ms: 56, voice: 0, burst: [-9, 4600, 2600, 15], place: 'ridge' },
  D: { f: [220, 1650, 2650], ms: 63, voice: 0.12, burst: [-10, 4200, 2400, 11], place: 'ridge' },
  K: { f: [350, 1950, 2700], ms: 60, voice: 0, burst: [-10, 1900, 900, 22], place: 'back' },
  G: { f: [220, 1950, 2600], ms: 54, voice: 0.12, burst: [-10, 1800, 900, 16], place: 'back' },
  S: { f: [320, 1390, 2530], ms: 104, voice: 0, hiss: [-12, 5570, 2800], place: 'ridge' },
  Z: { f: [260, 1390, 2530], b: [70, 100, 200], ms: 76, voice: 0.49, hiss: [-18, 6200, 2800], place: 'ridge' },
  SH: { f: [310, 1840, 2700], ms: 110, voice: 0, hiss: [-10, 3000, 1500], place: 'palate' },
  ZH: { f: [270, 1840, 2700], ms: 74, voice: 0.38, hiss: [-16, 2900, 1500], place: 'palate' },
  F: { f: [340, 1100, 2100], ms: 96, voice: 0, hiss: [-25, 5000, 8000], place: 'lips' },
  V: { f: [240, 1100, 2100], b: [60, 110, 140], ms: 58, voice: 0.46, hiss: [-33, 4600, 7000], place: 'lips' },
  TH: { f: [320, 1290, 2540], ms: 72, voice: 0, hiss: [-27, 6200, 7000], place: 'teeth' },
  DH: { f: [280, 1290, 2540], b: [60, 100, 170], ms: 50, voice: 0.62, hiss: [-31, 5600, 7000], place: 'teeth' },
  HH: { f: [500, 1500, 2500], ms: 62, voice: 0, air: 1 },
  CH: { f: [350, 1800, 2700], ms: 52, voice: 0, burst: [-6, 3300, 1700, 82], place: 'palate' },
  JH: { f: [260, 1800, 2700], ms: 46, voice: 0.12, burst: [-10, 3100, 1700, 50], place: 'palate' },
}

/**
 * Where the resonances start from when the lips or the tongue let go. It depends on the vowel
 * that follows, and it is most of what tells a b from a d from a g.
 */
export const LOCUS: Record<Place, (f: Three) => Three> = {
  lips: ([f1, f2, f3]) => [Math.min(f1, 260), 0.84 * f2 + 130, Math.min(f3, 2200)],
  teeth: ([f1, f2]) => [Math.min(f1, 270), 0.5 * f2 + 700, 2560],
  ridge: ([f1, f2]) => [Math.min(f1, 270), 0.45 * f2 + 1000, 2680],
  palate: ([f1, f2]) => [Math.min(f1, 270), 0.35 * f2 + 1320, 2700],
  back: ([f1, f2]) => (f2 > 1500 ? [Math.min(f1, 260), 0.6 * f2 + 1000, 2620] : [Math.min(f1, 260), 0.9 * f2 + 330, 2050]),
}

/** ...and how long the way takes, ms. */
export const MOVE: Record<Place, number> = { lips: 21, teeth: 22, ridge: 25, palate: 28, back: 31 }
