import type { Name } from '../../src/sim/cast.ts'
import { FACE } from '../../src/stage/bubble.ts'
import { ART } from '../../src/stage/cast-art.ts'
import { boil, brush, curve, fill, INK, type Line, PAPER, trace } from '../../src/stage/ink.ts'
import { type Arm, backdrop, drawKeyboard, note } from './props.ts'
import type { Cut, Shot, Strip, Tape } from './reel.ts'

export const LIVE = '/tools/trailer/live'

/** What live.ts wrote down while the browser filmed itself. All times in ms since the first window began to record. */
export interface Log {
  /** when the second window began */
  wall: number
  /** when the first round was over */
  over: number
  keys: readonly { at: number; key: string; down: boolean }[]
  /** who got which key, from when on */
  squads: readonly { from: number; who: Readonly<Record<string, Name>> }[]
  /** what the booth was doing, and since when */
  scenes: readonly { at: number; name: string }[]
}

interface Reels {
  stage: HTMLVideoElement
  wall: HTMLVideoElement
}

let reels: Promise<Reels> | undefined
let loaded: Reels | undefined

/** One recording, ready to be looked at. */
export const film = (name: string): Promise<HTMLVideoElement> =>
  new Promise((ok, no) => {
    const video = document.createElement('video')
    video.muted = true
    video.preload = 'auto'
    video.onloadeddata = () => ok(video)
    video.onerror = () => no(new Error(`cannot play ${name}.mp4: has it been filmed?`))
    video.src = `${LIVE}/${name}.mp4`
  })

/** Both windows of the booth. */
export function open(): Promise<Reels> {
  return (reels ??= Promise.all([film('stage'), film('wall')]).then(([stage, wall]) => (loaded = { stage, wall })))
}

export const seek = (video: HTMLVideoElement, t: number): Promise<void> =>
  Math.abs(video.currentTime - t) < 0.001
    ? Promise.resolve()
    : new Promise((ok) => {
        video.addEventListener('seeked', () => ok(), { once: true })
        video.currentTime = t
      })

/** where something is, and how large */
type Box = Record<'x' | 'y' | 'w' | 'h', number>

/** First both windows, as they hang there... */
const BOTH = { table: { x: 44, y: 192, w: 768, h: 432 }, wall: { x: 860, y: 48, w: 1016, h: 571.5 }, keys: { x: 1292, y: 812, u: 36, reach: 6.4 } }
/** ...and then the one on the table from close up. */
const NEAR = { table: { x: 44, y: 40, w: 1280, h: 720 }, wall: { x: 1372, y: 56, w: 504, h: 283.5 }, keys: { x: 1392, y: 462, u: 31, reach: 24 } }

const between = <K extends string>(a: Record<K, number>, b: Record<K, number>, k: number): Record<K, number> =>
  Object.fromEntries((Object.keys(a) as K[]).map((key) => [key, a[key] + (b[key] - a[key]) * k])) as Record<K, number>

/** What the recordings of a shot have to show at a moment of it. In between it goes as fast as it has to. */
export type Plan = readonly (readonly [shot: number, live: number])[]

/** Many times faster than it was, one picture after the other would only flicker. So it goes from one moment to the next, and stays there for as long as one needs to see it, ms. */
const GLANCE = 340

export function follow(plan: Plan, t: number): number {
  const i = Math.min(plan.length - 2, Math.max(0, plan.findLastIndex(([shot]) => shot <= t)))
  const [a, b] = [plan[i], plan[i + 1]] as [Plan[number], Plan[number]]
  if (b[0] === a[0]) return b[1]
  const speed = (b[1] - a[1]) / (b[0] - a[0])
  const since = t - a[0]
  return a[1] + speed * (speed > 4 ? since - (since % GLANCE) : since)
}

/** The two windows of the booth, filmed by the browser while they ran. After `near` the camera goes to the table. */
export class Live implements Shot {
  readonly tapes: readonly Tape[]
  readonly #from: number
  readonly #plan: Plan
  readonly #log: Log
  readonly #near: number
  #now = 0

  constructor(cut: Cut, plan: Plan, log: Log, near: number) {
    this.#from = cut.from
    this.#plan = plan
    this.#log = log
    this.#near = near
    this.tapes = plan.flatMap(([shot, live], i) => {
      const next = plan[i + 1]
      return next && Math.abs(next[1] - live - (next[0] - shot)) < 1 ? [{ url: `${LIVE}/stage.m4a`, at: cut.from + shot, from: live, ms: next[0] - shot }] : []
    })
  }

  tick(now: number): void {
    this.#now = now - this.#from
  }

