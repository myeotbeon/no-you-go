import type { Name } from '../sim/cast.ts'
import { hissing, Notch, Ring, sample, type Samples } from './dsp.ts'
import { LOCUS, MOVE, type Sound, SOUNDS, type Three } from './phones.ts'
import { WORDS } from './words.ts'

/**
 * Eight voices and not one recording. A buzz for the vocal cords, noise for the breath, five
 * resonances for the throat and one for the nose, and a table that says where the tongue goes.
 * It is how machines talked around 1980 (Dennis Klatt's cascade synthesizer), and it
 * suits a cheap headset on a bad connection.
 */
export interface Throat {
  /** Hz, when nothing special is being said */
  pitch: number
  /** below 1 a big head, above 1 a small one */
  size: number
  /** above 1 talks faster than most */
  pace: number
  /** 0 a clear voice, 1 a whisper */
  breath: number
  /** how far the melody goes up and down */
  sing: number
  /** every second pulse is weaker: gravel */
  rasp: number
  /** nerves */
  tremble: number
}

export const THROATS: Record<Name, Throat> = {
  dash: { pitch: 178, size: 0.98, pace: 1.08, breath: 0.05, sing: 1.4, rasp: 0, tremble: 0.004 },
  also: { pitch: 228, size: 1.16, pace: 0.95, breath: 0.06, sing: 1.4, rasp: 0, tremble: 0.004 },
  um: { pitch: 262, size: 1.22, pace: 0.86, breath: 0.2, sing: 0.65, rasp: 0, tremble: 0.022 },
  sorry: { pitch: 172, size: 1.05, pace: 0.97, breath: 0.3, sing: 1.5, rasp: 0, tremble: 0.006 },
  lag: { pitch: 108, size: 0.98, pace: 0.93, breath: 0.06, sing: 0.3, rasp: 0.14, tremble: 0.004 },
  tank: { pitch: 73, size: 0.87, pace: 0.91, breath: 0.04, sing: 0.6, rasp: 0.3, tremble: 0.006 },
  hush: { pitch: 100, size: 0.97, pace: 0.88, breath: 1, sing: 0.6, rasp: 0, tremble: 0 },
  essay: { pitch: 138, size: 0.94, pace: 0.97, breath: 0.06, sing: 1.9, rasp: 0.04, tremble: 0.003 },
}

export const RATE = 24_000
const STEP = 60
const STEP_MS = (STEP / RATE) * 1000

export interface Mood {
  urgent?: boolean
  /** one note instead of a melody, Hz */
  note?: number
  /** how much longer the vowels are held than in speech */
  hold?: number
  /** the same for the last one only: "Let's goooo!" */
  tail?: number
}

interface Segment {
  sound: Sound
  code: string
  from: number
  to: number
  /** when a shut mouth opens again */
  open: number
  /** the first part of it is only breath */
  breath: number
  stress: boolean
  /** last vowel before a pause */
  last: boolean
  /** comes straight after silence, or runs into it */
  first: boolean
  final: boolean
}

const deaf = (s: Sound): boolean => !s.vowel && s.voice === 0 && s.air === undefined

