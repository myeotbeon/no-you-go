import { brush, curve, fill, halftone, INK, type Line, type Node, PAPER, type Pt, type Sheet, trace, wobble } from './ink.ts'

export const RED = '#f5331f'
/** Set once at start-up, after the font has loaded. */
export let FACE = 'sans-serif'
export const setFace = (family: string): void => {
  FACE = family
  layouts.clear()
}

export interface Span {
  left: number
  right: number
  top: number
  bottom: number
}

export interface BubbleLook extends Span {
  /** the mouth the words come out of; none for a bubble that has already been heard */
  tail?: Pt | undefined
  /** how far to the left of the mouth the tail comes down; without it the tail goes straight there */
  tailOut?: number
  /** every other mouth that says the same thing at the same time */
  chorus?: readonly Pt[]
  /** 0 to 1: how badly this side is crushed against another bubble */
  crushL?: number
  crushR?: number
  /** both sides of one clash share a number, so that their edges fit together */
  tearL?: number
  tearR?: number
  urgent?: boolean
  weight?: number
}

let facet: Sheet | undefined

/** The outline of a speech bubble, squashed flat wherever it meets another one. */
export function outline(b: BubbleLook, seed: number, take: number): Line {
  const cx = (b.left + b.right) / 2
  const cy = (b.top + b.bottom) / 2
  const crushL = b.crushL ?? 0
  const crushR = b.crushR ?? 0
  const a = (b.right - b.left) / 2
  const h = (b.bottom - b.top) / 2
  const nodes: Node[] = []
  const points = b.urgent ? 2 * Math.round((a + h) / 21) : 26
  for (let i = 0; i < points; i++) {
    const t = (i / points) * Math.PI * 2
    const c = Math.cos(t)
    const s = Math.sin(t)
    const crush = c > 0 ? crushR : crushL
    let k = 1 + 0.012 * wobble(i * 0.4, seed + take * 9)
    // A shout has teeth, except where somebody else's bubble is in the way.
    if (b.urgent) k *= 1 + (i % 2 === 0 ? 0.045 : -0.075) * (1 - crush * Math.min(1, Math.max(0, Math.abs(c) * 2.4 - 1)))
    const x = cx + a * (1 + 0.2 * crush) * Math.sign(c) * Math.abs(c) ** 0.82 * k
    const y = cy + h * Math.sign(s) * Math.abs(s) ** 0.86 * k
    nodes.push(b.urgent ? [x, y, 1] : [x, y])
  }
  return curve(nodes, true, 9)
}

/** Where two bubbles meet, both end in the same torn line. */
const tooth = (i: number, seed: number, take: number): number => (i % 2 === 0 ? 1 : -1) * (23 + 9 * wobble(i * 1.7, seed + take))
const TEETH = 9

function squash(line: Line, side: 1 | -1, wall: number, amount: number, tear: number, take: number): { line: Line; teeth: Line } {
  const beyond = (p: Pt): boolean => (p[0] - wall) * side > 0
  const n = line.length
  const start = line.findIndex((p, i) => beyond(p) && !beyond(line[(i - 1 + n) % n] as Pt))
  if (start < 0 || amount <= 0) return { line, teeth: [] }
  const run: Pt[] = []
  for (let i = 0; i < n && beyond(line[(start + i) % n] as Pt); i++) run.push(line[(start + i) % n] as Pt)
  const from = (run[0] as Pt)[1]
  const to = (run.at(-1) as Pt)[1]
  const down = from < to
  const teeth: Line = Array.from({ length: TEETH }, (_, k) => {
    const i = down ? k : TEETH - 1 - k
    const edge = i === 0 || i === TEETH - 1 ? 0.35 : 1
    return [wall + tooth(i, tear, take) * amount * edge - side * 3, from + (to - from) * (k / (TEETH - 1))]
  })
  const keep: Line = []
  for (let i = run.length; i < n; i++) keep.push(line[(start + i) % n] as Pt)
  return { line: [...keep, ...teeth], teeth }
}