  async ready(): Promise<void> {
    const { stage, wall } = await open()
    const t = follow(this.#plan, this.#now)
    await Promise.all([seek(stage, t / 1000), seek(wall, Math.max(0, t - this.#log.wall) / 1000)])
  }

  draw(ctx: CanvasRenderingContext2D, now: number): void {
    const take = boil(now)
    backdrop(ctx)
    if (!loaded) return
    const { stage, wall } = loaded
    const log = this.#log
    const t = follow(this.#plan, this.#now)
    const closer = Math.min(1, Math.max(0, (this.#now - this.#near) / 420))
    const k = closer * closer * (3 - 2 * closer)
    const [table, back, keys] = [between(BOTH.table, NEAR.table, k), between(BOTH.wall, NEAR.wall, k), between(BOTH.keys, NEAR.keys, k)]
    screen(ctx, wall, back, 3, take)
    screen(ctx, stage, table, 9, take)
    sticker(ctx, 'the wall behind you', back.x + 40, back.y + back.h + 34, 0.012, 12, take)
    // From close up, the narrator stands in that corner.
    sticker(ctx, 'the table', table.x + 40 + 270 * k, table.y + table.h + 34, -0.014, 17, take)
    const seconds = Math.max(0, Math.floor((t - (log.keys[0]?.at ?? 0)) / 1000))
    sticker(ctx, `${seconds} s`, table.x + table.w - 150, table.y + table.h + 34, 0.02, 21, take, '#ffcf0f')
    if (k < 0.02) {
      note(ctx, 'The finished file, filmed in a browser.', 1540, 726)
      note(ctx, 'No network. The fingers are a script.', 1540, 764)
    } else if (k > 0.98) {
      note(ctx, 'The finished file, in a browser.', table.x + 800, table.y + table.h + 34)
      // That one is where the narrator talks.
      if ((this.#now > 12_000 && this.#now < 16_100) || this.#now > 19_800) note(ctx, 'After half an hour of squads: still 60 fps.', table.x + 800, table.y + table.h + 72)
    }

    const held = new Map<string, number>()
    for (const { at, key, down } of log.keys) {
      if (at > t) break
      if (down) held.set(key, at)
      else held.delete(key)
    }
    // One squad reaches for its keys, and before the next one does the hands of the last one are gone.
    const i = Math.max(0, log.squads.findLastIndex(({ from }) => from - 900 <= t))
    const from = i > 0 ? (log.squads[i]?.from ?? 0) - 300 : 0
    const until = (log.squads[i + 1]?.from ?? Infinity) - 1200
    const arms = Object.entries(log.squads[i]?.who ?? {}).map(([key, who]): Arm => {
      const met = log.keys.find((k) => k.key === key && k.at >= from)?.at ?? 0
      const since = held.get(key)
      const here = Math.min((t - met + 260) / 200, (until - t) / 260)
      return { id: `key:${key}`, label: LABEL[key] ?? key, colour: ART[who].colour, here: Math.min(1, Math.max(0, here)), down: since === undefined ? 0 : Math.min(1, (t - since) / 50), from: [(ORDER.indexOf(key) - 2) * 3, keys.reach] }
    })
    drawKeyboard(ctx, keys.x, keys.y, keys.u, arms, take)
  }
}

/** One of the recordings in a frame, the way it hangs there. */
export function screen(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, { x, y, w, h }: Box, seed: number, take: number, part?: Box): void {
  const edge: Line = curve([[x, y, 1], [x + w / 2, y - 2], [x + w, y, 1], [x + w + 2, y + h / 2], [x + w, y + h, 1], [x + w / 2, y + h + 2], [x, y + h, 1], [x - 2, y + h / 2]], true, 14)
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.strokeStyle = PAPER
  ctx.lineWidth = 48
  trace(ctx, edge)
  ctx.stroke()
  ctx.strokeStyle = INK
  ctx.lineWidth = 30
  ctx.stroke()
  fill(ctx, edge, INK)
  if (part) ctx.drawImage(video, part.x, part.y, part.w, part.h, x, y, w, h)
  else ctx.drawImage(video, x, y, w, h)
  brush(ctx, edge, 9, seed, take)
  ctx.restore()
}

/** from left to right on the keyboard */
const ORDER = ['KeyA', 'KeyQ', 'Space', 'KeyP', 'Enter']
export const LABEL: Readonly<Record<string, string>> = { KeyA: 'A', KeyQ: 'Q', Space: 'SPACE', KeyP: 'P', Enter: 'ENTER' }

export function sticker(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, tilt: number, seed: number, take: number, colour = PAPER, size = 1): void {
  ctx.save()
  ctx.font = `38px ${FACE}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const w = ctx.measureText(text).width
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.scale(size, size)
  const edge: Line = curve([[-22, -30, 1], [w / 2, -33], [w + 22, -30, 1], [w + 26, 0], [w + 22, 30, 1], [w / 2, 33], [-22, 30, 1], [-26, 0]], true, 10)
  fill(ctx, edge, colour)
  brush(ctx, edge, 8, seed, take)
  ctx.fillStyle = INK
  ctx.fillText(text, 0, 3)
  ctx.restore()
}

/** What is there to be read and not to be heard. It is slapped onto the picture, and gone again. */
export function drawStrips(ctx: CanvasRenderingContext2D, now: number, strips: readonly Strip[]): void {
  for (const [i, { text, at, ms, x, y, yellow }] of strips.entries()) {
    const since = now - at
    if (since >= 0 && since < ms) sticker(ctx, text, x, y, i % 2 ? 0.008 : -0.008, 40 + i, boil(now), yellow ? '#ffcf0f' : PAPER, 1.24 + 0.22 * Math.max(0, 1 - since / 110))
  }
}
