import { NAMES } from '../sim/cast.ts'
import type { Seat } from '../sim/channel.ts'
import type { Press, Take, Taken } from '../sim/take.ts'

/**
 * A minute as one whole number. Who sat where, and when each key went down and up, is all it takes to play it again.
 * Every piece is one digit of the number, and every digit has a base of its own, so nothing is wasted on commas.
 * Printed in decimal it goes into a QR code almost without loss: three digits take ten bits there.
 */
class Pen {
  #number = 0n
  #unit = 1n

  digit(value: number, base: number): void {
    this.#number += BigInt(value) * this.#unit
    this.#unit *= BigInt(base)
  }

  /** Short for a value around the base, longer for a big one. */
  stretch(value: number, base: number): void {
    this.digit(value % base, base)
    let rest = Math.floor(value / base)
    for (; rest >= 3; rest -= 3) this.digit(3, 4)
    this.digit(rest, 4)
  }

  text(text: string, [first, count]: Alphabet): void {
    this.digit(text.length, 64)
    for (const letter of text) this.digit(letter.charCodeAt(0) - first, count)
  }

  get number(): bigint {
    return this.#number
  }
}

/** Reads the digits in the order in which they were written. */
class Reader {
  #left: bigint

  constructor(number: bigint) {
    this.#left = number
  }

  digit(base: number): number {
    const digit = this.#left % BigInt(base)
    this.#left /= BigInt(base)
    return Number(digit)
  }

  stretch(base: number): number {
    let value = this.digit(base)
    for (let more = 3; more === 3;) value += base * (more = this.digit(4))
    return value
  }

  text([first, count]: Alphabet): string {
    return Array.from({ length: this.digit(64) }, () => String.fromCharCode(first + this.digit(count))).join('')
  }

  get done(): boolean {
    return this.#left === 0n
  }
}

type Alphabet = readonly [first: number, count: number]
/** What can be printed on a key. */
const KEYS: Alphabet = [32, 95]
const PRESSES = 4096
/** No code that a camera can read holds more digits than this. */
export const DIGITS = 5000
/** Somebody will cut the end off a link one day. */
const CHECK = 999_983n

/** The order in which a seat goes up and down needs no space: after down comes up. Only walking away has to be mentioned. */
const presses = (seats: readonly Seat[], gaps: readonly number[], away: ReadonlySet<number>): Press[] => {
  const down = new Set<Seat>()
  let at = 0
  return seats.map((seat, i): Press => {
    at += gaps[i] as number
    if (away.has(i)) {
      down.delete(seat)
      return [at, seat, -1]
    }
    if (down.delete(seat)) return [at, seat, 0]
    down.add(seat)
    return [at, seat, 1]
  })
}

/** @param build the rules it was played by, in hexadecimal; the first four digits are kept */
export function numberOf({ seed, seats, presses: keys }: Take, build: string): bigint | null {
  const pen = new Pen()
  pen.digit(Number.parseInt(build.slice(0, 4), 16) || 0, 65_536)
  const short = /^[0-9a-f]{12}$/.test(seed)
  pen.digit(short ? 1 : 0, 2)
  if (short) for (const half of [seed.slice(0, 6), seed.slice(6)]) pen.digit(Number.parseInt(half, 16), 2 ** 24)
  else pen.text(seed, KEYS)
  for (const { who, person, key = '' } of seats) {
    pen.digit(NAMES.indexOf(who), NAMES.length)
    pen.digit(person ? 1 : 0, 2)
    if (person) pen.text(key, KEYS)
  }
  const people = seats.flatMap(({ person }, seat) => (person ? [seat] : []))
  if (people.length === 0 || keys.length >= PRESSES) return null
  const gaps = keys.map(([at], i) => at - (keys[i - 1]?.[0] ?? 0))
  const usual = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length)
  const size = Math.max(4, Math.min(12, Math.round(Math.log2(Math.max(1, usual * 0.7)))))
  const away = keys.flatMap(([, , what], i) => (what === -1 ? [i] : []))
  pen.digit(size, 16)
  pen.digit(keys.length, PRESSES)
  pen.digit(Math.min(away.length, 63), 64)
  for (const i of away) pen.digit(i, keys.length)
  for (const [i, [, seat]] of keys.entries()) {
    pen.digit(people.indexOf(seat), people.length)
    pen.stretch(gaps[i] as number, 2 ** size)
  }
  const { number } = pen
  // Better no code at all than one with somebody else's minute in it.
  const again = presses(keys.map(([, seat]) => seat), gaps, new Set(away))
  return JSON.stringify(again) === JSON.stringify(keys) ? number * CHECK + (number % CHECK) : null
}

/** @returns null if this is not a minute, or not all of it */
export function minuteOf(number: bigint): { take: Take; build: string } | null {
  if (number <= 0n || number % CHECK !== (number / CHECK) % CHECK) return null
  const reader = new Reader(number / CHECK)
  const build = reader.digit(65_536).toString(16).padStart(4, '0')
  const seed = reader.digit(2) === 1 ? [0, 1].map(() => reader.digit(2 ** 24).toString(16).padStart(6, '0')).join('') : reader.text(KEYS)
  const seats = Array.from({ length: 5 }, (): Taken => {
    const who = NAMES[reader.digit(NAMES.length)] as Taken['who']
    return reader.digit(2) === 1 ? { who, person: true, key: reader.text(KEYS) } : { who, person: false }
  })
  const people = seats.flatMap(({ person }, seat) => (person ? [seat] : []))
  if (people.length === 0) return null
  const size = 2 ** reader.digit(16)
  const count = reader.digit(PRESSES)
  const away = new Set(Array.from({ length: reader.digit(64) }, () => (count > 0 ? reader.digit(count) : 0)))
  const order: Seat[] = []
  const gaps: number[] = []
  for (let i = 0; i < count; i++) {
    order.push(people[reader.digit(people.length)] as Seat)
    gaps.push(reader.stretch(size))
  }
  return reader.done ? { build, take: { seed, seats, presses: presses(order, gaps, away) } } : null
}