export function drawBubble(ctx: CanvasRenderingContext2D, b: BubbleLook, seed: number, take: number): void {
  facet ??= halftone(300, 11, '#8d8577', 1.25)
  const weight = b.weight ?? 11
  let line = outline(b, seed, take)
  const sides: { teeth: Line; side: 1 | -1 }[] = []
  if (b.crushR) {
    const r = squash(line, 1, b.right, b.crushR, b.tearR ?? seed, take)
    line = r.line
    if (r.teeth.length > 0) sides.push({ teeth: r.teeth, side: 1 })
  }
  if (b.crushL) {
    const l = squash(line, -1, b.left, b.crushL, b.tearL ?? seed, take)
    line = l.line
    if (l.teeth.length > 0) sides.push({ teeth: l.teeth, side: -1 })
  }

  const tails = [...(b.tail ? [b.tail] : []), ...(b.chorus ?? [])].map(([mx, my]): Line => {
    // Down beside the head and in to the corner of the mouth: a tail that crosses the eyes hides the only acting there is.
    const cx = Math.max(b.left + (b.crushL ? 54 : 92), Math.min(b.right - 78, mx - (b.tailOut ?? 0)))
    const y = b.bottom - (b.bottom - b.top) * 0.28
    const drop = my - y
    // From high up it comes straight down, and only turns below the eyes.
    const [inner, outer] = [Math.max(drop * 0.66, drop - 88), Math.max(drop * 0.85, drop - 34)]
    return b.tailOut
      ? curve([[cx - 25, y - 6, 1], [cx - 17, y + drop * 0.45], [cx + 4, y + outer], [mx, my, 1], [cx + 33, y + inner], [cx + 21, y + drop * 0.3], [cx + 26, y - 8, 1]] satisfies Node[], false, 8)
      : curve([[cx - 30, y - 6, 1], [(cx - 24 + mx * 2) / 3 - 4, (y + my * 2) / 3], [mx, my, 1], [(cx + 34 + mx * 2) / 3 + 8, (y + my * 2) / 3 - 6], [cx + 34, y - 8, 1]] satisfies Node[], false, 8)
  })

  // plates that missed: yellow, blue and red peep out around the black
  for (const [dx, dy, c] of [[4, 3, '#ffce00'], [-4, 2.5, '#1f5bff'], [2, -4, RED]] as const) {
    ctx.save()
    ctx.translate(dx, dy)
    ctx.strokeStyle = c
    ctx.lineWidth = weight * 0.9
    ctx.lineJoin = 'round'
    trace(ctx, line)
    ctx.stroke()
    ctx.restore()
  }
  for (const tail of tails) brush(ctx, tail, weight * 1.9, seed + 2, take, false, INK)
  fill(ctx, line, PAPER)
  brush(ctx, line, weight, seed, take)
  for (const tail of tails) {
    fill(ctx, tail, PAPER)
    ctx.save()
    ctx.beginPath()
    ctx.rect(b.left - 40, b.top, b.right - b.left + 80, b.bottom - b.top - weight * 0.2)
    trace(ctx, line)
    ctx.clip()
    fill(ctx, tail.map(([x, y], i) => (i === 0 || i === tail.length - 1 ? [x, y - 14] : [x, y])), PAPER)
    ctx.restore()
  }

  // where the paper gives way: folds running back from the tear
  for (const { teeth, side } of sides) {
    for (let i = 0; i < teeth.length - 1; i++) {
      const [x, y] = teeth[i] as Pt
      const [nx, ny] = teeth[i + 1] as Pt
      const middle = (i + 0.5 - (teeth.length - 1) / 2) / teeth.length
      const reach = (i % 2 === 0 ? 118 : 74) + 26 * wobble(i * 2.3, seed + 21 + take)
      const tip: Pt = [(x + nx) / 2 - side * reach, (y + ny) / 2 + middle * 60]
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(nx, ny)
      ctx.lineTo(tip[0], tip[1])
      ctx.closePath()
      ctx.clip()
      if (i % 2 === 0) ctx.drawImage((facet as Sheet).canvas, Math.min(x, nx, tip[0]) - 40, Math.max(y, ny) - 210, 300, 230)
      ctx.restore()
      brush(ctx, [i % 2 === 0 ? [nx, ny] : [x, y], [(x + nx + 2 * tip[0]) / 4, (y + ny + 2 * tip[1]) / 4 + 3], tip], weight * 0.5, seed + 40 + i, take, false)
    }
    const jag: Line = teeth.flatMap((p, i): Pt[] => (i === 0 ? [p] : [[((teeth[i - 1] as Pt)[0] + p[0]) / 2, ((teeth[i - 1] as Pt)[1] + p[1]) / 2], p]))
    brush(ctx, jag, weight, seed + 60, take, false)
  }
}

