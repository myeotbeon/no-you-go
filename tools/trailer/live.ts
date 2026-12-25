import { execFileSync } from 'node:child_process'
import { closeSync, openSync, writeFileSync, writeSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { Ledger } from '../../src/kernel/ledger.ts'
import { type Rng, rng } from '../../src/kernel/rng.ts'
import { type Button, DEAF } from '../../src/show/booth.ts'
import { Book, isEntry } from '../../src/show/book.ts'
import { Show } from '../../src/show/show.ts'
import { lengths } from '../../src/sound/lines.ts'
import { Stage } from '../../src/stage/stage.ts'
import { openBooth, wait } from '../booth.ts'
import { Bot, KEYS } from '../bot.ts'

/**
 * node tools/trailer/live.ts <folder> [seed] [people] [plan] — the built file in two real windows, in real time, with the network switched off,
 * and both of them recorded by the browser while they run. The keys are pressed by a script: the one thing in there that is not real is the fingers.
 * Needs ffmpeg: set FFMPEG when it is not on the path. With "plan" at the end it only says what is going to happen, and what becomes of it if the fingers are a little late.
 */
const [folder = '.', seed = 'live 18', many = '5', only = ''] = process.argv.slice(2)
const FRAME = 1000 / 60
/** So long has the title been up when the first of them holds a key, ms. The others sit down one after the other. */
const EMPTY = 6400
const APART = 620
/** So long do they look at what they got. Then three others take their places. */
const READ = 8000
const NEXT = [0, 2, 3]

/** What the dice of both windows show, one throw after the other. */
const thrown = ((r) => Array.from({ length: 60 }, () => Array.from({ length: 6 }, () => Math.floor(256 * r.next()))))(rng(seed))
const hex = (bytes: readonly number[]): string => bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('')

interface Press { at: number; key: string; down: boolean }
interface Squad { from: number; height: number; who: Record<string, string> }
/** all times in ms since the first key */
interface Plan { keys: Press[]; squads: Squad[]; scenes: { at: number; name: string }[]; over: number }

/** The booth as it is going to be. The same seed asks the same things of the same people, as long as it has been asked as often: so here, too, there is a title, a demo, and the title for the second time. */
async function rehearsal(): Promise<{ stage: Stage; book: Book; seed: () => string }> {
  let n = 0
  return { stage: new Stage(), book: new Book(await Ledger.open('plan', isEntry, null)), seed: () => hex(thrown[n++] as number[]) }
}

/** Plays it all in advance, to find out which key has to go down when. */
async function plan(): Promise<Plan> {
  let start = Infinity
  const { stage, book, seed: deal } = await rehearsal()
  const keys: Press[] = []
  class Watched extends Show {
    override press(...[button, at]: Parameters<Show['press']>): void {
      keys.push({ at: at - start, key: button.id.slice(4), down: true })
      super.press(button, at)
    }
    override release(id: string, at: number): void {
      keys.push({ at: at - start, key: id.slice(4), down: false })
      super.release(id, at)
    }
  }
  const show = new Watched({ stage, ears: DEAF, lengths: lengths(), book, seed: deal }, 0)
  const visitors = (which: readonly number[], of: string): Bot[] => which.map((k, i) => new Bot(KEYS[k] as Button, { lag: 260 + 60 * i, rude: 0.25, stubborn: [300, 1300] }, of))
  const sitting = (from: number): Squad => ({ from, height: book.today.at(-1)?.height ?? 0, who: Object.fromEntries(stage.chairs.flatMap((chair) => (chair?.person ? [[KEYS.find((k) => k.label === chair.key)?.id.slice(4), chair.who]] : []))) })
  const first = visitors([...KEYS.keys()].slice(0, Number(many)), seed)
  const second = visitors(NEXT, `${seed}, the next ones`)
  const squads: Squad[] = []
  const scenes: Plan['scenes'] = []
  let over = Infinity
  let joined = 0
  let scene = ''
  for (let now = FRAME; now < over + READ + 7500; now += FRAME) {
    const { name } = show.scene
    if (name !== scene) {
      scene = name
      if (name === 'title' && now > 5000) start = now + EMPTY
      if (start < Infinity) scenes.push({ at: now - start, name })
      if (name === 'join') joined = now
      if (name === 'result') {
        over = now
        squads.push(sitting(0))
      }
    }
    if (now >= start && now < start + FRAME) first[0]?.start(show, now)
    if (now >= over + READ && now < over + READ + FRAME) second[0]?.start(show, now)
    // Whoever is still holding a key when it is over lets go. Then they read.
    const here = over === Infinity || now < over + 1000 ? first : name === 'result' ? [] : second
    if (now >= start) for (const [i, bot] of here.entries()) if (name !== 'join' || now >= joined + i * APART) bot.act(show, stage, now)
    show.tick(now)
  }
  squads.push(sitting(over + READ - start))
  return { keys, squads, scenes, over: over - start }
}

/** A busy computer presses every key a few milliseconds late. How high does the same squad get then? */
async function late({ keys, over }: Plan, by: number, r: Rng): Promise<number> {
  const { stage, book, seed: deal } = await rehearsal()
  const show = new Show({ stage, ears: DEAF, lengths: lengths(), book, seed: deal }, 0)
  const waiting = keys.map((key) => ({ ...key, at: key.at + r.between(0, by) })).sort((x, y) => x.at - y.at)
  let start = Infinity
  let { name } = show.scene
  for (let now = FRAME; now < Math.min(start, 60_000) + over + 5000; now += FRAME) {
    if (start === Infinity && name === 'demo' && show.scene.name === 'title') start = now + EMPTY
    ;({ name } = show.scene)
    while (waiting[0] && start + waiting[0].at <= now) {
      const { at, key, down } = waiting.shift() as Press
      const button = KEYS.find(({ id }) => id === `key:${key}`) as Button
      if (down) show.press(button, start + at)
      else show.release(button.id, start + at)
    }
    show.tick(now)
  }
  return book.today[0]?.height ?? 0
}

const script = await plan()
const { keys, squads, scenes, over } = script
if (only === 'plan') {
  const r = rng('fingers')
  const heights: number[] = []
  for (let i = 0; i < 12; i++) heights.push(await late(script, i < 6 ? 12 : 30, r))
  console.log(`${seed}: over after ${(over / 1000).toFixed(1)} s, the next ones sit down at ${((squads[1]?.from ?? 0) / 1000).toFixed(1)} s. ${squads[0]?.height.toFixed(1)} ${Object.values(squads[0]?.who ?? {}).join(' ')}, with late fingers ${heights.map((height) => height.toFixed(1)).join(' ')}`)
  process.exit(0)
}
const { browser, stage, wall, problems } = await openBooth(`
  // The stage tells the second screen which scene it is in, so anybody who listens in knows, too.
  new BroadcastChannel('no-you-go').onmessage = ({ data }) => {
    if (data.kind !== 'state') return
    if (data.state.scene === 'title' && window.scene === 'demo') window.titleAt = performance.timeOrigin + performance.now()
    window.scene = data.state.scene
  }
  const thrown = ${JSON.stringify(thrown)}
  crypto.getRandomValues = (bytes) => (bytes.set(thrown.shift()), bytes)
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode && !(this.context instanceof OfflineAudioContext)) {
      window.sound = this.context
      window.tape ??= new MediaStreamAudioDestinationNode(this.context)
      connect.call(this, window.tape)
    }
    return connect.call(this, to, ...rest)
  }
  window.roll = async () => {
    // As long as the sound is asleep the recorder waits for it, and keeps every picture in memory meanwhile.
    await window.sound?.resume()
    const stream = document.querySelector('canvas').captureStream(30)
    for (const track of window.tape?.stream.getAudioTracks() ?? []) stream.addTrack(track)
    const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp8,opus'].find((t) => MediaRecorder.isTypeSupported(t))
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 10_000_000 })
    const parts = []
    recorder.ondataavailable = (e) => parts.push(e.data)
    // Its first picture is from now. The event that says so comes more than a second later.
    const started = performance.timeOrigin + performance.now()
    recorder.start(1000)
    window.cut = () => new Promise((ok) => {
      recorder.onstop = () => ok(parts.length)
      recorder.stop()
    })
    // One second of film at a time: all of it at once is more than a tab is allowed to hold.
    window.part = async (i) => {
      const bytes = new Uint8Array(await parts[i].arrayBuffer())
      let s = ''
      for (let k = 0; k < bytes.length; k += 8190) s += String.fromCharCode(...bytes.subarray(k, k + 8190))
      parts[i] = null
      return btoa(s)
    }
    return { type, started }
  }
`)
const roll = (page: Page): Promise<{ type: string; started: number }> => page.evaluate('window.roll()') as Promise<{ type: string; started: number }>
await stage.waitForFunction('window.titleAt', undefined, { polling: 'raf', timeout: 60_000 })
const [a, b] = await Promise.all([roll(stage), roll(wall)])
const titleAt = (await stage.evaluate('window.titleAt')) as number
console.log(a.type, `| began ${(a.started - titleAt).toFixed(0)} and ${(b.started - titleAt).toFixed(0)} ms after the title came up`)
const zero = titleAt + EMPTY - Date.now() + performance.now()
for (const { at, key, down } of keys) {
  // An alarm clock is up to 16 ms late here. That is enough for another round.
  const left = zero + at - performance.now()
  if (left > 24) await wait(left - 20)
  while (performance.now() < zero + at) await new Promise(setImmediate)
  void (down ? stage.keyboard.down(key) : stage.keyboard.up(key))
}
await wait(1500)
const save = async (page: Page, name: string): Promise<void> => {
  const file = openSync(`${folder}/${name}.${a.type.includes('mp4') ? 'mp4' : 'webm'}`, 'w')
  const parts = (await page.evaluate('window.cut()')) as number
  for (let i = 0; i < parts; i++) writeSync(file, Buffer.from((await page.evaluate(`window.part(${i})`)) as string, 'base64'))
  closeSync(file)
}
await Promise.all([save(stage, 'raw_stage'), save(wall, 'raw_wall')])
// Milliseconds since the stage began to record, for every key.
const began = zero - performance.now() + Date.now() - a.started
writeFileSync(`${folder}/live.json`, JSON.stringify({ wall: b.started - a.started, over: Math.round(over + began), scenes: scenes.map((s) => ({ ...s, at: Math.round(s.at + began) })), squads: squads.map((s, i) => ({ ...s, from: i && Math.round(s.from + began) })), keys: keys.map((k) => ({ ...k, at: Math.round(k.at + began) })) }))
await browser.close()
// The film asks for one picture after the other, so there has to be a whole one every few frames.
const ffmpeg = (...args: string[]): Buffer => execFileSync(process.env.FFMPEG ?? 'ffmpeg', ['-y', '-loglevel', 'error', ...args])
for (const name of ['stage', 'wall']) ffmpeg('-i', `${folder}/raw_${name}.mp4`, '-an', '-fps_mode', 'passthrough', '-vf', 'scale=1600:900:flags=lanczos', '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-g', '10', '-pix_fmt', 'yuv420p', `${folder}/${name}.mp4`)
ffmpeg('-i', `${folder}/raw_stage.mp4`, '-vn', '-c:a', 'copy', `${folder}/stage.m4a`)
console.log(problems.size ? [...problems].join('\n') : 'no problems', '|', keys.length, 'key events')
