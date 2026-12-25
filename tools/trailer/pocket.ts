import { drawLeaf, leafFor } from '../../src/home/leaf.ts'
import { minuteOf, numberOf } from '../../src/home/number.ts'
import { Rerun } from '../../src/home/rerun.ts'
import type { Ears } from '../../src/show/booth.ts'
import { BUILD } from '../../src/show/scenes.ts'
import { ART } from '../../src/stage/cast-art.ts'
import { boil, brush, curve, fill, INK, type Line, PAPER, trace } from '../../src/stage/ink.ts'
import { sticker } from './booth-shot.ts'
import type { Cut, Shot } from './reel.ts'
import { type Desk, Game, type GameOptions } from './shots.ts'

const FRAME = 1000 / 60
const LEAF = leafFor(1080, 2340)
const WIDE = 620
const LEFT = 132
const TOP = 92
/** what it looks like from the front, around the glass */
const EDGE = 24

const rounded = (x: number, y: number, w: number, h: number, r: number): Line =>
  curve([[x, y + r], [x + r * 0.3, y + r * 0.3], [x + r, y], [x + w / 2, y - 2], [x + w - r, y], [x + w - r * 0.3, y + r * 0.3], [x + w, y + r], [x + w + 2, y + h / 2], [x + w, y + h - r], [x + w - r, y + h], [x + r, y + h], [x, y + h - r], [x - 2, y + h / 2]], true, 14)

/** A finger that comes round the edge. */
function capsule(x: number, y: number, w: number, h: number): Line {
  const r = h / 2
  const end = (cx: number, from: number): Line => Array.from({ length: 10 }, (_, i) => [cx + r * Math.cos(from + (Math.PI * i) / 9), y + r + r * Math.sin(from + (Math.PI * i) / 9)])
  return [...end(x + w - r, -Math.PI / 2), ...end(x + r, Math.PI / 2)]
}

/** The second page of a result, and the phone of somebody who has scanned it: out of the number in the code and nothing else. */
export class Pocket implements Shot {
  /** how long the number is */
  readonly digits: number
  readonly #table: Game
  readonly #rerun: Rerun
  readonly #cut: Cut
  readonly #rises: number
  #t = 0

  /** @param heard from when to when one can hear the phone, @param from where in the minute it begins, all in ms */
  constructor(desk: Desk, cut: Cut, options: GameOptions, { rises, heard, from }: { rises: number; heard: readonly [number, number]; from: number }) {
    this.#cut = cut
    this.#rises = rises
    this.#table = new Game(desk, cut, { ...options, scene: 'result', at: 7.5 })
    const number = numberOf(desk.book.today.at(-1)?.take ?? { seed: '', seats: [], presses: [] }, BUILD) ?? 0n
    this.digits = String(number).length
    const found = minuteOf(number)
    if (!found) throw new Error('that number is not a minute')
    const zero = from - rises
    const loud = desk.ears((own) => cut.from + own - zero, 'pocket', zero)
    const near = (at: number): boolean => at >= zero + heard[0] && at < zero + heard[1]
    const ears: Ears = {
      hear: (m, channel, who) => loud.hear(m, channel, who),
      cue: (cue, at, height) => void (near(at) && loud.cue(cue, at, height)),
      sing: (seat, at) => loud.sing(seat, at),
      rest: (seat, at) => loud.rest(seat, at),
      silence: (at) => loud.silence(at),
      volume: (level, at) => loud.volume(level, at),
    }
    this.#rerun = new Rerun(found.take, desk.lengths, ears)
    this.#rerun.wind(from)
    ears.volume(0, zero)
    ears.volume(1, zero + heard[0])
    ears.volume(0, zero + heard[1])
  }

  tick(now: number): void {
    this.#table.tick(now)
    const t = now - this.#cut.from
    while (this.#t + FRAME <= t + 0.01) {
      this.#t += FRAME
      if (this.#t > this.#rises) this.#rerun.tick(FRAME)
    }
  }

  draw(ctx: CanvasRenderingContext2D, now: number): void {
    this.#table.draw(ctx)
    const take = boil(now)
    const says = this.#t > 5000 ? 'It works from this film, too.' : `The whole minute: ${this.digits} digits.`
    if (this.#t > 1000) sticker(ctx, says, 990, 634, -0.01, 44, take, '#ffcf0f', 1.24 + 0.22 * Math.max(0, 1 - (this.#t - 1000) / 110))
    const x = Math.min(1, Math.max(0, (this.#t - this.#rises) / 460))
    if (x <= 0) return
    const up = 1 - (1 - x) ** 3
    const high = (WIDE * LEAF.h) / LEAF.w
    const top = TOP + 1040 * (1 - up)
    const colour = ART.lag.colour
    ctx.save()
    ctx.lineJoin = 'round'
    const body = rounded(LEFT - EDGE, top - EDGE, WIDE + 2 * EDGE, high + 2 * EDGE, 86)
    ctx.strokeStyle = PAPER
    ctx.lineWidth = 34
    trace(ctx, body)
    ctx.stroke()
    fill(ctx, body, INK)
    brush(ctx, body, 13, 402, take)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(LEFT, top, WIDE, high, 56)
    ctx.clip()
    ctx.translate(LEFT, top)
    ctx.scale(WIDE / LEAF.w, WIDE / LEAF.w)
    drawLeaf(ctx, LEAF, this.#rerun, this.digits, '', now)
    ctx.restore()
    // Four fingers on one side, a thumb on the other.
    for (const [i, [fx, fy, fw, fh]] of ([[LEFT + WIDE - 4, 560, 92, 70], [LEFT + WIDE - 12, 640, 104, 74], [LEFT + WIDE - 12, 724, 102, 72], [LEFT + WIDE - 2, 806, 88, 66], [LEFT - 98, 600, 124, 96]] as const).entries()) {
      const finger = capsule(fx, fy + top - TOP, fw, fh)
      ctx.strokeStyle = PAPER
      ctx.lineWidth = 26
      if (i !== 4) trace(ctx, finger)
      fill(ctx, finger, colour)
      brush(ctx, finger, 11, 410 + i, take)
    }
    ctx.restore()
  }
}
