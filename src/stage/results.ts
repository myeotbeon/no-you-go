import type { Verdict } from '../sim/report.ts'
import { FACE, drawBall, layout, RED } from './bubble.ts'
import { boil, brush, curve, fill, halftone, INK, type Line, PAPER, type Sheet, trace, wobble } from './ink.ts'
import type { Stage } from './stage.ts'

export interface Results {
  name: string
  height: number
  /** what the others would have reached with a cardboard box in the same seat */
  box: number
  people: number
  place: string
  /** what it would take to stand one step higher */
  more: string
  /** nobody was higher today */
  first: boolean
  /** higher than the squad before them */
  better: boolean
  papers: { text: string; sign: string; urgent: boolean }[]
  unheard: number
  advice: string
  /** one for every chair */
  verdicts: Verdict[]
}

export const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five'] as const

/** From here on a held key means "again". */
export const RESULTS_READY = 4200
/** ...and when nobody has pressed one, this is where the title comes back, ms. */
export const RESULTS_STAY = 26_000
/** The desk signs are turned over one after the other. */
const VERDICTS_FROM = 2500
const VERDICT = 250

/** What the five of them do while the result is up. It is the same on both screens. */
export function pose(stage: Stage, r: Pick<Results, 'height' | 'first' | 'better' | 'verdicts'>, t: number, now: number): void {
  stage.height = r.height
  stage.cards = stage.altimeter = stage.checking = false
  stage.chorus = null
  stage.room = 236
  // Whoever has something to be glad about is still glad when the second page is up. That is the one they photograph.
  stage.cheer(now - t + (r.height > 8.999 || r.first ? 60_000 : r.better ? 12_000 : 0))
  const guilty = r.verdicts.findIndex((v) => v.worst)
  // The one that hurts comes last.
  const order = [...r.verdicts.keys()].sort((a, b) => Number(a === guilty) - Number(b === guilty))
  for (const [i, seat] of order.entries()) stage.verdicts[seat] = t > VERDICTS_FROM + i * VERDICT ? (r.verdicts[seat] as Verdict) : null
  stage.stare = guilty >= 0 && t > VERDICTS_FROM + 4 * VERDICT ? guilty : null
}

const ease = (t: number): number => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3
const back = (t: number): number => {
  const x = Math.min(1, Math.max(0, t)) - 1
  return 1 + 2.4 * x ** 3 + 1.4 * x ** 2
}

let dots: Sheet | undefined

/** Big letters that were printed twice, badly. */
export function poster(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, colour: string, under = INK, align: CanvasTextAlign = 'left'): number {
  ctx.font = `${size}px ${FACE}`
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(10, size * 0.16)
  ctx.strokeStyle = under
  ctx.strokeText(text, x, y)
  ctx.fillStyle = colour
  ctx.fillText(text, x, y)
  return ctx.measureText(text).width
}

/** The size at which a line of text is not wider than this. */
export function fitting(ctx: CanvasRenderingContext2D, text: string, size: number, width: number): number {
  ctx.font = `${size}px ${FACE}`
  return Math.min(size, (size * width) / ctx.measureText(text).width)
}

/** A sheet of paper, without its line. Leaves the pen in the middle of it. */
export function sheet(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tilt: number, colour = PAPER): Line {
  ctx.translate(x, y)
  ctx.rotate(tilt)
  const edge: Line = curve([[-w / 2, -h / 2 + 5, 1], [-w * 0.2, -h / 2 - 5], [w * 0.22, -h / 2 + 4], [w / 2, -h / 2 - 3, 1], [w / 2 - 6, -h * 0.1], [w / 2 + 3, h / 2 - 4, 1], [w * 0.14, h / 2 + 5], [-w * 0.24, h / 2 - 3], [-w / 2 - 3, h / 2 + 3, 1], [-w / 2 + 5, h * 0.08]], true, 12)
  ctx.lineJoin = 'round'
  ctx.lineWidth = 9 + 14
  ctx.strokeStyle = PAPER
  trace(ctx, edge)
  ctx.stroke()
  fill(ctx, edge, colour)
  return edge
}

