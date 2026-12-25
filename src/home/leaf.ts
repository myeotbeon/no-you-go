import { FACE, layout, RED } from '../stage/bubble.ts'
import { Print } from '../stage/cel.ts'
import { boil, brush, fill, halftone, INK, type Line, PAPER, type Sheet, trace } from '../stage/ink.ts'
import { fitting, poster, sheet } from '../stage/results.ts'
import { H, W } from '../stage/stage.ts'
import { caption, drawFrame, frame, WALLPAPER, YELLOW } from '../wall/page.ts'
import { type Box, drawChart, drawNow, plan } from './chart.ts'
import { verdict } from './keepsake.ts'
import type { Rerun } from './rerun.ts'

/** One leaf of the comic, for one person: upright for a telephone, sideways for everything else. */
export interface Leaf {
  w: number
  h: number
  best: Box
  screen: Box
  chart: Box
  /** how big the letters under the chart are */
  legend: number
  words: Box
  play: Box
}

const UPRIGHT = 1080

export function leafFor(width: number, height: number): Leaf {
  if (width > height) {
    return {
      w: W, h: H,
      best: { x: 34, y: 34, w: 594, h: 366 },
      screen: { x: 656, y: 34, w: 1230, h: 692 },
      chart: { x: 656, y: 754, w: 1230, h: 292 },
      legend: 32,
      words: { x: 50, y: 430, w: 562, h: 450 },
      play: { x: 34, y: 912, w: 594, h: 134 },
    }
  }
  const h = Math.max(1500, Math.min(2400, (UPRIGHT * height) / width))
  const spare = h - 1500
  const gap = 26 + spare * 0.03
  const w = UPRIGHT - 48
  const best = { x: 24, y: 24, w, h: 214 + spare * 0.12 }
  const screen = { x: 24, y: best.y + best.h + gap, w, h: (w * H) / W }
  const play = { x: 24, y: h - 24 - 116 - spare * 0.04, w, h: 116 + spare * 0.04 }
  const words = { x: 24, y: play.y - gap - 116 - spare * 0.1, w, h: 116 + spare * 0.1 }
  const top = screen.y + screen.h + gap
  return { w: UPRIGHT, h, best, screen, chart: { x: 24, y: top, w, h: words.y - gap - top }, legend: 42, words, play }
}

/** Where the lines of the chart are on their sheet. */
const inside = ({ chart: { x, y, w, h }, legend }: Leaf): Box => ({ x: x + 24, y: y + 10, w: w - 52, h: h - legend * 1.95 })

/** Which moment is under a finger. */
export const momentAt = (leaf: Leaf, { minute }: Rerun, x: number): number => plan(inside(leaf), minute).when(x)

export const within = ({ x, y, w, h }: Box, px: number, py: number): boolean => px >= x && px <= x + w && py >= y && py <= y + h

