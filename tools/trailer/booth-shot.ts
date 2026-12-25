import type { Name } from '../../src/sim/cast.ts'
import { FACE } from '../../src/stage/bubble.ts'
import { ART } from '../../src/stage/cast-art.ts'
import { boil, brush, curve, fill, halftone, INK, type Line, PAPER, type Sheet, trace } from '../../src/stage/ink.ts'
import { type Arm, drawKeyboard, note } from './props.ts'
import type { Cut, Shot, Tape } from './reel.ts'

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
}

interface Reels {
  stage: HTMLVideoElement
  wall: HTMLVideoElement
}

let reels: Promise<Reels> | undefined
let loaded: Reels | undefined

/** Both recordings, ready to be looked at. */
export function open(): Promise<Reels> {
  const film = (name: string): Promise<HTMLVideoElement> =>
    new Promise((ok, no) => {
      const video = document.createElement('video')
      video.muted = true
      video.preload = 'auto'
      video.onloadeddata = () => ok(video)
      video.onerror = () => no(new Error(`cannot play ${name}.mp4 — has live.ts been run?`))
      video.src = `${LIVE}/${name}.mp4`
    })
  return (reels ??= Promise.all([film('stage'), film('wall')]).then(([stage, wall]) => (loaded = { stage, wall })))
}

export const seek = (video: HTMLVideoElement, t: number): Promise<void> =>
  Math.abs(video.currentTime - t) < 0.001
    ? Promise.resolve()
    : new Promise((ok) => {
        video.addEventListener('seeked', () => ok(), { once: true })
        video.currentTime = t
      })

const sheets = new Map<string, Sheet>()
const dots = (colour: string): Sheet => {
  let s = sheets.get(colour)
  if (!s) sheets.set(colour, (s = halftone(1100, 30, colour, 1.02)))
  return s
}

const TABLE = { x: 44, y: 192, w: 768, h: 432 }
const WALL = { x: 860, y: 48, w: 1016, h: 571.5 }

/**
 * The two windows of the booth, filmed by the browser while they ran, side by side as they hang there.
 * `plan` says which moment of the recording belongs to which moment of the shot; in between it runs as fast as it has to.
 */
export class Live implements Shot {
  readonly tapes: readonly Tape[]
  readonly #from: number
  readonly #plan: readonly (readonly [shot: number, live: number])[]
  readonly #log: Log
  #now = 0

  constructor(cut: Cut, plan: readonly (readonly [number, number])[], log: Log) {
    this.#from = cut.from
    this.#plan = plan
    this.#log = log
    this.tapes = plan.flatMap(([shot, live], i) => {
      const next = plan[i + 1]
      return next && Math.abs(next[1] - live - (next[0] - shot)) < 1 ? [{ url: `${LIVE}/stage.m4a`, at: cut.from + shot, from: live, ms: next[0] - shot }] : []
    })
  }

  #live(t: number): number {
    const plan = this.#plan
    const i = Math.min(plan.length - 2, Math.max(0, plan.findLastIndex(([shot]) => shot <= t)))
    const [a, b] = [plan[i], plan[i + 1]] as [readonly [number, number], readonly [number, number]]
    return b[0] === a[0] ? b[1] : a[1] + ((t - a[0]) * (b[1] - a[1])) / (b[0] - a[0])
  }

  tick(now: number): void {
    this.#now = now - this.#from
  }

  async ready(): Promise<void> {
    const { stage, wall } = await open()
    const t = this.#live(this.#now)
    await Promise.all([seek(stage, t / 1000), seek(wall, Math.max(0, t - this.#log.wall) / 1000)])
  }

  draw(ctx: CanvasRenderingContext2D, now: number): void {
    const take = boil(now)
    ctx.fillStyle = '#2257f0'
    ctx.fillRect(0, 0, 1920, 1080)
    ctx.save()
    ctx.globalAlpha = 0.9
    ctx.drawImage(dots('#1a35a8').canvas, 0, 0, 1920, 1080)
    ctx.restore()
    if (!loaded) return
    const { stage, wall } = loaded
    const log = this.#log
    const t = this.#live(this.#now)
    screen(ctx, wall, WALL, 3, take)
    screen(ctx, stage, TABLE, 9, take)
    sticker(ctx, 'the wall behind you', WALL.x + 40, WALL.y + WALL.h + 34, 0.012, 12, take)
    sticker(ctx, 'the table', TABLE.x + 40, TABLE.y + TABLE.h + 34, -0.014, 17, take)
    const seconds = Math.max(0, Math.floor((t - (log.keys[0]?.at ?? 0)) / 1000))
    sticker(ctx, `${seconds} s`, TABLE.x + TABLE.w - 150, TABLE.y + TABLE.h + 34, 0.02, 21, take, '#ffcf0f')
    note(ctx, 'Filmed in Chrome with the network off.', 1562, 726)
    note(ctx, 'The fingers are a script.', 1562, 764)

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
      return { id: `key:${key}`, label: LABEL[key] ?? key, colour: ART[who].colour, here: Math.min(1, Math.max(0, here)), down: since === undefined ? 0 : Math.min(1, (t - since) / 50), from: [(ORDER.indexOf(key) - 2) * 3, 6.4] }
    })
    drawKeyboard(ctx, 1292, 812, 36, arms, take)
  }
}

/** One of the recordings in a frame, the way it hangs there. */
export function screen(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, { x, y, w, h }: typeof TABLE, seed: number, take: number): void {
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
  ctx.drawImage(video, x, y, w, h)
  brush(ctx, edge, 9, seed, take)
  ctx.restore()
}

/** from left to right on the keyboard */
const ORDER = ['KeyA', 'KeyQ', 'Space', 'KeyP', 'Enter']
export const LABEL: Readonly<Record<string, string>> = { KeyA: 'A', KeyQ: 'Q', Space: 'SPACE', KeyP: 'P', Enter: 'ENTER' }

export function sticker(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, tilt: number, seed: number, take: number, colour = PAPER): void {
  ctx.save()
  ctx.font = `38px ${FACE}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const w = ctx.measureText(text).width
  ctx.translate(x, y)
  ctx.rotate(tilt)
  const edge: Line = curve([[-22, -30, 1], [w / 2, -33], [w + 22, -30, 1], [w + 26, 0], [w + 22, 30, 1], [w / 2, 33], [-22, 30, 1], [-26, 0]], true, 10)
  fill(ctx, edge, colour)
  brush(ctx, edge, 8, seed, take)
  ctx.fillStyle = INK
  ctx.fillText(text, 0, 3)
  ctx.restore()
}