/** Something that was a ball a moment ago. Leaves the pen in the middle as well. */
export function paper(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tilt: number, seed: number, take: number, colour = PAPER): void {
  dots ??= halftone(300, 11, '#8d8577', 1.25)
  const edge = sheet(ctx, x, y, w, h, tilt, colour)
  ctx.save()
  trace(ctx, edge)
  ctx.clip()
  // it was a ball a moment ago
  ctx.globalAlpha = 0.5
  ctx.drawImage(dots.canvas, -w / 2, 0, w * 0.5, h * 0.55)
  ctx.globalAlpha = 0.34
  const a = [w * 0.12 * wobble(seed, 3), -h * 0.12] as const
  const b = [-w * 0.1, h * 0.16] as const
  for (const [p, q] of [[a, [w * 0.5, -h * 0.4]], [a, [-w * 0.2, -h * 0.5]], [a, b], [b, [-w * 0.5, h * 0.02]], [b, [w * 0.14, h * 0.5]], [a, [w * 0.5, h * 0.24]]] as const) {
    brush(ctx, [[p[0], p[1]], [(p[0] + q[0]) / 2 + 5, (p[1] + q[1]) / 2 - 4], [q[0], q[1]]], 5, seed + q[0], take, false, '#6f685c')
  }
  ctx.globalAlpha = 1
  ctx.restore()
  brush(ctx, edge, 9, seed, take)
}

export function drawResults(ctx: CanvasRenderingContext2D, r: Results, t: number, now: number, again: number): void {
  const take = boil(now)
  const nine = r.height > 8.999
  const shown = r.height * ease((t - 350) / 1300)
  const x = 72

  if (t > 250) {
    const s = back((t - 250) / 260)
    ctx.save()
    ctx.translate(x, 96)
    ctx.scale(s, s)
    poster(ctx, r.name, 0, 0, fitting(ctx, r.name, 58, 760), PAPER)
    ctx.restore()
  }
  if (t > 350) {
    const number = nine && shown > 8.99 ? '9' : shown.toFixed(1)
    const w = poster(ctx, number, x - 6, 372, 310, '#ffcf0f')
    const [upper, lower] = nine ? ['Cloud', 'nine!'] : ['of nine', 'clouds']
    poster(ctx, upper as string, x + w + 30, 300, 66, PAPER)
    poster(ctx, lower as string, x + w + 30, 372, 66, PAPER)
  }
  if (t > 1750) {
    ctx.save()
    ctx.translate(x, 444)
    const s = back((t - 1750) / 240)
    ctx.scale(s, s)
    poster(ctx, r.place, 0, 0, fitting(ctx, r.place, 50, 790), r.first ? '#ffcf0f' : PAPER)
    ctx.restore()
  }
  if (t > 2150 && r.more) {
    ctx.save()
    ctx.globalAlpha = ease((t - 2150) / 250)
    poster(ctx, r.more, x, 492, fitting(ctx, r.more, 36, 780), PAPER)
    ctx.restore()
  }
  if (t > 2700) {
    ctx.save()
    ctx.globalAlpha = ease((t - 2700) / 250)
    const boxes = `${r.people === 1 ? 'A cardboard box in your seat' : `${COUNT[r.people]} cardboard boxes in your seats`} got ${r.box.toFixed(1)}`
    poster(ctx, boxes, x, 536, fitting(ctx, boxes, 32, 780), r.box < r.height ? PAPER : RED, r.box < r.height ? INK : PAPER)
    ctx.restore()
  }

  const left = 905
  if (t > 1100) {
    ctx.save()
    ctx.translate(left, 92)
    const s = back((t - 1100) / 240)
    ctx.scale(s, s)
    poster(ctx, r.unheard === 0 ? 'Nobody was left unheard' : r.unheard === 1 ? 'The one thing nobody heard' : `${r.unheard} things nobody ever heard`, 0, 0, 58, PAPER)
    ctx.restore()
  }
  const spots = [[1056, 236, -0.045], [1372, 250, 0.03], [1690, 232, -0.02]] as const
  r.papers.forEach((p, i) => {
    const at = 1350 + i * 420
    if (t < at) return
    const [px, py, tilt] = spots[i] as (typeof spots)[number]
    const fly = ease((t - at) / 430)
    if (t < at + 430) {
      drawBall(ctx, px + (900 - px) * (1 - fly), py + 700 * (1 - fly) - 90 * Math.sin(Math.PI * fly), 46, fly * 5, i + 3, take)
      return
    }
    const open = back((t - at - 430) / 260)
    ctx.save()
    ctx.translate(px, py)
    ctx.scale(0.3 + 0.7 * open, 0.3 + 0.7 * open)
    paper(ctx, 0, 0, 292, 196, tilt, 30 + i, take)
    const plan = layout(ctx, p.text, 248, 104, 48)
    ctx.font = `${plan.size}px ${FACE}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = p.urgent ? RED : INK
    plan.lines.forEach((line, k) => ctx.fillText(line.text, 0, -24 + (k - (plan.lines.length - 1) / 2) * plan.size * 1.04))
    ctx.font = `27px ${FACE}`
    ctx.fillStyle = '#75674c'
    ctx.fillText(p.sign, 0, 66)
    ctx.restore()
  })
  if (t > 3300) {
    const s = back((t - 3300) / 240)
    ctx.save()
    ctx.translate(1366, 470)
    ctx.rotate(-0.012)
    ctx.scale(s, s)
    strip(ctx, 470, 62, '#ffcf0f', take)
    const plan = layout(ctx, r.advice, 870, 100, 44)
    ctx.font = `${plan.size}px ${FACE}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = INK
    plan.lines.forEach((line, k) => ctx.fillText(line.text, 0, 3 + (k - (plan.lines.length - 1) / 2) * plan.size * 1.08))
    ctx.restore()
  }
  if (t > RESULTS_READY) drawInvite(ctx, 'Hold a key to go again', now, again)
}

/** The strip at the very bottom that says what a key would do. It fills up while somebody is holding one. */
/** For the staff, not for the visitors. */
export function drawAside(ctx: CanvasRenderingContext2D, text: string, colour = '#a89f8c'): void {
  ctx.font = '16px sans-serif'
  ctx.fillStyle = colour
  ctx.textAlign = 'right'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, 1886, 1072)
}

