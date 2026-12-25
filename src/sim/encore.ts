import type { Seat } from './channel.ts'
import type { Take } from './take.ts'

/** how long they get to find out that this once they may, ms */
const WAIT = 3800
/** A finger that is still down from the ninth cloud knows nothing about it yet. It comes in when the sign could have been read, */
const READ = 1200
/** ...and by now everybody could have found their key as well. Until then, nobody who only taps ends it for the others. */
const FOUND = 2400
/** Whoever stays on their key for this long means it. Everything shorter is somebody who hammers. */
const MEANT = 400
/** The teammates come in behind the first person, one after the other. */
const FOLLOW = 160
const EACH = 110
/** It does not stop before the word is out, and nobody has to hold it longer than a breath. */
const SHORTEST = 900
const LONGEST = 2700
/** ...and then it rings, ms. */
const RING = 500

/** Somebody comes in on the chord, or drops out of it. */
export interface Change {
  seat: Seat
  at: number
  on: boolean
}

/**
 * After the ninth cloud, the thing that was wrong all the time: everybody at once. It does not count for anything.
 *
 * All of it follows from the list of presses and nothing else, to the millisecond. So it is the same chord for everybody
 * who has the list, however often they look, and wherever they begin.
 */
export class Encore {
  readonly #from: number
  readonly #zero: number
  readonly #presses: Take['presses']
  /** how many of the presses have been looked at */
  #known = 0
  /** the seats with a person in them. In every other one is a teammate, or somebody who keeps the chair warm */
  readonly #here: boolean[]
  readonly #down: boolean[]
  /** who is in it right now, and since when */
  readonly #singing = new Map<Seat, number>()
  /** who has come in at all */
  readonly #came = new Set<Seat>()
  readonly #meant = new Set<Seat>()
  readonly #changes: Change[] = []
  #first = Infinity
  #letGoAt = 0
  #end = Infinity
  #now = -Infinity
  #apart: number | null = null
  #whole = false

  /**
   * @param from when the ninth cloud was over
   * @param take what everybody has done; it may still be growing
   * @param zero when the take began, on the clock of `from`
   */
  constructor(from: number, { seats, presses }: Pick<Take, 'seats' | 'presses'>, zero = 0) {
    this.#from = from
    this.#zero = zero
    this.#presses = presses
    this.#here = seats.map(({ person }) => person)
    this.#down = seats.map(() => false)
  }

  /** It is quiet again. Or nobody has touched a key at all. */
  get over(): boolean {
    return this.#now > this.#end + (this.#first < Infinity ? RING : 0)
  }

  /** when all of them have stopped, if there was anything to stop */
  get landed(): number | null {
    return this.#first < Infinity && this.#end < Infinity ? this.#end : null
  }

  /** Were all the seats in it at the same moment? */
  get whole(): boolean {
    return this.#whole
  }

  /** how many of them are people */
  get people(): number {
    return this.#here.filter(Boolean).length
  }

  /** ms between the first person and the last, once all of them have come in; null for somebody alone, and as long as one is missing */
  get apart(): number | null {
    return this.#apart
  }

  /** Everything since the last time, in the order in which it happened. */
  advance(now: number): Change[] {
    for (let press = this.#presses[this.#known]; press && this.#zero + press[0] <= now; press = this.#presses[++this.#known]) {
      const [t, seat, what] = press
      const at = this.#zero + t
      this.#runTo(at)
      if (this.#end < Infinity) continue
      this.#down[seat] = what === 1
      if (what !== 0) this.#here[seat] = what === 1
      if (what === 1) {
        if (at > this.#from) this.#enter(seat, at)
        continue
      }
      const since = this.#singing.get(seat)
      if (since === undefined) continue
      this.#letGoAt = at
      if (at - since >= MEANT) this.#meant.add(seat)
      if (what === 0) this.#turn(seat, at, false)
    }
    this.#runTo(now)
    this.#now = now
    return this.#changes.splice(0)
  }

  /** Everything that happens by itself until then. */
  #runTo(to: number): void {
    while (this.#end === Infinity) {
      const [at, seat] = this.#due()
      if (at > to) return
      if (seat === null) {
        this.#end = at
        for (const each of this.#here.keys()) this.#turn(each, at, false)
      } else if (this.#here[seat]) this.#enter(seat, at)
      else this.#turn(seat, at, true)
    }
  }

  /** What comes next if nobody touches anything: a seat that comes in, or none, and then it is over. */
  #due(): [at: number, seat: Seat | null] {
    const [from, first] = [this.#from, this.#first]
    const people = [...this.#here.keys()].filter((seat) => this.#here[seat])
    const comes: [number, Seat | null][] = []
    let behind = 0
    for (const [seat, here] of this.#here.entries()) {
      const at = here ? (this.#down[seat] ? from + READ : Infinity) : first + FOLLOW + EACH * behind++
      if (!this.#singing.has(seat)) comes.push([at, seat])
    }
    const holding = people.some((seat) => this.#singing.has(seat))
    const answered = people.every((seat) => this.#meant.has(seat)) ? this.#letGoAt : Math.max(this.#letGoAt, from + FOUND)
    comes.push([first === Infinity ? from + WAIT : Math.min(first + LONGEST, holding ? Infinity : Math.max(first + SHORTEST, answered)), null])
    return comes.reduce((a, b) => (b[0] < a[0] ? b : a))
  }

  #enter(seat: Seat, at: number): void {
    this.#first = Math.min(this.#first, at)
    this.#came.add(seat)
    this.#turn(seat, at, true)
    if (this.people > 1 && this.#here.every((here, other) => !here || this.#came.has(other))) this.#apart ??= at - this.#first
  }

  #turn(seat: Seat, at: number, on: boolean): void {
    if (on !== this.#singing.has(seat)) this.#changes.push({ seat, at, on })
    if (on) this.#singing.set(seat, at)
    else this.#singing.delete(seat)
    if (this.#singing.size === this.#here.length) this.#whole = true
  }
}
