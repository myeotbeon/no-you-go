import { rng } from '../kernel/rng.ts'
import type { Ears } from '../show/booth.ts'
import { squadName } from '../sim/report.ts'
import type { Take } from '../sim/take.ts'
import { pose } from '../stage/results.ts'
import { type Lengths, LiveAct } from '../wall/acts.ts'
import { type Minute, minute } from './minute.ts'

/** The signs on the desks are not turned over in the same breath, ms. */
const PAUSE = 1600
/** ...and then it could start again. */
const REST = 3500
/** as long as a picture */
const STEP = 16

/** Somebody's minute, played again out of nothing but the number in their link. It can be wound to any moment. */
export class Rerun {
  readonly name: string
  readonly minute: Minute
  readonly #take: Take
  readonly #lengths: Lengths
  readonly #ears: Ears
  #act: LiveAct
  #t = 0
  going = true

  constructor(take: Take, lengths: Lengths, ears: Ears) {
    this.#take = take
    this.#lengths = lengths
    this.#ears = ears
    this.name = squadName(rng(`${take.seed}/name`))
    this.minute = minute(take, lengths)
    this.#act = this.#from(0)
  }

  /**
   * There is no way back in a session. But a whole one is only a few thousand steps, and nobody notices how it is done.
   * Whoever lands in the last chord has to be led up to it: the mouths, the bubble and the sign all have to get there first. Nobody listens on the way.
   */
  #from(t: number): LiveAct {
    const { end } = this.minute
    const act = new LiveAct({ name: this.name, take: { ...this.#take, presses: [...this.#take.presses] }, t: Math.min(t, end), check: false }, this.#take.seats, { record: 0, last: 0 }, this.#lengths)
    act.finish()
    for (let at = end; at < t; at += STEP) act.tick(Math.min(STEP, t - at))
    act.ears = this.#ears
    return act
  }

  get t(): number {
    return this.#t
  }

  get over(): boolean {
    return this.#t >= this.minute.ms + REST
  }

  /** Who has just cut in on whom, or how high they are. */
  get note(): string {
    return this.#act.note
  }

  wind(t: number): void {
    this.#ears.silence(this.#t)
    this.#t = Math.min(this.minute.ms, Math.max(0, Math.round(t)))
    this.#act = this.#from(this.#t)
  }

  tick(dt: number): void {
    if (!this.going) return
    this.#act.tick(dt)
    this.#t += dt
    const after = this.#t - this.minute.ms
    if (after > PAUSE) pose(this.#act.table.stage, { ...this.minute, first: false, better: false }, after, this.#act.table.t)
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.#act.draw(ctx)
  }
}