export function drawInvite(ctx: CanvasRenderingContext2D, text: string, now: number, held: number): void {
  const beat = 1 + 0.02 * Math.sin(now / 220)
  ctx.save()
  // Under the table: anywhere above it somebody tall is sitting behind it.
  ctx.translate(920, 1038)
  ctx.scale(beat, beat)
  ctx.font = `38px ${FACE}`
  const w = ctx.measureText(text).width / 2 + 100
  strip(ctx, w, 32, INK, boil(now), INK)
  if (held > 0) {
    ctx.fillStyle = RED
    ctx.fillRect(-w + 8, -27, (2 * w - 16) * held, 54)
  }
  ctx.font = `38px ${FACE}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = PAPER
  ctx.fillText(text, 0, 3)
  ctx.restore()
}

function strip(ctx: CanvasRenderingContext2D, half: number, h: number, colour: string, take: number, line = INK): void {
  const shape = curve([[-half, -h + 5, 1], [-half * 0.3, -h - 3], [half * 0.4, -h + 3], [half + 4, -h - 3, 1], [half - 9, 0, 1], [half + 6, h - 3, 1], [half * 0.2, h + 3], [-half * 0.5, h - 2], [-half - 5, h + 3, 1], [-half + 9, 2, 1]], true, 24)
  ctx.lineJoin = 'round'
  ctx.lineWidth = 22
  ctx.strokeStyle = PAPER
  trace(ctx, shape)
  ctx.stroke()
  fill(ctx, shape, colour)
  brush(ctx, shape, 8, 420 + half, take, true, line)
}
