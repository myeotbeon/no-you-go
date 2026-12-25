import type { Channel, Seat } from './channel.ts'

/** how long they get to find out that this once they may, ms */
const WAIT = 3800
/** The teammates come in behind the first person, one after the other. */
const FOLLOW = 160
const EACH = 110
/** It does not stop before the word is out, and nobody has to hold it longer than a breath. */
const SHORTEST = 900
const LONGEST = 2700
/** ...and then it rings, ms. */
const RING = 500

/** All it has to know about the channel. */
export type Keys = Pick<Channel, 'now' | 'seats' | 'standingIn' | 'heldSince'>

/** Somebody comes in on the chord, or drops out of it. */
export interface Change {
  seat: Seat
  at: number
  on: boolean
}

/**
 * After the ninth cloud, the thing that was wrong all the time: everybody at once. It does not count for anything.
 *
 * All of it follows from the keys and nothing else, so whoever has the list of presses can hear the same chord again.
 */
export class Encore {
  readonly #from: number
  readonly #singing = new Set<Seat>()
  /** when each person came in for the first time */
  readonly #came = new Map<Seat, number>()
  #first = Infinity
  #cut = Infinity
  #over = false
  #apart: number | null = null

  /** @param from when the ninth cloud was over */
  constructor(from: number) {
    this.#from = from
  }

  /** Everybody has let go, and it is quiet again. Or nobody has touched a key at all. */
  get over(): boolean {
    return this.#over
  }

  /** It has been sung, and all of them have stopped. */
  get sung(): boolean {
    return this.#cut < Infinity
  }

  /** ms between the first person and the last, once all of them are in; null for somebody alone, and as long as one is missing */
  get apart(): number | null {
    return this.#apart
  }

  /** What has happened since the last time. The channel has to be there already. */
  advance(keys: Keys): Change[] {
    const { now, seats } = keys
    const changes: Change[] = []
    const turn = (seat: Seat, at: number, on: boolean): void => {
      if (on === this.#singing.has(seat)) return
      if (on) this.#singing.add(seat)
      else this.#singing.delete(seat)
      changes.push({ seat, at, on })
    }
    const everybody = seats.map((_, seat) => seat)
    const here = everybody.filter((seat) => seats[seat]?.person && !keys.standingIn(seat))
    if (this.#cut === Infinity) {
      for (const seat of here) {
        const since = keys.heldSince(seat)
        if (since !== null && !this.#came.has(seat)) this.#came.set(seat, Math.max(this.#from, since))
        turn(seat, since === null ? now : Math.max(this.#from, since), since !== null)
      }
      this.#first = Math.min(...this.#came.values())
      everybody.filter((seat) => !here.includes(seat)).forEach((seat, i) => {
        const at = this.#first + FOLLOW + EACH * i
        if (now >= at) turn(seat, at, true)
      })
      if (here.length > 1 && here.every((seat) => this.#came.has(seat))) this.#apart ??= Math.max(...this.#came.values()) - this.#first
      if (now >= this.#first + LONGEST || (now >= this.#first + SHORTEST && !here.some((seat) => this.#singing.has(seat)))) {
        this.#cut = now
        for (const seat of everybody) turn(seat, now, false)
      }
    }
    this.#over = this.#first === Infinity ? now > this.#from + WAIT : now > this.#cut + RING
    return changes
  }
}
