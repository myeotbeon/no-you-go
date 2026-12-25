import { drawBubble, drawWords } from '../../src/stage/bubble.ts'
import { AT_REST, drawMate, type Pose } from '../../src/stage/cast-art.ts'
import { boil, wobble } from '../../src/stage/ink.ts'
import { KEY } from './key.ts'
import type { Line } from './reel.ts'

const ease = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
/** Between two sentences this close together it stays where it is. */
const PAUSE = 1500
const COMES = 240
const GOES = 420

interface Visit {
  from: number
  to: number
  lines: Line[]
}

export function visits(lines: readonly Line[]): Visit[] {
  const out: Visit[] = []
  for (const line of lines) {
    const last = out.at(-1)
    if (last && line.at - last.to < PAUSE && last.lines[0]?.corner.side === line.corner.side) {
      last.lines.push(line)
      last.to = line.at + line.ms
    } else out.push({ from: line.at, to: line.at + line.ms, lines: [line] })
  }
  return out
}

/** The button looks in from one of the lower corners and says what is going on, on a sheet of paper as wide as it needs. */
export function drawNarrator(ctx: CanvasRenderingContext2D, now: number, all: readonly Visit[]): void {
  const visit = all.find((v) => now > v.from - COMES && now < v.to + GOES)
  if (!visit) return
  const take = boil(now)
  const up = ease((now - visit.from + COMES) / COMES) * (1 - ease((now - visit.to - 160) / (GOES - 160)))
  const line = visit.lines.findLast((l) => now >= l.at - 60) ?? (visit.lines[0] as Line)
  const talking = now >= line.at && now < line.at + line.ms
  const blink = now % 2700 < 120
  const pose: Pose = { ...AT_REST, open: talking ? 0.42 + 0.5 * Math.abs(wobble(now / 74, 5)) : 0, mouth: 'smile', look: [0.7, -0.35], lid: blink ? 1 : talking ? -0.6 : 0, hop: 10 * Math.max(0, 1 - (now - line.at) / 200) }
  const { side, room } = line.corner
  /** On the right everything is the other way round, except the letters. */
  const way = side === 'left' ? 1 : -1
  const x = side === 'left' ? 176 : 1920 - 176
  const y = 1084 + 330 * (1 - up)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(way, 1)
  const [mx, my] = drawMate(ctx, KEY, pose, 77, take, 0.92)
  ctx.restore()
  const long = line.text.length
  const width = Math.min(room, Math.max(420, 210 + long * 25))
  const tall = width >= room && long > 40 ? 204 : 172
  const pop = Math.min(1, 0.86 + (now - line.at + 60) / 900)
  const left = side === 'left' ? 352 : 1920 - 352 - width
  const bottom = 1040
  const near = side === 'left' ? left : left + width
  ctx.save()
  ctx.translate(near, bottom + 330 * (1 - up))
  ctx.scale(pop, pop)
  ctx.translate(-near, -bottom)
  drawBubble(ctx, { left, right: left + width, top: bottom - tall, bottom, tail: [x + way * (mx + 46), 1084 + my + 4], tailOut: -120 * way, weight: 11 }, 31, take)
  drawWords(ctx, { text: line.text, said: Math.max(0, Math.min(1, (now - line.at) / line.ms)), max: 76 }, left + width / 2, bottom - tall / 2, width * 0.86, tall * 0.74, 9, take)
  ctx.restore()
}
