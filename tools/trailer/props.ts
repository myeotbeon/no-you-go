import { FACE } from '../../src/stage/bubble.ts'
import { HAND } from '../../src/stage/cast-art.ts'
import { brush, curve, fill, halftone, INK, type Line, PAPER, type Pt, type Sheet, trace, wobble } from '../../src/stage/ink.ts'

/** Widths of the keys, row by row, in units of one key. The ones we need have a name. */
const ROWS: readonly (readonly (number | readonly [number, string])[])[] = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
  [1.5, [1, 'key:KeyQ'], 1, 1, 1, 1, 1, 1, 1, 1, [1, 'key:KeyP'], 1, 1, 1.5],
  [1.75, [1, 'key:KeyA'], 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, [2.25, 'key:Enter']],
  [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75],
  [1.25, 1.25, 1.25, [6.25, 'key:Space'], 1.25, 1.25, 1.25, 1.25],
]
const WIDE = 15
const HIGH = 5

export interface Arm {
  /** which key it is on */
  id: string
  label: string
  colour: string
  /** 0 above the key, 1 all the way down */
  down: number
  /** 0 off the screen, 1 on its key */
  here: number
  /** where it comes from, relative to the middle of the keyboard, in keys */
  from: Pt
}

const sheets = new Map<string, Sheet>()
/** Printed dots in one colour, smaller and smaller on their way down. */
export const dots = (colour: string): Sheet => {
  let s = sheets.get(colour)
  if (!s) sheets.set(colour, (s = halftone(1100, 30, colour, 1.02)))
  return s
}

/** The blue wall behind everything that is not the game. */
export function backdrop(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#2257f0'
  ctx.fillRect(0, 0, 1920, 1080)
  ctx.save()
  ctx.globalAlpha = 0.9
  ctx.drawImage(dots('#1a35a8').canvas, 0, 0, 1920, 1080)
  ctx.restore()
}

/** A keyboard seen from above, and everybody who is on it. `u` is the size of one key. */
export function drawKeyboard(ctx: CanvasRenderingContext2D, left: number, top: number, u: number, arms: readonly Arm[], take: number): void {
  const w = WIDE * u
  const h = HIGH * u
  const pad = u * 0.42
  const weight = Math.max(4, u * 0.13)
  // Every node is a corner: a curve through so few points would swing out past the edge.
  const box = (x: number, y: number, bw: number, bh: number, r: number): Line => {
    const k = r * 0.3
    return curve([[x, y + r, 1], [x + k, y + k, 1], [x + r, y, 1], [x + bw - r, y, 1], [x + bw - k, y + k, 1], [x + bw, y + r, 1], [x + bw, y + bh - r, 1], [x + bw - k, y + bh - k, 1], [x + bw - r, y + bh, 1], [x + r, y + bh, 1], [x + k, y + bh - k, 1], [x, y + bh - r, 1]], true, Math.max(7, u / 5))
  }
  ctx.save()
  ctx.lineJoin = 'round'
  const board = box(left - pad, top - pad, w + 2 * pad, h + 2 * pad, u * 0.3)
  ctx.strokeStyle = PAPER
  ctx.lineWidth = weight * 3
  trace(ctx, board)
  ctx.stroke()
  fill(ctx, board, INK)
  const at = new Map<string, Pt>()
  ROWS.forEach((row, r) => {
    let x = left
    row.forEach((key) => {
      const [units, id] = typeof key === 'number' ? [key, undefined] : key
      const arm = arms.find((a) => a.id === id)
      const d = arm ? arm.down * arm.here * u * 0.13 : 0
      const gap = u * 0.07
      const cap = box(x + gap, top + r * u + gap + d, units * u - 2 * gap, u - 2 * gap - u * 0.08, u * 0.16)
      fill(ctx, cap, arm && arm.down > 0.5 && arm.here > 0.9 ? '#ffcf0f' : arm ? PAPER : '#d9cfb8')
      if (arm) {
        ctx.font = `${u * (arm.label.length > 2 ? 0.42 : 0.62)}px ${FACE}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = INK
        // On a wide key there is room for the name and the hand next to each other.
        const wide = units > 2
        ctx.fillText(arm.label, x + units * u * (wide ? 0.36 : 0.5), top + (r + 0.48) * u + d)
        at.set(arm.id, [x + units * u * (wide ? 0.76 : 0.5), top + (r + 0.5) * u])
      }
      x += units * u
    })
  })
  // Whoever reaches furthest lies on top.
  for (const [i, arm] of [...arms].sort((a, b) => (at.get(b.id)?.[1] ?? 0) - (at.get(a.id)?.[1] ?? 0)).entries()) {
    const key = at.get(arm.id)
    if (!key || arm.here < 0.01) continue
    const home: Pt = [left + w / 2 + arm.from[0] * u, top + h / 2 + arm.from[1] * u]
    const reach = arm.here * arm.here * (3 - 2 * arm.here)
    const lift = (1 - arm.down) * u * 0.3
    const hx = home[0] + (key[0] - home[0]) * reach
    const hy = home[1] + (key[1] + u * 0.5 - lift - home[1]) * reach
    const dx = home[0] - hx
    const dy = home[1] - hy
    const long = Math.hypot(dx, dy) || 1
    const s = (u * 1.5) / 90
    const bend = 0.16 * u * wobble(i * 3.1 + take * 0.3, 7)
    const arc = curve([[hx + (dx / long) * 18 * s, hy + (dy / long) * 18 * s], [hx + dx * 0.5 + bend + dy * 0.05, hy + dy * 0.5 - dx * 0.05], home], false, 20)
    ctx.lineCap = 'butt'
    for (const [k, colour] of [[74, PAPER], [60, INK], [42, arm.colour]] as const) {
      ctx.strokeStyle = colour
      ctx.lineWidth = k * s
      trace(ctx, arc, false)
      ctx.stroke()
    }
    ctx.save()
    ctx.translate(hx, hy)
    ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2)
    ctx.scale(s, -s)
    const hand = curve(HAND, true, 8)
    ctx.strokeStyle = PAPER
    ctx.lineWidth = 24
    trace(ctx, hand)
    ctx.stroke()
    fill(ctx, hand, arm.colour)
    brush(ctx, hand, 11, 900 + i, take)
    brush(ctx, curve([[-11, -15], [-14, -2], [-12, 9]], false), 7, 913 + i, take, false)
    brush(ctx, curve([[12, -15], [15, -2], [13, 9]], false), 7, 915 + i, take, false)
    ctx.restore()
  }
  ctx.restore()
}

/** Big type with an ink edge and a second colour that missed by a little, like everything else in this print shop. */
export function headline(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, { colour = PAPER, under = '#ff3b24', align = 'center' as CanvasTextAlign, tilt = 0 } = {}): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.font = `${size}px ${FACE}`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = size * 0.29
  ctx.strokeStyle = INK
  ctx.strokeText(text, 0, 0)
  ctx.fillStyle = under
  ctx.fillText(text, size * 0.045, size * 0.045)
  ctx.fillStyle = colour
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

/** Small print, for what has to be said and does not have to be heard. */
export function note(ctx: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  ctx.save()
  ctx.font = `30px ${FACE}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 10
  ctx.strokeStyle = INK
  ctx.strokeText(text, x, y)
  ctx.fillStyle = PAPER
  ctx.fillText(text, x, y)
  ctx.restore()
}