/** Short fat strokes around the place where it hurts. */
export function drawImpact(ctx: CanvasRenderingContext2D, x: number, top: number, bottom: number, punch: number, seed: number, take: number): void {
  for (const [y, dir] of [[top, -1], [bottom, 1]] as const) {
    for (let i = -2; i <= 2; i++) {
      const a = dir * (Math.PI / 2) + i * 0.38 * dir
      const near = 16 + 6 * Math.abs(i) + 14 * punch
      const far = near + (i % 2 === 0 ? 62 : 44) * (0.6 + 0.6 * punch) + 6 * wobble(i, seed + take)
      const c = Math.cos(a)
      const s = Math.sin(a)
      const px = -s
      const py = c
      const w = 8.5
      ctx.beginPath()
      ctx.moveTo(x + c * near + px * w * 0.45, y + s * near + py * w * 0.45)
      ctx.lineTo(x + c * far + px * w, y + s * far + py * w)
      ctx.lineTo(x + c * far - px * w, y + s * far - py * w)
      ctx.lineTo(x + c * near - px * w * 0.45, y + s * near - py * w * 0.45)
      ctx.closePath()
      ctx.lineJoin = 'round'
      ctx.lineWidth = 9
      ctx.strokeStyle = PAPER
      ctx.stroke()
      ctx.fillStyle = INK
      ctx.fill()
    }
  }
}

interface Layout {
  size: number
  lines: { text: string; width: number; from: number }[]
}
const layouts = new Map<string, Layout>()

/** As much on every line as there is room for. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): Layout['lines'] {
  const lines: Layout['lines'] = []
  let line = ''
  let from = 0
  let at = 0
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > width) {
      lines.push({ text: line, width: ctx.measureText(line).width, from })
      from = at
      line = word
    } else line = next
    at += word.length + 1
  }
  return [...lines, { text: line, width: ctx.measureText(line).width, from }]
}

/** The biggest type that fits, in as few lines as look good. Cached: measuring text sixty times a second is not free. */
export function layout(ctx: CanvasRenderingContext2D, text: string, width: number, height: number, max: number): Layout {
  const key = `${text}|${Math.round(width / 8)}|${Math.round(height / 8)}|${max}`
  const known = layouts.get(key)
  if (known) return known
  let best: Layout = { size: 12, lines: [{ text, width, from: 0 }] }
  for (let size = max; size >= 14; size -= 2) {
    ctx.font = `${size}px ${FACE}`
    const lines = wrap(ctx, text, width)
    best = { size, lines }
    if (lines.length * size * 1.02 <= height && lines.every((l) => l.width <= width)) break
  }
  // One word alone on the last line looks like a mistake: narrower, for as long as that does not take another line.
  for (let less = width * 0.95; best.lines.length > 1; less *= 0.95) {
    const lines = wrap(ctx, text, less)
    if (lines.length > best.lines.length || lines.some((l) => l.width > less)) break
    best = { size: best.size, lines }
  }
  if (layouts.size > 600) layouts.clear()
  layouts.set(key, best)
  return best
}

