import { FACE, RED } from '../stage/bubble.ts'
import { ART, AT_REST, drawMate } from '../stage/cast-art.ts'
import { Print } from '../stage/cel.ts'
import { fill, INK, type Line, PAPER, trace, wobble } from '../stage/ink.ts'
import { drawKey } from '../stage/stage.ts'
import type { Minute } from './minute.ts'
import type { Modules } from './qr.ts'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

const FAINT = '#75674c'

/** Where things are on a chart of this size. */
export function plan({ x, y, w, h }: Box, { ms, seats }: Minute): { row: number; top: number; left: number; at(t: number): number; when(x: number): number } {
  const top = y + h * 0.09
  const row = (y + h - top) / seats.length
  const left = x + row * 2.5
  const wide = x + w - left
  return { row, top, left, at: (t) => left + (wide * t) / ms, when: (px) => Math.min(ms, Math.max(0, ((px - left) / wide) * ms)) }
}

/** One line for everybody who was on the channel. Black is where two of them met. */
export function drawChart(ctx: CanvasRenderingContext2D, minute: Minute, box: Box, take: number): void {
  const { seats, voices, chord, noise, clouds, end, ms } = minute
  const { row, top, left, at } = plan(box, minute)
  const bottom = box.y + box.h
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `${Math.min(30, box.h * 0.075)}px ${FACE}`
  clouds.forEach((from, i) => {
    const to = clouds[i + 1] ?? end
    ctx.fillStyle = '#17120f12'
    if (i % 2 === 0) ctx.fillRect(at(from), top, at(to) - at(from), bottom - top)
    ctx.fillStyle = FAINT
    ctx.fillText(String(i + 1), (at(from) + at(to)) / 2, (box.y + top) / 2)
  })
  if (chord.length > 0) drawNote(ctx, (at(Math.min(...chord.map(({ from }) => from))) + at(ms)) / 2, (box.y + top) / 2, (top - box.y) * 0.76)
  // Where they met, from the first to the last of them.
  for (const { from, to } of noise) {
    const rows = voices.filter((v) => v.from < to && v.to > from).map(({ seat }) => seat)
    ctx.fillStyle = `${RED}55`
    ctx.fillRect(at(from), top + row * (Math.min(...rows) + 0.5), Math.max(2, at(to) - at(from)), row * (Math.max(...rows) - Math.min(...rows)))
  }
  seats.forEach(({ who, person, key = '' }, seat) => {
    const floor = top + row * (seat + 1)
    ctx.fillStyle = '#17120f66'
    ctx.fillRect(left, floor - row / 2 - 1, box.x + box.w - left, 2)
    const { height, scale } = ART[who]
    ctx.save()
    ctx.translate(box.x + row * 0.55, floor - 2)
    drawMate(ctx, who, AT_REST, seat, take, (row * (who === 'hush' ? 0.7 : 0.86)) / (Math.max(230, height) * 1.12 * scale))
    ctx.restore()
    if (!person) return
    ctx.save()
    ctx.translate(box.x + row * 1.74, floor - row / 2)
    ctx.scale(row / 62, row / 62)
    drawKey(ctx, 0, 0, key.length > 2 ? 66 : 46, 37, key, false, seat, take, Math.min(23, 74 / Math.max(1, key.length)))
    ctx.restore()
  })
  const line = Math.min(4.5, Math.max(2, row * 0.055))
  // However often somebody has tapped on the last chord, they were in it. A dozen little bars would only look like noise.
  const sung = seats.flatMap((_, seat) => {
    const mine = chord.filter((span) => span.seat === seat)
    return mine.length > 0 ? [{ seat, from: Math.min(...mine.map(({ from }) => from)), to: Math.max(...mine.map(({ to }) => to)) }] : []
  })
  for (const { seat, from, to } of [...voices, ...sung]) {
    const y = top + row * (seat + 0.5)
    const half = row * 0.31
    ctx.beginPath()
    ctx.roundRect(at(from), y - half, Math.max(line * 2, at(to) - at(from)), half * 2, row * 0.12)
    ctx.fillStyle = ART[(seats[seat] as Minute['seats'][number]).who].colour
    ctx.fill()
    ctx.lineWidth = line
    ctx.strokeStyle = INK
    ctx.stroke()
    if (from < end) for (const both of noise) {
      const [a, b] = [at(Math.max(from, both.from)), at(Math.min(to, both.to))]
      if (b > a) fill(ctx, scratch(a, Math.max(b, a + line), y, half, take), INK)
    }
  }
  ctx.textAlign = 'left'
}

/** Two quavers: that column was not talking. */
function drawNote(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const [w, h] = [size * 0.44, size * 0.4]
  ctx.fillStyle = ctx.strokeStyle = FAINT
  ctx.lineWidth = size * 0.1
  ctx.lineCap = 'round'
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(x + side * w - size * 0.12, y + h, size * 0.19, size * 0.14, -0.35, 0, 7)
    ctx.fill()
    trace(ctx, [[x + side * w, y + h], [x + side * w, y - h - side * size * 0.06]], false)
    ctx.stroke()
  }
  ctx.lineWidth = size * 0.2
  trace(ctx, [[x - w, y - h + size * 0.06], [x + w, y - h - size * 0.06]], false)
  ctx.stroke()
}

/** Two voices at once. */
function scratch(a: number, b: number, y: number, half: number, take: number): Line {
  const teeth = Math.max(2, Math.round((b - a) / (half * 0.55)))
  const edge = (side: 1 | -1): Line => Array.from({ length: teeth + 1 }, (_, i) => [a + ((b - a) * i) / teeth, y + side * half * (i % 2 === 0 ? 0.75 : 1.35 + 0.25 * wobble(a + i * 1.7 + take * 5, side + 3))])
  return [...edge(-1), ...edge(1).reverse()]
}

/** Now is here. */
export function drawNow(ctx: CanvasRenderingContext2D, minute: Minute, box: Box, t: number): void {
  const { top, at } = plan(box, minute)
  const x = at(t)
  const line: Line = [[x, top - 6], [x, box.y + box.h + 6]]
  ctx.lineCap = 'round'
  for (const [width, colour] of [[12, PAPER], [5, INK]] as const) {
    ctx.lineWidth = width
    ctx.strokeStyle = colour
    trace(ctx, line, false)
    ctx.stroke()
  }
}

const prints = new WeakMap<Modules, Print>()

/** Only the code: a camera needs four blank modules around it, and those are the caller's paper. */
export function drawCode(ctx: CanvasRenderingContext2D, code: Modules, x: number, y: number, size: number): void {
  // Larger than it is going to be, and then made smaller: so all of them are equally wide, and only their edges are soft.
  const unit = code.length < 80 ? 8 : 4
  const side = code.length * unit
  const print = prints.get(code) ?? new Print(side, side, true)
  prints.set(code, print)
  const sheet = print.of('', (pen) => {
    pen.fillStyle = PAPER
    pen.fillRect(0, 0, side, side)
    pen.fillStyle = INK
    code.forEach((row, v) => row.forEach((dark, u) => dark && pen.fillRect(u * unit, v * unit, unit, unit)))
  })
  ctx.drawImage(sheet, x, y, size, size)
}
