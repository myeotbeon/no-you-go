import type { Take } from '../sim/take.ts'
import { FACE, layout, RED } from '../stage/bubble.ts'
import { Print } from '../stage/cel.ts'
import { boil, brush, INK } from '../stage/ink.ts'
import { fitting, sheet } from '../stage/results.ts'
import { drawChart, drawCode } from './chart.ts'
import { lostIn, type Minute, minute } from './minute.ts'
import { numberOf } from './number.ts'
import { type Modules, qr } from './qr.ts'

/** What is left of a squad: their minute, and a way to take it home. */
export interface Keepsake {
  minute: Minute
  /** null if there is no address at which anybody else could open this file */
  code: Modules | null
}

/** @param home the address of this same file, for somebody who is not here */
export function keep(take: Take, build: string, lengths: Readonly<Record<string, number>>, home?: string): Keepsake {
  const number = home ? numberOf(take, build) : null
  return { minute: minute(take, lengths), code: number === null ? null : qr(`${home}#`, String(number)) }
}

/** The second page of the result. By now everybody has read the first one. */
export const SECOND_PAGE = 8000

const W = 1000
const H = 500
const CODE = 298
const CODE_X = W + 1 - CODE
const sheets = [0, 1, 2].map(() => new Print(W + 60, H + 60))

const ease = (t: number): number => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3

/** The legend of the chart, and the one number on it. */
export const verdict = (minute: Minute): string => (lostIn(minute) < 50 ? 'Not one moment of noise!' : `In black: ${(lostIn(minute) / 1000).toFixed(1)} s of nobody hearing anybody`)

function print(ctx: CanvasRenderingContext2D, { minute, code }: Keepsake, take: number): void {
  ctx.save()
  brush(ctx, sheet(ctx, W / 2 + 30, H / 2 + 30, W, H, 0), 9, 71, take)
  ctx.restore()
  const wide = (code ? CODE_X - 22 : W) - 60
  ctx.fillStyle = INK
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `${fitting(ctx, 'Your minute on one channel', 46, wide - 40)}px ${FACE}`
  ctx.fillText('Your minute on one channel', 60, 94)
  drawChart(ctx, minute, { x: 58, y: 112, w: wide, h: 332 }, take)
  ctx.textBaseline = 'alphabetic'
  ctx.font = `${fitting(ctx, verdict(minute), 34, wide)}px ${FACE}`
  ctx.fillStyle = lostIn(minute) < 50 ? INK : RED
  ctx.fillText(verdict(minute), 60, 496)
  if (!code) return
  ctx.fillStyle = INK
  ctx.font = `42px ${FACE}`
  ctx.fillText('Take it home', CODE_X, 88)
  const words = layout(ctx, 'This is not a link to a recording. It is the recording.', CODE, 84, 27)
  ctx.font = `${words.size}px ${FACE}`
  words.lines.forEach((line, i) => ctx.fillText(line.text, CODE_X, 446 + i * words.size * 1.1))
}

/** Laid on top of the things that nobody heard. */
export function drawKeepsake(ctx: CanvasRenderingContext2D, keepsake: Keepsake, t: number, now: number): void {
  if (t < SECOND_PAGE) return
  const take = boil(now)
  const { minute, code } = keepsake
  const x = 862 + (1 - ease((t - SECOND_PAGE) / 380)) * 1100
  const sheet = (sheets[take] as Print).of(`${minute.ms} ${minute.end} ${minute.voices.length} ${lostIn(minute)} ${code?.length}`, (pen) => print(pen, keepsake, take))
  ctx.drawImage(sheet, x, 4)
  if (code) drawCode(ctx, code, x + CODE_X, 114, CODE)
}