export interface Words {
  text: string
  /** how much of it has been said, 0 to 1; undefined prints all of it solid */
  said?: number | undefined
  /** another voice on the same channel: its letters get into ours */
  noise?: string | undefined
  colour?: string
  pale?: string
  max?: number
}

export function drawWords(ctx: CanvasRenderingContext2D, w: Words, cx: number, cy: number, width: number, height: number, seed: number, take: number): void {
  const plan = layout(ctx, w.text, width, height, w.max ?? 92)
  ctx.font = `${plan.size}px ${FACE}`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  const step = plan.size * 1.02
  const until = w.said === undefined ? Infinity : w.said * (w.text.length + 0.5)
  plan.lines.forEach((line, row) => {
    let x = cx - line.width / 2
    const y = cy + (row - (plan.lines.length - 1) / 2) * step + plan.size * 0.04
    if (w.noise === undefined) {
      const split = Math.max(0, Math.min(line.text.length, Math.floor(until - line.from)))
      const done = line.text.slice(0, split)
      ctx.fillStyle = w.colour ?? INK
      ctx.fillText(done, x, y)
      if (split < line.text.length) {
        ctx.fillStyle = w.pale ?? '#948b7a'
        ctx.fillText(line.text.slice(split), x + ctx.measureText(done).width, y)
      }
      return
    }
    // Two sentences on one line. Every letter is a coin toss.
    for (let i = 0; i < line.text.length; i++) {
      const own = line.text[i] as string
      const toss = wobble(i * 3.7 + row * 11, seed + take * 5)
      const other = w.noise[(i * 5 + row * 7 + take * 3) % w.noise.length] as string
      const letter = own === ' ' ? ' ' : toss > 0.08 ? other : own
      const advance = ctx.measureText(own).width
      ctx.save()
      ctx.translate(x + advance / 2, y + wobble(i * 2.9, seed + take * 7) * plan.size * 0.2)
      ctx.rotate(wobble(i * 1.9, seed + take * 3 + 4) * 0.34)
      ctx.fillStyle = toss > 0.08 ? '#8d8577' : INK
      ctx.fillText(letter, -ctx.measureText(letter).width / 2, 0)
      ctx.restore()
      x += advance
    }
  })
}

/** A sentence nobody heard. */
export function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, seed: number, take: number): void {
  facet ??= halftone(300, 11, '#8d8577', 1.25)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  const n = 11
  const rim: Pt[] = Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.3 * wobble(i * 2.1, seed + 2)) / n) * Math.PI * 2
    const k = r * (i % 2 === 0 ? 1.06 : 0.9) * (1 + 0.08 * wobble(i * 1.3, seed))
    return [Math.cos(a) * k, Math.sin(a) * k]
  })
  const edge = curve(rim.map(([px, py]): Node => [px, py, 1]), true, 6)
  fill(ctx, edge, PAPER)
  ctx.save()
  trace(ctx, edge)
  ctx.clip()
  ctx.drawImage(facet.canvas, -r, -r * 0.75, r * 2.1, r * 1.9)
  ctx.restore()
  // two creases that meet, and spokes to the rim: enough for the eye to see folded paper
  const a: Pt = [r * 0.3 * wobble(1.5, seed + 8), -r * 0.28]
  const b: Pt = [r * 0.22, r * 0.3 + r * 0.1 * wobble(2.5, seed)]
  const thin = Math.max(2.6, r * 0.085)
  const crease = (p: Pt, q: Pt, i: number): void => brush(ctx, [p, [(p[0] + q[0]) / 2 + r * 0.06, (p[1] + q[1]) / 2 - r * 0.05], q], thin, seed + i, take, false)
  crease(a, b, 1)
  for (const [from, to] of [[a, 6], [a, 8], [a, 10], [b, 1], [b, 3], [b, 5]] as const) crease(from, [(rim[to] as Pt)[0] * 0.93, (rim[to] as Pt)[1] * 0.93], to)
  brush(ctx, edge, Math.max(3.5, r * 0.16), seed, take)
  ctx.restore()
}
