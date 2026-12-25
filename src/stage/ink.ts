/**
 * Ink on paper: flat colour, a brush that never holds still, coarse dots for shade.
 * Nothing here is a picture file. Every line is drawn again seven times a second with a slightly
 * different hand, the way animators let a drawing breathe.
 */
import { Print } from './cel.ts'

export type Pt = readonly [x: number, y: number]
/** A point the curve passes through. With a third entry it is a corner. */
export type Node = readonly [x: number, y: number, corner?: 1]
export type Line = Pt[]

export const INK = '#17120f'
export const PAPER = '#fffdf6'

export const BOIL_HZ = 7
/** Which of the three drawings is on the table right now. */
export const boil = (ms: number): number => Math.floor((ms / 1000) * BOIL_HZ) % 3

/** One handful of random numbers, thrown once. Asking the sine for a new one every time took half of the frame. */
const GRAIN = 4096
const THROWN = Float32Array.from({ length: GRAIN }, (_, i) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
})
const hash = (n: number): number => THROWN[Math.floor(n * 7.31) & (GRAIN - 1)] as number

/** Smooth noise in [-1, 1]. */
export function wobble(t: number, seed: number): number {
  const i = Math.floor(t)
  const f = t - i
  const u = f * f * (3 - 2 * f)
  const at = i + (Math.imul(Math.floor(seed * 64), 0x9e3779b1) >>> 20)
  return ((THROWN[at & (GRAIN - 1)] as number) * (1 - u) + (THROWN[(at + 1) & (GRAIN - 1)] as number) * u) * 2 - 1
}

/** Runs a smooth curve through the nodes, sharp where a node says so, as a chain of short steps. */
export function curve(nodes: readonly Node[], closed: boolean, step = 7): Line {
  const n = nodes.length
  if (n < 2) return nodes.map(([x, y]) => [x, y])
  const at = (i: number): Node => nodes[((i % n) + n) % n] as Node
  const out: Line = []
  const spans = closed ? n : n - 1
  for (let i = 0; i < spans; i++) {
    const b = at(i)
    const c = at(i + 1)
    const a = b[2] || (!closed && i === 0) ? b : at(i - 1)
    const d = c[2] || (!closed && i === n - 2) ? c : at(i + 2)
    const steps = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step))
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      const h1 = 2 * t ** 3 - 3 * t ** 2 + 1
      const h2 = t ** 3 - 2 * t ** 2 + t
      const h3 = -2 * t ** 3 + 3 * t ** 2
      const h4 = t ** 3 - t ** 2
      const m = 0.5
      out.push([
        h1 * b[0] + h2 * m * (c[0] - a[0]) + h3 * c[0] + h4 * m * (d[0] - b[0]),
        h1 * b[1] + h2 * m * (c[1] - a[1]) + h3 * c[1] + h4 * m * (d[1] - b[1]),
      ])
    }
  }
  if (!closed) out.push([at(n - 1)[0], at(n - 1)[1]])
  return out
}

export function trace(ctx: CanvasRenderingContext2D, line: Line, closed = true): void {
  ctx.beginPath()
  line.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
  if (closed) ctx.closePath()
}

export function fill(ctx: CanvasRenderingContext2D, line: Line, colour: string): void {
  trace(ctx, line)
  ctx.fillStyle = colour
  ctx.fill()
}

/**
 * A brush stroke: a ribbon around the line whose width wanders and whose edge is a little rough.
 * `seed` picks the hand, `take` picks which of its three drawings.
 */
export function brush(ctx: CanvasRenderingContext2D, line: Line, width: number, seed: number, take = 0, closed = true, colour = INK): void {
  const n = line.length
  if (n < 2) return
  const left: Line = []
  const right: Line = []
  const hand = seed * 13 + take * 101
  let run = 0
  for (let i = 0; i < n; i++) {
    const p = line[i] as Pt
    const a = closed ? (line[(i - 1 + n) % n] as Pt) : (line[Math.max(0, i - 1)] as Pt)
    const b = closed ? (line[(i + 1) % n] as Pt) : (line[Math.min(n - 1, i + 1)] as Pt)
    let tx = b[0] - a[0]
    let ty = b[1] - a[1]
    const len = Math.hypot(tx, ty) || 1
    tx /= len
    ty /= len
    if (i > 0) run += Math.hypot(p[0] - (line[i - 1] as Pt)[0], p[1] - (line[i - 1] as Pt)[1])
    // An open stroke starts and ends thin, like a brush being put down and lifted.
    const ends = closed ? 1 : Math.min(1, 0.55 + 0.45 * Math.min(i, n - 1 - i) * (9 / width))
    const half = (width / 2) * (1 + 0.2 * wobble(run / 46, hand)) * ends
    const drift = 0.075 * width * wobble(run / 70, hand + 5)
    const roughL = 0.05 * width * wobble(run / 4.5, hand + 9)
    const roughR = 0.05 * width * wobble(run / 4.5, hand + 17)
    left.push([p[0] - ty * (half + drift + roughL), p[1] + tx * (half + drift + roughL)])
    right.push([p[0] + ty * (half - drift + roughR), p[1] - tx * (half - drift + roughR)])
  }
  ctx.beginPath()
  left.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
  if (closed) ctx.closePath()
  // Out along one edge, back along the other. For a ring the second edge runs the other way round, which keeps the hole.
  right.reverse().forEach(([x, y], i) => (i === 0 && closed ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
  ctx.closePath()
  ctx.fillStyle = colour
  ctx.fill('nonzero')
}

export const circle = (x: number, y: number, rx: number, ry = rx, tilt = 0, points = 22): Line =>
  Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2
    const px = Math.cos(a) * rx
    const py = Math.sin(a) * ry
    return [x + px * Math.cos(tilt) - py * Math.sin(tilt), y + px * Math.sin(tilt) + py * Math.cos(tilt)]
  })

export interface Sheet {
  readonly canvas: OffscreenCanvas
  readonly size: number
}

/** Shade the way a cheap printer does it: dots on a slant that shrink until they are gone. */
export function halftone(size: number, pitch: number, colour: string, reach = 0.75): Sheet {
  const print = new Print(size, size)
  return { size, get canvas() { return print.of('', (ctx) => dots(ctx, size, pitch, colour, reach)) } }
}

function dots(ctx: CanvasRenderingContext2D, size: number, pitch: number, colour: string, reach: number): void {
  ctx.fillStyle = colour
  const s = Math.SQRT1_2 * pitch
  for (let i = -size / s; i < (2 * size) / s; i++) {
    for (let j = -size / s; j < (2 * size) / s; j++) {
      const x = (i + j) * s
      const y = (j - i) * s
      if (x < -pitch || y < -pitch || x > size + pitch || y > size + pitch) continue
      // darkest in the lower left corner
      const d = Math.hypot(x / size, (size - y) / size) / reach
      const r = pitch * 0.62 * Math.sqrt(Math.max(0, 1 - d))
      if (r < 0.7) continue
      const h = hash(i * 7.7 + j * 3.1)
      ctx.beginPath()
      ctx.ellipse(x + h - 0.5, y + hash(i + j * 9.3) - 0.5, r * (0.92 + 0.16 * h), r * (1.06 - 0.12 * h), h * 3, 0, 7)
      ctx.fill()
    }
  }
}