function block(ctx: CanvasRenderingContext2D, text: string, { x, y, w, h }: Box, max: number, colour: string): void {
  const words = layout(ctx, text, w, h, max)
  ctx.font = `${words.size}px ${FACE}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = colour
  words.lines.forEach((line, i) => ctx.fillText(line.text, x + w / 2, y + h / 2 + (i - (words.lines.length - 1) / 2) * words.size * 1.1))
  ctx.textAlign = 'left'
}

let dots: Sheet | undefined

function drawBest(ctx: CanvasRenderingContext2D, { x, y, w, h }: Box, name: string, height: number, take: number): void {
  const box = { x, y, w, h }
  fill(ctx, frame(box), YELLOW)
  ctx.save()
  trace(ctx, frame(box))
  ctx.clip()
  dots ??= halftone(620, 20, '#ff9d0a', 0.92)
  ctx.drawImage(dots.canvas, x - 40, y + h * 0.3 - w * 0.2, w + 80, ((w + 80) * dots.canvas.height) / dots.canvas.width)
  ctx.restore()
  drawFrame(ctx, box, 610, take)
  const upright = h < 340
  const size = upright ? h * 0.36 : 46
  poster(ctx, name, x + 30, y + (upright ? size * 0.98 + 4 : size + 18), fitting(ctx, name, size, w - 60), PAPER)
  const number = height > 8.999 ? '9' : height.toFixed(1)
  const big = upright ? h * 0.48 : 196
  const floor = y + h - (upright ? h * 0.115 : 90)
  const wide = poster(ctx, number, x + 26, floor, big, PAPER)
  ctx.fillStyle = INK
  ctx.font = `${upright ? big * 0.46 : 44}px ${FACE}`
  ctx.fillText('of nine clouds', x + (upright ? wide + 60 : 32), upright ? floor : y + h - 30)
}

const sheets = [0, 1, 2]
let prints: Print[] = []
let printed = ''

export type Offer = 'hear' | 'go' | 'again' | ''
const OFFERS: Record<Offer, string> = { hear: 'Tap to hear it', go: 'Tap to go on', again: 'Once more?', '': '' }

/** What a finger would do, with the sign in front of it that everybody knows from their telephone. */
function drawOffer(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, take: number): void {
  caption(ctx, `     ${text}`, x, y, 'left', size, take)
  const [left, middle, half] = [x + size * 0.7, y + size * 0.81, size * 0.42]
  const arrow: Line = [[left, middle - half], [left + size * 0.75, middle], [left, middle + half]]
  fill(ctx, arrow, RED)
  brush(ctx, arrow, 5, 9, take)
}

/** @param digits how long the number is that all of this comes from */
export function drawLeaf(ctx: CanvasRenderingContext2D, leaf: Leaf, rerun: Rerun, digits: number, offer: Offer, now: number): void {
  const take = boil(now)
  const { w, h, best, screen, chart, legend, words, play } = leaf
  if (printed !== `${w} ${h}`) {
    printed = `${w} ${h}`
    prints = sheets.map(() => new Print(w, Math.ceil(h), true))
  }
  const { minute, name } = rerun
  ctx.drawImage((prints[take] as Print).of('', (pen) => {
    pen.fillStyle = WALLPAPER
    pen.fillRect(0, 0, w, h + 1)
    drawBest(pen, best, name, minute.height, take)
    pen.save()
    brush(pen, sheet(pen, chart.x + chart.w / 2, chart.y + chart.h / 2, chart.w, chart.h, 0), 9, 71, take)
    pen.restore()
    drawChart(pen, minute, inside(leaf), take)
    pen.textBaseline = 'alphabetic'
    pen.fillStyle = INK
    pen.font = `${fitting(pen, verdict(minute), legend, chart.w - 60)}px ${FACE}`
    pen.fillText(verdict(minute), chart.x + 30, chart.y + chart.h - legend * 0.6)
    block(pen, `There is no video of this. Your link is ${digits} digits long, and that is all it takes to play your minute again.`, words, 46, INK)
    fill(pen, frame(play), INK)
    drawFrame(pen, play, 690, take)
    block(pen, 'Play it yourself', { ...play, w: play.w - 60, x: play.x + 30 }, 62, PAPER)
  }), 0, 0)
  if (rerun.t < minute.ms) drawNow(ctx, minute, inside(leaf), rerun.t)
  ctx.save()
  ctx.beginPath()
  ctx.rect(screen.x, screen.y, screen.w, screen.h)
  ctx.clip()
  ctx.translate(screen.x, screen.y)
  ctx.scale(screen.w / W, screen.h / H)
  rerun.draw(ctx)
  ctx.restore()
  drawFrame(ctx, screen, 630, take)
  // The signs on the desks are under there when it is over.
  const done = rerun.t > minute.ms
  // One plaque at a time: if it is waiting for a finger, the only thing to read is what to do.
  if (!done && !offer) caption(ctx, rerun.note, screen.x + screen.w + 8, screen.y + screen.h - legend * 1.3, 'right', legend * 1.05, take)
  const beat = 1 + 0.03 * Math.sin(now / 220)
  if (offer) drawOffer(ctx, OFFERS[offer], screen.x - 8, done ? screen.y + screen.h * 0.08 : screen.y + screen.h - legend * 1.5, legend * 1.25 * beat, take)
}

/** What there is to see if the number is not a minute, or not one of ours. */
export function drawSorry(ctx: CanvasRenderingContext2D, { w, h, play }: Leaf, text: string, now: number): void {
  const take = boil(now)
  ctx.fillStyle = WALLPAPER
  ctx.fillRect(0, 0, w, h + 1)
  block(ctx, text, { x: 80, y: h * 0.15, w: w - 160, h: h * 0.5 }, 100, INK)
  fill(ctx, frame(play), INK)
  drawFrame(ctx, play, 690, take)
  block(ctx, 'Play it yourself', { ...play, w: play.w - 60, x: play.x + 30 }, 62, PAPER)
}
