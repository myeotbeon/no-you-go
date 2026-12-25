import type { Ears } from '../../src/show/booth.ts'
import { rng } from '../../src/kernel/rng.ts'
import { NAMES } from '../../src/sim/cast.ts'
import { LINES } from '../../src/sim/script.ts'
import { RATE, speak, THROATS } from '../../src/sound/mouth.ts'
import { HEADSETS, Speaker } from '../../src/sound/speaker.ts'
import { KEY } from './key.ts'
import type { Cut, Reel } from './reel.ts'
import type { Desk } from './shots.ts'

export const HZ = 48_000
const FRAME = 1000 / 60
/** how loud the rest of the hall is */
const HALL = 0.045

/** The sound of the whole film, made by the loudspeaker of the booth in one go. Every shot has a speaker of its own. */
export async function record(reel: Reel, desk: Desk): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil((reel.end / 1000) * HZ), HZ)
  let cut: Cut | undefined
  desk.ears = (when: (own: number) => number, _, zero = 0): Ears => {
    const from = cut?.from ?? 0
    const speaker = new Speaker(ctx, (own) => Math.max(from, when(own)) / 1000)
    speaker.volume(1, 0)
    // While the narrator explains, the others are quiet. That is the whole point of the game.
    for (const { at } of cut?.stops ?? []) {
      const own = zero + (cut?.inside(at) ?? 0)
      speaker.volume(0, own)
      speaker.volume(1, own + 0.01)
    }
    const last = zero + (cut?.inside(cut.to) ?? 0) - 30
    speaker.volume(0, last)
    return speaker
  }
  for (cut of reel.cuts) {
    const shot = cut.make(cut)
    for (let now = cut.from; now < cut.to; now += FRAME) shot.tick(now)
    for (const { url, at, from, ms } of shot.tapes ?? []) {
      const buffer = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
      const level = new GainNode(ctx, { gain: 0 })
      level.gain.setValueAtTime(0, at / 1000)
      level.gain.linearRampToValueAtTime(1, at / 1000 + 0.03)
      level.gain.setValueAtTime(1, (at + ms) / 1000 - 0.12)
      level.gain.linearRampToValueAtTime(0, (at + ms) / 1000)
      // Nobody talks over the narrator, and a recording does not either.
      const behind = new GainNode(ctx)
      for (const line of cut.lines) {
        behind.gain.setTargetAtTime(0.16, Math.max(0, line.at / 1000 - 0.1), 0.04)
        behind.gain.setTargetAtTime(1, (line.at + line.ms) / 1000 + 0.05, 0.09)
      }
      const source = new AudioBufferSourceNode(ctx, { buffer })
      source.connect(level).connect(behind).connect(ctx.destination)
      source.start(at / 1000, from / 1000, ms / 1000)
    }
  }
  hall(ctx, reel.end / 1000)
  narrate(ctx, reel)
  return ctx.startRendering()
}

/** The rest of the hall: all of them at once, too far away to be understood. Without it every pause sounds as if something had come unplugged. */
function hall(ctx: OfflineAudioContext, end: number): void {
  const r = rng('the hall')
  const door = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 480, Q: 0.2 })
  const level = new GainNode(ctx, { gain: HALL })
  door.connect(level).connect(ctx.destination)
  level.gain.setValueAtTime(HALL, end - 1.8)
  level.gain.linearRampToValueAtTime(0, end - 0.1)
  const voices = Array.from({ length: 60 }, () => {
    const who = r.pick(NAMES)
    const samples = speak(r.pick(LINES[who].plain), THROATS[who], {})
    const buffer = ctx.createBuffer(1, samples.length, RATE)
    buffer.copyToChannel(samples, 0)
    return buffer
  })
  for (let t = 0; t < end; t += r.between(0.04, 0.16)) {
    const source = new AudioBufferSourceNode(ctx, { buffer: r.pick(voices), playbackRate: r.between(0.82, 1.08) })
    source.connect(new StereoPannerNode(ctx, { pan: r.between(-1, 1) })).connect(door)
    source.start(t)
  }
}

/** The narrator does not sit at the table all the time. Then it has a microphone of its own. */
function narrate(ctx: OfflineAudioContext, reel: Reel): void {
  const { below, above } = HEADSETS[KEY]
  const desk = new DynamicsCompressorNode(ctx, { threshold: -20, ratio: 3, attack: 0.004, release: 0.14 })
  const input = new BiquadFilterNode(ctx, { type: 'highpass', frequency: below })
  input.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: above })).connect(desk).connect(new GainNode(ctx, { gain: 0.62 })).connect(ctx.destination)
  for (const { text, at, mood } of reel.lines) {
    const samples = speak(text, THROATS[KEY], mood)
    const buffer = ctx.createBuffer(1, samples.length, RATE)
    buffer.copyToChannel(samples, 0)
    const source = new AudioBufferSourceNode(ctx, { buffer })
    source.connect(input)
    source.start(at / 1000)
  }
}
