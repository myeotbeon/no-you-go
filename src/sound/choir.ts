/**
 * Nobody may talk at the same time as anybody else, except here. After every cloud, everybody who was
 * heard sings one note of a chord, and nine chords make one tune that ends where it began.
 */

/** Pitch classes above C, root first: C, Dm, Em, F, G, Am, F6, G7, C. */
const TUNE = [
  [0, 4, 7],
  [2, 5, 9],
  [4, 7, 11],
  [5, 9, 0],
  [7, 11, 2],
  [9, 0, 4],
  [5, 9, 0, 2],
  [7, 11, 2, 5],
  [0, 4, 7],
] as const

const C0 = 16.3516
const hertz = (semitones: number): number => C0 * 2 ** (semitones / 12)

/** The notes the wooden bars walk up while a cloud fills with things that were heard. */
export function chordOf(wave: number): number[] {
  const tones = TUNE[Math.min(TUNE.length - 1, Math.max(0, wave))] as readonly number[]
  const root = tones[0] as number
  const up = tones.map((tone) => (tone < root ? tone + 12 : tone))
  return [0, 12, 24].flatMap((octave) => up.map((tone) => hertz(60 + octave + tone)))
}

/** Who sings what. The lowest voice takes the root; everybody else the free note nearest to where they are at home. */
export function voicing<S>(wave: number, singers: readonly { seat: S; pitch: number }[]): { seat: S; hz: number }[] {
  const tones = TUNE[Math.min(TUNE.length - 1, Math.max(0, wave))] as readonly number[]
  const taken = new Set<number>()
  return [...singers].sort((a, b) => a.pitch - b.pitch).map(({ seat, pitch }, i) => {
    const home = pitch * 1.22
    const tone = tones[i % tones.length] as number
    let best = 0
    for (let octave = 1; octave < 7; octave++) {
      const hz = hertz(12 * octave + tone)
      if (!taken.has(hz) && Math.abs(Math.log2(hz / home)) < Math.abs(Math.log2((best || 1) / home))) best = hz
    }
    taken.add(best)
    return { seat, hz: best }
  })
}