/** Who says what, when. Nothing here makes a sound yet. */
function timing(text: string, throat: Throat, mood: Mood): { list: Segment[]; ms: number; stops: number[] } {
  const list: Segment[] = []
  const stops: number[] = []
  const pace = throat.pace * (mood.urgent ? 1.1 : 1)
  let at = 12
  let first = true
  const tokens = text.toLowerCase().match(/[a-z']+|\.\.\.|[.,!?]/g) ?? []
  const pause = (token: string | undefined): boolean => token === undefined || /[.,!?]/.test(token)
  tokens.forEach((token, t) => {
    if (pause(token)) {
      if (first) return
      stops.push(at)
      at += (token === '...' ? 170 : token === ',' ? 60 : 90) / pace
      first = true
      return
    }
    const marks = WORDS.get(token)
    if (!marks) throw new RangeError(`nobody taught us to say "${token}"`)
    const codes = marks.map((mark) => mark.replace('1', ''))
    const sounds = codes.map((code) => SOUNDS[code] as Sound)
    const vowels = sounds.filter((s) => s.vowel).length
    const lastVowel = sounds.findLastIndex((s) => (vowels > 0 ? s.vowel : s.voice > 0.5))
    const ends = pause(tokens[t + 1])
    sounds.forEach((sound, i) => {
      const [before, after] = [sounds[i - 1], sounds[i + 1]]
      const stress = marks[i]?.endsWith('1') === true
      let k = 1
      if (sound.vowel) {
        k = stress ? 1 : 0.82
        if (after && deaf(after)) k *= 0.87
        else if (after && !after.vowel && !after.nose) k *= 1.08
        if (vowels > 1 && i !== lastVowel) k *= 0.88
        if (ends && i === lastVowel) k *= (tokens[t + 1] === ',' ? 1.2 : 1.34) * (mood.tail ?? 1)
        k *= mood.hold ?? 1
      } else {
        if ((before && !before.vowel) || (after && !after.vowel)) k = 0.78
        if (ends && i > lastVowel && !sound.burst) k *= sound.nose ? 1.5 : 1.25
        if (first && sound.voice > 0 && !sound.burst) k *= 1.35
      }
      const shut = sound.burst && first ? 0 : (sound.ms * k) / pace
      const from = at
      const open = from + shut
      const to = open + (sound.burst ? sound.burst[3] / Math.sqrt(pace) : 0)
      // P, T and K let some air go before the voice comes back, unless an S has already used it up.
      const spill = before && deaf(before) && before.burst && codes[i - 2] !== 'S' && codes[i - 1] !== 'CH' && sound.voice > 0.5 ? (stress ? 44 : 24) / pace : 0
      list.push({ sound, code: codes[i] as string, from, to: to + spill * 0.6, open, breath: spill, stress, last: ends && i === lastVowel, first, final: ends && i === sounds.length - 1 })
      at = to + spill * 0.6
      first = false
    })
  })
  return { list, ms: at + 34, stops }
}

/** How long it takes to say this, in whole milliseconds. */
export const howLong = (text: string, throat: Throat, mood: Mood = {}): number => Math.round(Math.ceil(timing(text, throat, mood).ms / STEP_MS) * STEP_MS)

/** One thing that changes while somebody talks, one number for every 2.5 ms. */
class Track {
  readonly row: Float32Array

  constructor(n: number, value = 0) {
    this.row = new Float32Array(n).fill(value)
  }

  at(ms: number): number {
    return Math.min(this.row.length, Math.max(0, Math.round(ms / STEP_MS)))
  }

  flat(from: number, to: number, value: number): void {
    this.row.fill(value, this.at(from), this.at(to))
  }

  line(from: number, to: number, a: number, b: number): void {
    const [i, j] = [this.at(from), this.at(to)]
    for (let k = i; k < j; k++) this.row[k] = a + ((b - a) * (k - i)) / Math.max(1, j - i)
  }

  smooth(ms: number): this {
    const { row } = this
    const half = Math.max(1, Math.round(ms / STEP_MS / 2))
    const from = row.slice()
    const edge = (i: number): number => from[Math.min(row.length - 1, Math.max(0, i))] as number
    let sum = 0
    for (let i = -half; i <= half; i++) sum += edge(i)
    for (let i = 0; i < row.length; i++) {
      row[i] = sum / (2 * half + 1)
      sum += edge(i + half + 1) - edge(i - half)
    }
    return this
  }
}

/** Everything the mouth does. */
interface Score {
  length: number
  f: Track[]
  b: Track[]
  /** the notch that the nose cuts out */
  nose: Track
  voice: Track
  air: Track
  hiss: Track
  hissAt: Track
  hissWidth: Track
  pitch: Track
}

const loud = (db: number): number => 10 ** (db / 20)
const mean = (a: Three, b: Three): Three => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]

/** What the throat looks like at the seam between two sounds. */
function seam(a: Segment | undefined, b: Segment | undefined): Three | null {
  if (!a || !b) return null
  const [start, end] = [a.sound.to ?? a.sound.f, b.sound.f]
  if (a.code === 'HH') return end
  if (b.code === 'HH') return start
  if (a.sound.place && b.sound.place) return end
  if (a.sound.place) return LOCUS[a.sound.place](end)
  if (b.sound.place) return LOCUS[b.sound.place](start)
  return mean(start, end)
}

function write(text: string, throat: Throat, mood: Mood): Score {
  const { list, ms, stops } = timing(text, throat, mood)
  const n = Math.ceil(ms / STEP_MS)
  const track = (value = 0): Track => new Track(n, value)
  const f = [track(500), track(1500), track(2500)]
  const b = [track(80), track(120), track(200)]
  const [nose, voice, air, hiss, hissAt, hissWidth, pitch] = [track(270), track(), track(), track(), track(4000), track(2000), track()]
  const slide = (a: Segment, c: Segment): number => {
    const place = a.sound.place ?? c.sound.place
    return (place ? MOVE[place] : 29) / Math.sqrt(throat.pace)
  }

  for (const [k, s] of list.entries()) {
    const [before, after] = [s.first ? undefined : list[k - 1], s.final ? undefined : list[k + 1]]
    // A breath has the shape of whatever comes after it.
    const shape = s.code === 'HH' && after ? after.sound : s.sound
    const [start, end] = [shape.f, s.code === 'HH' ? shape.f : (shape.to ?? shape.f)]
    const [enter, leave] = [seam(before, s) ?? start, seam(s, after) ?? end]
    const length = s.to - s.from
    let [i, o] = [before ? slide(before, s) : 0, after ? slide(s, after) : 0]
    if (!s.sound.vowel) [i, o] = [i * 0.5, o * 0.5]
    const room = (length * 0.92) / Math.max(1, i + o)
    if (room < 1) [i, o] = [i * room, o * room]
    for (const j of [0, 1, 2] as const) {
      const row = f[j] as Track
      const hold = s.from + i + (length - i - o) * (shape.to && s.sound.ms > 150 ? (s.last && mood.tail ? 0.8 : 0.25) : 0)
      row.line(s.from, s.from + i, enter[j], start[j])
      row.flat(s.from + i, hold, start[j])
      row.line(hold, s.to - o, start[j], end[j])
      row.line(s.to - o, s.to, end[j], leave[j])
      ;(b[j] as Track).flat(s.from, s.to, (s.sound.b ?? [90, 110, 180])[j])
      if (k === 0) row.flat(0, s.from, start[j])
      if (s.final) row.flat(s.to, list[k + 1]?.from ?? ms, end[j])
    }

    const level = s.sound.voice * (s.sound.nose ? 0.8 : 1) * (s.sound.vowel && !s.stress ? 0.8 : 1)
    if (s.sound.burst) {
      const [db, hz, width, long] = s.sound.burst
      voice.flat(s.from, s.open, s.first ? 0 : level)
      // A burst at the back of the mouth is tuned by the vowel around it.
      const near = after?.sound.f[1] ?? before?.sound.f[1] ?? hz
      hiss.flat(s.open, s.to, loud(db - (s.final ? 5 : 0)))
      if (long > 30) hiss.line(s.open, s.open + 12, loud(db - 4), loud(db))
      hissAt.flat(s.open - 5, s.to + 5, s.sound.place === 'back' ? Math.min(3000, Math.max(1250, near * 1.08)) : hz)
      hissWidth.flat(s.open - 5, s.to + 5, width)
      if (s.final && deaf(s.sound)) air.line(s.open, s.to + 24, 0.4, 0)
      if (s.sound.voice > 0 && long > 30) voice.flat(s.open, s.to, 0.3)
    } else {
      voice.flat(s.from, s.to, level)
      if (s.breath > 0) {
        voice.flat(s.from, s.from + s.breath, 0)
        air.flat(s.from - 4, s.from + s.breath, 0.85)
      }
      if (s.sound.air) air.flat(s.from, s.to, s.sound.air)
      if (s.sound.hiss) {
        hiss.flat(s.from, s.to, loud(s.sound.hiss[0]))
        hissAt.flat(s.from - 5, s.to + 5, s.sound.hiss[1])
        hissWidth.flat(s.from - 5, s.to + 5, s.sound.hiss[2])
      }
      // An l or an m comes in gently. If it does not, it sounds like a t.
      if (s.first && level > 0) voice.line(s.from, s.from + (s.sound.vowel ? 24 : 46), 0, level)
      if (s.final && level > 0) voice.line(s.to - (mood.note ? 160 : s.sound.vowel ? 55 : 40), s.to + 10, level, 0)
    }
    if (s.sound.nose) nose.flat(s.from, s.to, 450)
    else if (s.sound.vowel) {
      // The nose opens a little early and shuts a little late.
      if (after?.sound.nose) nose.line(s.to - Math.min(70, length * 0.6), s.to, 270, 340)
      if (before?.sound.nose) nose.line(s.from, s.from + Math.min(45, length * 0.4), 340, 270)
    }
  }

  if (mood.note) hum(pitch.row, mood.note)
  else melody(pitch, list, stops, text.trim(), throat, mood)
  voice.smooth(10)
  air.smooth(12)
  hiss.smooth(5)
  const whisper = throat.breath > 0.9
  for (let i = 0; i < n; i++) {
    const v = voice.row[i] as number
    air.row[i] = Math.max(air.row[i] as number, (whisper ? 1.2 : throat.breath) * v)
    // Nobody whispers completely. A trace of voice is what makes the words come across.
    if (whisper) voice.row[i] = 0.3 * v
  }
  for (const row of [...f, ...b]) row.smooth(12)
  return { length: n, f, b, nose: nose.smooth(14), voice, air, hiss, hissAt, hissWidth, pitch: pitch.smooth(40) }
}

/** It falls through the sentence, jumps on what matters, and the last thing decides what kind of sentence it was. */
function melody(pitch: Track, list: readonly Segment[], stops: readonly number[], text: string, throat: Throat, mood: Mood): void {
  const { row } = pitch
  const end = text.at(-1)
  const trailing = text.endsWith('...')
  const lift = mood.urgent ? 1.2 : 1
  for (let i = 0; i < row.length; i++) row[i] = throat.pitch * lift * (1 + throat.sing * 0.11 * (1 - (1.9 * i) / row.length))
  for (const s of list) {
    if (!s.stress && !s.last) continue
    const middle = (s.from + s.to) / 2
    const size = s.stress ? (mood.urgent || end === '!' ? 0.3 : 0.18) : 0.05
    for (let i = pitch.at(middle - 150); i < pitch.at(middle + 170); i++) {
      const t = (i * STEP_MS - middle) / 100
      row[i] = (row[i] as number) * (1 + throat.sing * size * Math.exp(-t * t))
    }
    if (!s.last || stops.some((stop) => stop > s.to + 60 && list.some((later) => later.from > stop))) continue
    for (let i = pitch.at(s.from); i < row.length; i++) {
      const u = Math.min(1, ((i * STEP_MS - s.from) / Math.max(60, s.to - s.from)) * 0.9)
      const bend = end === '?' ? 0.5 * u : trailing ? -0.1 * u : end === '!' ? 0.12 - 0.42 * u : -0.24 * u
      row[i] = (row[i] as number) * (1 + Math.max(0.6, throat.sing) * bend)
    }
  }
}

/** One note, found from just below, and shaking a little once it is safe. */
function hum(row: Float32Array, note: number): void {
  for (let i = 0; i < row.length; i++) {
    const t = i * STEP_MS
    row[i] = note * (1 - 0.03 * Math.exp(-t / 35)) * (1 + 0.009 * Math.min(1, Math.max(0, (t - 180) / 200)) * Math.sin((2 * Math.PI * 5.6 * t) / 1000))
  }
}

/** Says a line. The same line always comes out the same, down to the last sample. */
export function speak(text: string, throat: Throat, mood: Mood = {}): Samples {
  const score = write(text, throat, mood)
  const { size } = throat
  const out = new Float32Array(score.length * STEP)
  const ring = (hz?: number, width?: number): Ring => new Ring(RATE, hz, width)
  const [r1, r2, r3] = [ring(), ring(), ring()]
  const [r4, r5, high, pole] = [ring(3350 * size, 260), ring(4150 * size, 300), ring(5600 * size, 900), ring(270 * size, 100)]
  const [notch, teeth, lips] = [new Notch(RATE), ring(), ring()]
  const noise = hissing()
  let phase = 0
  let even = false
  let tilt = 0
  let nerves = 0
  let still = 0
  for (let k = 0; k < score.length; k++) {
    const at = (t: Track): number => t.row[k] as number
    const [f1, f2, f3] = score.f.map((t) => at(t) * size) as [number, number, number]
    const [b1, b2, b3] = score.b.map(at) as [number, number, number]
    // A throat that lets breath through rings less.
    const open = at(score.air) > at(score.voice) + 0.2 ? 40 : 0
    r1.tune(f1, b1 + open)
    r2.tune(f2, b2 + open * 0.3)
    r3.tune(f3, b3)
    notch.tune(at(score.nose) * size, 100)
    const [hz, width] = [at(score.hissAt) * (0.5 + size / 2), at(score.hissWidth)]
    teeth.tune(hz, width)
    lips.tune(hz * 1.04, width * 1.2)
    // Narrow noise is quieter than wide noise. Make a dB mean a dB.
    const fair = 0.42 / Math.sqrt(Math.min(1, width / 5200))
    nerves += (noise() * throat.tremble - nerves) * 0.06
    const step = (at(score.pitch) * (1 + nerves * 3)) / RATE
    const next = Math.min(score.length - 1, k + 1)
    for (let i = 0; i < STEP; i++) {
      const u = i / STEP
      const mix = (t: Track): number => (t.row[k] as number) * (1 - u) + (t.row[next] as number) * u
      phase += step
      if (phase >= 1) {
        phase -= 1
        even = !even
      }
      // The cords open slowly and shut with a snap; the snap is what you hear. It rarely falls exactly
      // on a sample, so it is spread over the two around it. Otherwise high voices sizzle.
      const p = phase / 0.62
      const late = (phase - 0.62) / step
      const pulse = p < 1 ? 2 * p - 3 * p * p : late >= 0 && late < 1 ? -(1 - late) * 0.5 : 0
      tilt += (pulse * (even ? 1 - throat.rasp : 1) - tilt) * 0.6
      const breeze = noise() * 0.3 * (p < 1 ? 1 : 0.55)
      const x = tilt * mix(score.voice) + breeze * mix(score.air)
      const s = lips.next(teeth.next(noise()))
      still += 0.02 * (s - still)
      out[k * STEP + i] = r1.next(r2.next(r3.next(r4.next(r5.next(high.next(notch.next(pole.next(x)))))))) + (s - still) * fair * mix(score.hiss)
    }
  }
  return level(out, throat.breath > 0.9 ? 0.15 : 0.17)
}

/**
 * The same throat, one note, for exactly as long as the chord lasts.
 * @param what gets longer: every vowel, or only the last one
 */
export function sing(text: string, throat: Throat, note: number, ms: number, what: 'hold' | 'tail' = 'hold'): Samples {
  const short = timing(text, throat, {}).ms
  const long = timing(text, throat, { [what]: 2 }).ms
  // Even the nervous ones hold a note, as long as they are not alone.
  return speak(text, { ...throat, tremble: 0, rasp: throat.rasp / 2 }, { note, [what]: Math.max(0.6, 1 + (ms - short) / (long - short)) })
}

/** Breathes in, louder and louder, and stops just before the first word. */
export function breathe({ size }: Throat, ms: number): Samples {
  const noise = hissing(77)
  const throat = [new Ring(RATE, 640 * size, 260), new Ring(RATE, 1700 * size, 320), new Ring(RATE, 3300 * size, 800)] as const
  return level(sample(RATE, ms, (t) => {
    const x = noise() * ((t * 1000) / ms) ** 1.5
    return throat[0].next(x) * 0.8 + throat[1].next(x) * 1.3 + throat[2].next(x)
  }), 0.07)
}

/** Everybody equally loud, nobody clipped. */
function level(out: Samples, rms: number): Samples {
  let sum = 0
  let count = 0
  for (const y of out) if (Math.abs(y) > 1e-3) {
    sum += y * y
    count++
  }
  const gain = rms / Math.sqrt(sum / Math.max(1, count) || 1)
  const fade = Math.round(RATE * 0.004)
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh((out[i] as number) * gain * 1.15) * Math.min(1, i / fade, (out.length - 1 - i) / fade)
  return out
}
