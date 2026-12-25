import { describe, expect, it } from 'vitest'
import { NAMES } from '../src/sim/cast.ts'
import { HELLO, LINES } from '../src/sim/script.ts'
import { chordOf, voicing } from '../src/sound/choir.ts'
import { FOLEY, FOLEY_RATE } from '../src/sound/foley.ts'
import { lengths } from '../src/sound/lines.ts'
import { howLong, RATE, sing, speak, THROATS } from '../src/sound/mouth.ts'
import { SOUNDS } from '../src/sound/phones.ts'
import { WORDS, wordsOf } from '../src/sound/words.ts'

const loudest = (samples: Float32Array): number => samples.reduce((max, x) => Math.max(max, Math.abs(x)), 0)

describe('Eight voices and not one recording', () => {
  it('knows how to say every word of the script, and every word is made of sounds it can make', () => {
    const script = NAMES.flatMap((who) => [HELLO[who], ...LINES[who].plain, ...LINES[who].red])
    expect(script).toHaveLength(8 * (1 + 15 + 8))
    expect(script.flatMap(wordsOf).filter((word) => !WORDS.has(word))).toEqual([])
    expect([...WORDS].flatMap(([word, sounds]) => sounds.filter((s) => !(s.replace(/\d$/, '') in SOUNDS)).map((s) => `${word}: ${s}`))).toEqual([])
  })

  it.each(NAMES)('%s takes exactly as long as the rules say, and never crackles', (who) => {
    for (const [i, text] of [HELLO[who], ...LINES[who].plain.slice(0, 5), ...LINES[who].red.slice(0, 3)].entries()) {
      const mood = { urgent: i > 5 }
      const voice = speak(text, THROATS[who], mood)
      expect(Math.abs((1000 * voice.length) / RATE - howLong(text, THROATS[who], mood)), text).toBeLessThan(2)
      expect(voice.every(Number.isFinite), text).toBe(true)
      expect(loudest(voice), text).toBeGreaterThan(0.1)
      expect(loudest(voice), text).toBeLessThanOrEqual(1)
    }
  })

  it('has a length for every line anybody can be dealt', () => {
    const all = lengths()
    for (const who of NAMES) {
      expect(all[`${who}-hello`]).toBeGreaterThan(200)
      LINES[who].plain.forEach((_, i) => expect(all[`${who}-p${i}`]).toBeGreaterThan(200))
      LINES[who].red.forEach((_, i) => expect(all[`${who}-r${i}`]).toBeLessThan(1900))
    }
  })

  it('says the same thing in the same way every time', () => {
    expect(speak('No.', THROATS.tank)).toEqual(speak('No.', THROATS.tank))
  })

  it('can hold on to the last vowel for as long as anybody holds a key', () => {
    expect(wordsOf("Let's go!").filter((word) => !WORDS.has(word))).toEqual([])
    for (const who of NAMES) {
      const shout = sing("Let's go!", THROATS[who], 220, 3300, 'tail')
      expect(Math.abs((1000 * shout.length) / RATE - 3300), who).toBeLessThan(4)
      expect(loudest(shout), who).toBeLessThanOrEqual(1)
      // It has begun with the word, not with a very long "Leeeet's".
      const loud = (from: number, to: number): number => loudest(shout.slice((from * RATE) / 1000, (to * RATE) / 1000))
      expect(loud(1000, 3000), who).toBeGreaterThan(0.1)
    }
  })

  it('sings in tune', () => {
    const hz = 220
    const note = sing('Ah', THROATS.essay, hz, 900)
    // How well does the note fit onto itself, moved by exactly one period?
    const from = Math.round(note.length * 0.4)
    const match = (lag: number): number => {
      let same = 0
      let a = 0
      let b = 0
      for (let i = from; i < from + 4000; i++) {
        const x = note[i] as number
        const y = note[i + lag] as number
        same += x * y
        a += x * x
        b += y * y
      }
      return same / Math.sqrt(a * b)
    }
    const lags = Array.from({ length: 60 }, (_, i) => Math.round(RATE / hz) - 30 + i)
    const best = lags.reduce((p, q) => (match(q) > match(p) ? q : p))
    expect(Math.abs(1200 * Math.log2(RATE / best / hz))).toBeLessThan(20)
  })
})

describe('The choir', () => {
  it('gives five singers five places in the chord, each within reach', () => {
    for (let wave = 0; wave < 9; wave++) {
      const five = NAMES.slice(0, 5).map((who, seat) => ({ seat, pitch: THROATS[who].pitch }))
      const notes = voicing(wave, five)
      expect(notes).toHaveLength(5)
      for (const { seat, hz } of notes) {
        const own = (five[seat] as { pitch: number }).pitch
        expect(Math.abs(Math.log2(hz / own)), `cloud ${wave}, seat ${seat}`).toBeLessThan(1.3)
        const inChord = chordOf(wave).some((root) => Math.abs((Math.log2(hz / root) % 1) - Math.round(Math.log2(hz / root) % 1)) < 0.001)
        expect(inChord, `${hz} on cloud ${wave}`).toBe(true)
      }
    }
  })
})

describe('Noises', () => {
  it.each(Object.keys(FOLEY) as (keyof typeof FOLEY)[])('%s is short, clean and never too loud', (noise) => {
    const samples = FOLEY[noise]()
    expect(samples.every(Number.isFinite)).toBe(true)
    expect(loudest(samples)).toBeGreaterThan(0.02)
    expect(loudest(samples)).toBeLessThanOrEqual(1)
    expect(samples.length / FOLEY_RATE).toBeLessThan(2.5)
  })
})
