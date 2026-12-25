import { Ledger } from '../../src/kernel/ledger.ts'
import { rng } from '../../src/kernel/rng.ts'
import type { Moment } from '../../src/sim/channel.ts'
import { textOf } from '../../src/sim/script.ts'
import { Book, isEntry } from '../../src/show/book.ts'
import { Show } from '../../src/show/show.ts'
import { lengths } from '../../src/sound/lines.ts'
import { Speaker } from '../../src/sound/speaker.ts'
import { Stage } from '../../src/stage/stage.ts'
import { Bot, KEYS } from '../bot.ts'
import { base64, pieces } from '../wav.ts'

/** A whole session as sound, faster than it takes to listen to it. ?people=1&seconds=100&seed=tape */
const q = new URLSearchParams(location.search)
const num = (key: string, or: number): number => Number(q.get(key) ?? or)
const seconds = num('seconds', 100)
const seeds = rng(q.get('seed') ?? 'tape')
const ctx = new OfflineAudioContext(2, seconds * 48_000, 48_000)
const speaker = new Speaker(ctx, (at) => at / 1000)
const stage = new Stage()
const log: { at: number; kind: string; seat?: number; text?: string; scene: string }[] = []
let now = 0
const book = new Book(await Ledger.open('tape', isEntry, undefined))
const show: Show = new Show({
  stage, book, lengths: lengths(), seed: () => String(seeds.next()),
  ears: {
    hear: (m: Moment, channel, who) => {
      log.push({ at: Math.round(m.at), kind: m.kind, scene: show.scene.name, ...('seat' in m && m.seat !== null ? { seat: m.seat } : {}), ...('call' in m ? { text: textOf(m.call.line) } : {}) })
      speaker.hear(m, channel, who)
    },
    cue: (cue, at, height) => {
      log.push({ at: Math.round(at), kind: `cue ${cue}`, scene: '' })
      speaker.cue(cue, at, height)
    },
    sing: (seat, at) => {
      log.push({ at: Math.round(at), kind: 'sing', seat, scene: show.scene.name })
      speaker.sing(seat, at)
    },
    rest: (seat, at) => {
      log.push({ at: Math.round(at), kind: 'rest', seat, scene: show.scene.name })
      speaker.rest(seat, at)
    },
    silence: (at) => speaker.silence(at),
    volume: (level, at) => speaker.volume(level, at),
  },
}, now)
const bots = KEYS.slice(0, num('people', 1)).map((key, i) => new Bot(key, { lag: num('lag', 260) + i * 90, rude: num('rude', 0) }))
let started = q.has('casting')
if (started) {
  // Everybody says three lines, one after the other, through their own headset.
  const { NAMES } = await import('../../src/sim/cast.ts')
  let at = 200
  for (const i of [3, 8, 1]) for (const who of NAMES) {
    const line = `${who}-p${i}`
    const ms = lengths()[line] as number
    const call = { id: 0, seat: 2, wave: 0, urgent: false, line, ms, dealtAt: 0, dueAt: 0 }
    const say = (m: Moment): void => speaker.hear(m, show.scene.channel, (seat) => (seat === 2 ? who : undefined))
    speaker.volume(1, 0)
    say({ kind: 'talk', at, seat: 2, call })
    log.push({ at, kind: 'talk', seat: 2, text: textOf(line), scene: who }, { at: at + ms, kind: 'said', seat: 2, text: textOf(line), scene: who })
    at += ms + 450
  }
  now = Infinity
}
for (let step = 0; now < Infinity && step < 60 * seconds; step++) {
  now += 1000 / 60
  if (!started && now >= num('at', 9000)) {
    started = true
    bots[0]?.start(show, now)
  }
  if (started) for (const bot of bots) bot.act(show, stage, now)
  show.tick(now)
  speaker.tend()
}
const began = performance.now()
const tape = await ctx.startRendering()
console.log(`rendered ${seconds} s in ${((performance.now() - began) / 1000).toFixed(1)} s`)
declare const save: (name: string, base64: string) => Promise<void>
for (const piece of pieces(tape)) await save('pcm', piece)
await save('log', base64(new TextEncoder().encode(JSON.stringify(log))))
document.title = 'ready'
