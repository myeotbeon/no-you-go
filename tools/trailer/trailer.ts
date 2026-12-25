import { Ledger } from '../../src/kernel/ledger.ts'
import { DEAF } from '../../src/show/booth.ts'
import { Book, isEntry } from '../../src/show/book.ts'
import { setFace } from '../../src/stage/bubble.ts'
import face from '../../src/stage/caprasimo.woff2?inline'
import { day } from '../day.ts'
import { base64, pieces } from '../wav.ts'
import { drawStrips, LIVE, type Log } from './booth-shot.ts'
import './key.ts'
import { lengths } from '../../src/sound/lines.ts'
import { drawNarrator, visits } from './narrator.ts'
import { Reel, type Shot } from './reel.ts'
import { write } from './script.ts'
import type { Desk } from './shots.ts'
import { record } from './sound.ts'

/**
 * The film about the game, drawn by the game.
 * ?t=12.5 is one frame, ?sheet=10&step=1 is nine of them from ten seconds on, one second apart, ?sound is all of it to listen to,
 * and ?film&fps=30&from=0&to=20 hands over every single frame. render.mjs asks for those.
 * &home=https://... is where the code on the result screen leads to.
 */
const q = new URLSearchParams(location.search)
const FRAME = 1000 / 60
document.fonts.add(await new FontFace('Caprasimo', `url(${face})`).load())
setFace('Caprasimo')
const canvas = document.getElementById('c') as HTMLCanvasElement
const ctx = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D
const { book, later } = await day(24, 'film day')
const nobody = new Book(await Ledger.open('nobody', isEntry, undefined))

// The narrator's lines get their length when they are written down, so the script is read once before anybody asks how long a line is.
const known: Record<string, number> = {}
const live = await fetch(`${LIVE}/live.json`).then((r): Promise<Log> => r.json()).catch(() => undefined)
const desk: Desk = { get lengths() { return Object.assign(known, lengths()) }, ears: () => DEAF, book, live, home: q.get('home') || 'https://no-you-go.example/' }
const reel = new Reel()
write(reel, desk, nobody)
const said = visits(reel.lines)
const { strips } = reel

let shot: Shot | undefined
let cut = reel.cuts[0]
let now = 0
function to(t: number): void {
  const next = reel.cuts.findLast((c) => c.from <= t) ?? reel.cuts[0]
  if (!shot || next !== cut || t < now) {
    cut = next
    // Nobody plays two rounds in the same millisecond, and the wall counts on that.
    later(90_000)
    shot = cut?.make(cut)
    now = cut?.from ?? 0
  }
  while (now < t - 0.01) shot?.tick((now = Math.min(t, now + FRAME)))
}
async function draw(pen: CanvasRenderingContext2D): Promise<void> {
  await shot?.ready?.()
  shot?.draw(pen, now)
  drawStrips(pen, now, strips)
  drawNarrator(pen, now, said)
}

/** The figures are only painted again every few pictures, so a single picture needs a few before it. */
async function still(t: number): Promise<void> {
  for (const back of [6, 5, 4, 3, 2, 1, 0]) {
    to(Math.max(reel.cuts.findLast((c) => c.from <= t)?.from ?? 0, t - back * FRAME))
    await draw(ctx)
  }
}

declare const save: (name: string, base64: string) => Promise<void>

console.log(`bench ${(reel.end / 1000).toFixed(1)} s: ${reel.cuts.map((c) => (c.from / 1000).toFixed(1)).join(' ')}`)
if (q.has('sheet')) {
  const page = new OffscreenCanvas(1920, 1080)
  const on = page.getContext('2d') as OffscreenCanvasRenderingContext2D
  for (let i = 0; i < 9; i++) {
    const t = Number(q.get('sheet')) * 1000 + i * Number(q.get('step') ?? 1) * 1000
    await still(t)
    const [x, y] = [(i % 3) * 640, Math.floor(i / 3) * 360]
    on.drawImage(canvas, x, y, 640, 360)
    on.fillStyle = '#000'
    on.fillRect(x, y, 70, 20)
    on.fillStyle = '#fff'
    on.font = '15px monospace'
    on.fillText(`${(t / 1000).toFixed(1)} s`, x + 5, y + 15)
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(page, 0, 0)
} else if (q.has('sound')) {
  const tape = await record(reel, desk)
  for (const piece of pieces(tape)) await save('pcm', piece)
  await save('script', base64(new TextEncoder().encode(JSON.stringify({ cuts: reel.cuts.map(({ from, to, stops }) => ({ from, to, stops })), lines: reel.lines }))))
} else if (q.has('film')) {
  const fps = Number(q.get('fps') ?? 30)
  const scale = Number(q.get('scale') ?? 1)
  canvas.width = 1920 * scale
  canvas.height = 1080 * scale
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  const [first, last] = [Math.round(Number(q.get('from') ?? 0) * fps), Math.min(Math.floor((reel.end / 1000) * fps), Math.round(Number(q.get('to') ?? 1e9) * fps))]
  for (let i = first; i < last; i++) {
    to((i * 1000) / fps)
    await draw(ctx)
    const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b as Blob), 'image/jpeg', 0.96))
    await save('frame', base64(new Uint8Array(await blob.arrayBuffer())))
  }
} else await still(Number(q.get('t') ?? 1) * 1000)
document.title = 'ready'
