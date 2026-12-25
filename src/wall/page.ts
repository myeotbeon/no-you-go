import { type Box, drawCode } from '../home/chart.ts'
import type { Modules } from '../home/qr.ts'
import { FACE, layout, RED } from '../stage/bubble.ts'
import { brush, curve, fill, halftone, INK, type Line, PAPER, type Sheet, trace } from '../stage/ink.ts'
import { type Table, tableOf } from '../show/book.ts'
import { fitting, paper, poster } from '../stage/results.ts'
import type { Row, Sight } from './sight.ts'

/** The wall is one page of a comic: today's best, everybody else, what is going on, and what nobody heard. */
const BEST: Box = { x: 34, y: 34, w: 504, h: 366 }
const LIST: Box = { x: 34, y: 428, w: 504, h: 618 }
export const SCREEN: Box = { x: 566, y: 34, w: 1320, h: 742.5 }
const UNHEARD: Box = { x: 566, y: 804, w: 1320, h: 242 }
export const YELLOW = '#ffcf0f'
const FAINT = '#75674c'
export const WALLPAPER = '#efe6d0'
const ROWS = 5
const ROW = 113

export const frame = ({ x, y, w, h }: Box): Line => curve([[x, y, 1], [x + w / 2, y - 2], [x + w, y, 1], [x + w + 1, y + h / 2], [x + w, y + h, 1], [x + w / 2, y + h + 2], [x, y + h, 1], [x - 1, y + h / 2]], true, 40)

export function drawFrame(ctx: CanvasRenderingContext2D, box: Box, seed: number, take: number): void {
  brush(ctx, frame(box), 10, seed, take)
}

let dots: Sheet | undefined

/** Text in as many lines as it takes, as big as it fits. */
function block(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, max: number, colour: string, align: 'left' | 'center' = 'left'): void {
  const plan = layout(ctx, text, w, h, max)
  ctx.font = `${plan.size}px ${FACE}`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = colour
  plan.lines.forEach((line, i) => ctx.fillText(line.text, x, y + h / 2 + (i - (plan.lines.length - 1) / 2) * plan.size * 1.03))
}

const people = (n: number): string => (n === 1 ? 'alone' : `${['', '', 'two', 'three', 'four', 'five'][n]} of them`)
const clock = (at: number): string => new Date(at).toTimeString().slice(0, 5)

/** Shouted at whoever walks past. */
const WHO = ['Alone?', 'Two or three?', 'Four or five?'] as const

/** @param last this is not the best of the day, only the squad that has just stood up */
function drawBest(ctx: CanvasRenderingContext2D, best: Row | undefined, table: Table, last: boolean, take: number): void {
  const { x, y, w, h } = BEST
  fill(ctx, frame(BEST), YELLOW)
  ctx.save()
  trace(ctx, frame(BEST))
  ctx.clip()
  dots ??= halftone(620, 20, '#ff9d0a', 0.92)
  ctx.drawImage(dots.canvas, x - 40, y + 60, 620, 330)
  ctx.restore()
  brush(ctx, frame(BEST), 10, 610, take)
  if (!best) {
    block(ctx, `${WHO[table]} Nobody has been up there today.`.trim(), x + 30, y + 30, w - 60, h - 60, 74, INK)
    return
  }
  const call = last ? 'Or just beat the last squad:' : `${WHO[table]} Beat this:`
  poster(ctx, call, x + 30, y + 66, fitting(ctx, call, 46, w - 64), PAPER)
  const width = poster(ctx, best.height > 8.999 ? '9' : best.height.toFixed(1), x + 24, y + 238, 196, PAPER)
  ctx.font = `34px ${FACE}`
  ctx.fillStyle = INK
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('of nine', x + width + 44, y + 200)
  ctx.fillText('clouds', x + width + 44, y + 236)
  block(ctx, best.name, x + 30, y + 262, w - 60, 84, 44, INK)
}

function drawRow(ctx: CanvasRenderingContext2D, row: Row, y: number, newest: boolean, take: number): void {
  const { x, w } = LIST
  if (newest) {
    const strip = curve([[x - 14, y - 1, 1], [x + w * 0.4, y - 5], [x + w + 14, y - 2, 1], [x + w + 4, y + 55, 1], [x + w + 15, y + 113, 1], [x + w * 0.5, y + 116], [x - 13, y + 114, 1], [x - 3, y + 56, 1]], true, 30)
    ctx.lineJoin = 'round'
    ctx.lineWidth = 9
    ctx.strokeStyle = PAPER
    trace(ctx, strip)
    ctx.stroke()
    fill(ctx, strip, YELLOW)
    brush(ctx, strip, 7, 640, take)
  }
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = newest ? INK : FAINT
  ctx.font = `${row.rank > 99 ? 28 : row.rank > 9 ? 36 : 44}px ${FACE}`
  ctx.fillText(String(row.rank), x + 44, y + 56)
  block(ctx, row.name, x + 84, y + 8, 300, 72, 35, INK)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = `26px ${FACE}`
  ctx.fillStyle = newest ? INK : FAINT
  ctx.fillText(newest ? `just now, ${people(row.people)}` : `${clock(row.at)}, ${people(row.people)}`, x + 85, y + 94)
  ctx.textAlign = 'right'
  ctx.font = `62px ${FACE}`
  ctx.fillStyle = INK
  ctx.fillText(row.height > 8.999 ? '9' : row.height.toFixed(1), x + w - 18, y + 57)
  ctx.textAlign = 'left'
}

export const RULES = ['Hold a key to talk.', 'Let go to listen.', 'Two at once, and nobody hears either.'] as const

