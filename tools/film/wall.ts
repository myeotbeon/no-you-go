import { Ledger } from '../../src/kernel/ledger.ts'
import { rng } from '../../src/kernel/rng.ts'
import { DEAF } from '../../src/show/booth.ts'
import { Book, isEntry } from '../../src/show/book.ts'
import { Show } from '../../src/show/show.ts'
import { lengths } from '../../src/sound/lines.ts'
import { setFace } from '../../src/stage/bubble.ts'
import face from '../../src/stage/caprasimo.woff2?inline'
import { Stage } from '../../src/stage/stage.ts'
import { look } from '../../src/wall/sight.ts'
import { Wall } from '../../src/wall/wall.ts'
import { Bot, KEYS } from '../bot.ts'
import { day } from '../day.ts'
import { cost } from './cost.ts'

/** The wall after a made-up day: ?squads=20&people=3&t=20 is twenty seconds into a live session, &chord=1.5 a second and a half into the last chord, &after=9 nine seconds after its end, &idle=5 without anybody. */
const q = new URLSearchParams(location.search)
const num = (key: string, or: number): number => Number(q.get(key) ?? or)
document.fonts.add(await new FontFace('Caprasimo', `url(${face})`).load())
setFace('Caprasimo')
const ctx = (document.getElementById('c') as HTMLCanvasElement).getContext('2d', { alpha: false, willReadFrequently: false }) as CanvasRenderingContext2D
const { book } = await day(num('squads', 20), q.get('seed') ?? 'wall')
const voices = lengths()
const r = rng(`${q.get('seed') ?? 'wall'} live`)
const wall = new Wall(voices, new Book(await Ledger.open('nobody', isEntry, undefined)), r)
const stage = new Stage()
const show = new Show({ stage, book, lengths: voices, seed: () => String(r.next()), home: q.get('home') ?? undefined, ears: DEAF }, 0)
let scene = show.scene
let sent = 0
let now = 0
wall.live(true)
wall.state(look(book, scene, 0, stage.chairs))
const bots = q.has('idle') ? [] : KEYS.slice(0, num('people', 3)).map((key, i) => new Bot(key, { lag: 260 + i * 110, rude: num('rude', 0.35), stubborn: [300, 1500] }))
const step = (): void => {
  now += 1000 / 60
  if (now > 2000 && now < 2020) bots[0]?.start(show, now)
  if (now > 2000) for (const bot of bots) bot.act(show, stage, now)
  show.tick(now)
  if (show.scene !== scene) {
    scene = show.scene
    sent = 0
    wall.state(structuredClone(look(book, scene, now, stage.chairs)))
  } else if (scene.live) {
    wall.event([Math.round(now) - scene.live.from, scene.live.take.presses.slice(sent)])
    sent = scene.live.take.presses.length
  }
  wall.tick(now)
}
const until = (done: () => boolean, more: number): void => {
  while (!done()) step()
  for (const from = now; now < from + more * 1000;) step()
}
if (q.has('idle')) until(() => true, num('idle', 5))
else if (q.has('chord')) until(() => stage.chorus !== null, num('chord', 1.5))
else if (q.has('after')) until(() => scene.name === 'result', num('after', 5))
else until(() => scene.name === 'play', num('t', 20))
wall.draw(ctx)
if (q.has('bench')) {
  console.log(`bench wall: ${cost(ctx, () => {
    wall.tick((now += 1000 / 60))
    wall.draw(ctx)
  })}`)
}
document.title = 'ready'
