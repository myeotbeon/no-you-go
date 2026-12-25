import { Ledger } from '../../src/kernel/ledger.ts'
import { rng } from '../../src/kernel/rng.ts'
import { DEAF } from '../../src/show/booth.ts'
import { Book, isEntry } from '../../src/show/book.ts'
import { Show } from '../../src/show/show.ts'
import { lengths } from '../../src/sound/lines.ts'
import { setFace } from '../../src/stage/bubble.ts'
import { Stage } from '../../src/stage/stage.ts'
import face from '../../src/stage/caprasimo.woff2?inline'
import { Bot, KEYS } from '../bot.ts'
import { cost } from './cost.ts'

/**
 * Any moment of any session, without waiting for it.
 * ?people=1&at=2000 presses at two seconds; &scene=play&t=14 stops 14 seconds into that scene; &until=cross stops at the first such moment after t.
 * &plus=20 goes on for another 20 seconds. &sheet=2.5 prints nine pictures on one page, two and a half seconds apart.
 */
const q = new URLSearchParams(location.search)
const num = (key: string, or: number): number => Number(q.get(key) ?? or)
document.fonts.add(await new FontFace('Caprasimo', `url(${face})`).load())
setFace('Caprasimo')
const ctx = (document.getElementById('c') as HTMLCanvasElement).getContext('2d', { alpha: false, willReadFrequently: false }) as CanvasRenderingContext2D
const seeds = rng(q.get('seed') ?? 'film')
const stage = new Stage()
const book = new Book(await Ledger.open('film', isEntry, undefined))
for (let i = 0; i < num('squads', 0); i++) book.add({ build: 'film', name: 'x', height: 4 + 4 * seeds.next(), people: num('people', 1), box: 5, clashes: 1, unheard: 0, worst: null, politest: null, lost: [], take: { seed: 'x', seats: [], presses: [] } })
let now = 0
const kinds: { kind: string; at: number }[] = []
const show = new Show({ stage, book, lengths: lengths(), seed: () => String(seeds.next()), home: q.get('home') ?? undefined, ears: { ...DEAF, hear: (m) => void kinds.push(m) } }, now)
const bots = KEYS.slice(0, num('people', 1)).map((key, i) => new Bot(key, { lag: num('lag', 260) + i * 90, rude: num('rude', 0) }))
const start = num('at', 2000)
const want = q.get('scene') ?? 'title'
const until = q.get('until')
let since = 0
let scene = ''
let started = false
for (let step = 0; step < 60 * 200; step++) {
  now += 1000 / 60
  if (!started && now >= start && bots.length > 0) {
    started = true
    bots[0]?.start(show, now)
  }
  if (started) for (const bot of bots) bot.act(show, stage, now)
  kinds.length = 0
  show.tick(now)
  if (show.scene.name !== scene) {
    scene = show.scene.name
    since = now
  }
  if (scene !== want || now - since < num('t', 1) * 1000) continue
  if (!until || kinds.some((m) => m.kind === until)) break
}
const goOn = (seconds: number): void => {
  for (const end = now + seconds * 1000; now < end;) {
    now += 1000 / 60
    if (started) for (const bot of bots) bot.act(show, stage, now)
    show.tick(now)
    // The figures are only painted again every few pictures, so the last few have to be drawn as well.
    if (end - now < 200) show.draw(ctx, now)
  }
}
goOn(num('plus', 0))
if (q.has('sheet')) {
  const page = new OffscreenCanvas(1920, 1080)
  const on = page.getContext('2d') as OffscreenCanvasRenderingContext2D
  for (let i = 0; i < 9; i++) {
    show.draw(ctx, now)
    const [x, y] = [(i % 3) * 640, Math.floor(i / 3) * 360]
    on.drawImage(ctx.canvas, x, y, 640, 360)
    on.fillStyle = '#000'
    on.fillRect(x, y, 96, 20)
    on.fillStyle = '#fff'
    on.font = '15px monospace'
    on.fillText(`${((now - start) / 1000).toFixed(1)} s`, x + 5, y + 15)
    goOn(num('sheet', 2.5))
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(page, 0, 0)
} else show.draw(ctx, now)
if (q.has('bench')) {
  console.log(`bench ${want}: ${cost(ctx, () => {
    show.tick((now += 1000 / 60))
    show.draw(ctx, now)
  })}`)
}
document.title = 'ready'