/** @param chase the best is not above, but the last */
function drawList(ctx: CanvasRenderingContext2D, { boards, newest, squads, people }: Sight, table: Table, chase: boolean, take: number): void {
  const { x, y, w, h } = LIST
  fill(ctx, frame(LIST), PAPER)
  brush(ctx, frame(LIST), 10, 620, take)
  const board = boards[table]
  if (board.length < 2 || !newest) {
    RULES.forEach((rule, i) => block(ctx, rule, x + 34, y + 34 + i * 186, w - 68, 170, 72, i === 2 ? RED : INK))
    return
  }
  // Whoever is above, in big, is not in the list as well. If the newest squad did not make it, it still gets the last line.
  const others = chase ? board.slice(0, ROWS) : board.slice(1, ROWS + 1)
  const listed = tableOf(newest.people) !== table || newest.rank === 1 || others.some((row) => row.at === newest.at)
  const rows = listed ? others : [...others.slice(0, ROWS - 1), newest]
  rows.forEach((row, i) => drawRow(ctx, row, y + 10 + i * ROW, row.at === newest.at, take))
  ctx.font = `22px ${FACE}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = FAINT
  ctx.fillText(`${squads} squads, ${people} people so far`, x + w / 2, y + h - 22)
  ctx.textAlign = 'left'
}

/** What the last squad can take with them. */
export interface Souvenir {
  name: string
  code: Modules
}

/** In the place of the list. The next squad may be playing already, so it says whose it is. */
function drawTakeHome(ctx: CanvasRenderingContext2D, { name, code }: Souvenir, take: number): void {
  const { x, y, w } = LIST
  fill(ctx, frame(LIST), PAPER)
  brush(ctx, frame(LIST), 10, 620, take)
  block(ctx, name, x + w / 2, y + 14, w - 44, 48, 40, RED, 'center')
  block(ctx, 'Take your minute home', x + w / 2, y + 60, w - 44, 48, 40, INK, 'center')
  drawCode(ctx, code, x + (w - 392) / 2, y + 118, 392)
  block(ctx, 'Point your phone here. It plays again, with sound.', x + w / 2, y + 522, w - 44, 84, 34, INK, 'center')
}

/** Before anybody has been drowned out. */
const BLANK = ['This space', 'is for things', 'nobody hears.'].map((text) => ({ text, sign: '' }))
/** ...and with the rule on top of the first one. */
const BLANK_TOO = ['', 'Room for things', 'nobody hears.'].map((text) => ({ text, sign: '' }))

export interface Unheard {
  count: number
  papers: { text: string; sign: string }[]
  /** pinned on top of them, if there is anything to say */
  rule: string
}

function drawUnheard(ctx: CanvasRenderingContext2D, { count, papers, rule }: Unheard, take: number): void {
  const { x, y, h } = UNHEARD
  const number = count.toLocaleString('en-US')
  poster(ctx, number, x + 6, y + 134, 150, RED, PAPER)
  block(ctx, count === 1 ? 'thing nobody heard today' : 'things nobody heard today', x + 6, y + 158, 400, h - 160, 40, INK)
  for (const [i, p] of (papers.length > 0 ? papers : rule ? BLANK_TOO : BLANK).slice(0, 3).entries()) {
    if (rule && i === 0) continue
    ctx.save()
    paper(ctx, x + 590 + i * 296, y + h / 2 + [4, -6, 2][i]!, 268, 196, [-0.04, 0.025, -0.015][i]!, 50 + i, take)
    block(ctx, p.text, 0, -84, 224, 116, 42, RED, 'center')
    ctx.font = `24px ${FACE}`
    ctx.fillStyle = FAINT
    ctx.textAlign = 'center'
    ctx.fillText(p.sign, 0, 66)
    ctx.restore()
  }
  if (!rule) return
  ctx.save()
  paper(ctx, x + 590, y + h / 2 - 2, 286, 208, -0.03, 57, take, YELLOW)
  block(ctx, rule, 0, -92, 250, 184, 44, INK, 'center')
  ctx.restore()
}

/**
 * Everything that stands still between two frames.
 * @param chase put the last squad in the yellow box, not the best one
 * @param souvenir what the last squad can take home, if they are still here
 */
export function drawPage(ctx: CanvasRenderingContext2D, sight: Sight, table: Table, chase: boolean, unheard: Unheard, souvenir: Souvenir | null, take: number): void {
  ctx.fillStyle = WALLPAPER
  ctx.fillRect(0, 0, 1920, 1080)
  const last = chase ? sight.lasts[table] : null
  drawBest(ctx, last ?? sight.boards[table][0], table, last !== null, take)
  if (souvenir) drawTakeHome(ctx, souvenir, take)
  else drawList(ctx, sight, table, last !== null, take)
  drawUnheard(ctx, unheard, take)
}

/** The narrator's box. */
export function caption(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, side: 'left' | 'right', size: number, take: number): void {
  if (!text) return
  ctx.font = `${size}px ${FACE}`
  const w = ctx.measureText(text).width + size * 1.1
  const h = size * 1.62
  const left = side === 'left' ? x : x - w
  const box = curve([[left, y, 1], [left + w / 2, y - 3], [left + w, y + 1, 1], [left + w - 2, y + h, 1], [left + w / 2, y + h + 2], [left + 2, y + h - 1, 1]], true, 30)
  ctx.lineJoin = 'round'
  ctx.lineWidth = 20
  ctx.strokeStyle = PAPER
  trace(ctx, box)
  ctx.stroke()
  fill(ctx, box, YELLOW)
  brush(ctx, box, 7, 660 + size, take)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = INK
  ctx.fillText(text, left + size * 0.55, y + h / 2 + 2)
}
