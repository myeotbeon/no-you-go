import { Channel, type Moment, type Script, type Seat, type Sitting } from './channel.ts'
import type { Wave } from './waves.ts'

/** A chair, and what is printed on the key of whoever sat in it. */
export type Taken = Sitting & { key?: string }

/** One session, small enough to keep: who sat where, and every press and release of every person. */
export interface Take {
  seed: string
  seats: Taken[]
  presses: Press[]
}

/** [milliseconds since the start, seat, 1 pressed / 0 let go / -1 walked away] */
export type Press = readonly [at: number, seat: Seat, what: 1 | 0 | -1]

/** Plays a take again. The same minute comes out, to the millisecond. */
export class Replay {
  readonly channel: Channel
  readonly #presses: readonly Press[]
  readonly #from: number
  #next = 0

  constructor(take: Take, waves: readonly Wave[], script: Script, from = 0) {
    this.channel = new Channel(take.seats, waves, script, take.seed, from)
    this.#presses = take.presses
    this.#from = Math.round(from)
  }

  advance(to: number): Moment[] {
    for (let press = this.#presses[this.#next]; press && this.#from + press[0] <= to; press = this.#presses[++this.#next]) {
      const [at, seat, what] = press
      if (what === 1) this.channel.down(seat, this.#from + at)
      else if (what === 0) this.channel.up(seat, this.#from + at)
      else this.channel.standIn(seat, this.#from + at)
    }
    return this.channel.advance(to)
  }
}

/** ms */
export const LONGER_THAN_ANY_SESSION = 600_000

/** The same minute with a cardboard box in every seat that had a person in it. A box does not press anything. */
export function withoutYou(take: Take, waves: readonly Wave[], script: Script): number {
  const empty = new Replay({ ...take, presses: [] }, waves, script)
  empty.advance(LONGER_THAN_ANY_SESSION)
  return empty.channel.height
}
