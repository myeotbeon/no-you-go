import type { Channel, Moment, Seat } from '../sim/channel.ts'
import type { Name } from '../sim/cast.ts'
import type { Take } from '../sim/take.ts'
import type { Stage } from '../stage/stage.ts'
import type { Book } from './book.ts'

/** Anything a person can hold down: a key, a finger on the glass, a button on a pad. */
export interface Button {
  id: string
  /** what is printed on it */
  label: string
  /** where it is, from 0 on the far left to 1 on the far right */
  x: number
  /** the chair it is on, if it is a finger on a chair */
  seat?: Seat
  /** how far down the picture it is, if it is a finger */
  y?: number
}

export type Cue = 'sit' | 'ready' | 'count' | 'paper' | 'stamp' | 'first' | 'nine' | 'pop' | 'tada'

/** Whoever listens. The booth has loudspeakers; the tests have nobody. */
export interface Ears {
  hear(moment: Moment, channel: Channel, who: (seat: Seat) => Name | undefined): void
  cue(cue: Cue, at: number, height?: number): void
  /** somebody comes in on the last chord, */
  sing(seat: Seat, at: number): void
  /** ...and stops */
  rest(seat: Seat, at: number): void
  /** stop every voice at once */
  silence(at: number): void
  /** 1 while somebody plays; quiet while nobody does, for the sake of the booth next door */
  volume(level: number, at: number): void
}

export const DEAF: Ears = { hear() {}, cue() {}, sing() {}, rest() {}, silence() {}, volume() {} }

export interface Booth {
  readonly stage: Stage
  readonly ears: Ears
  /** how long each recorded line is, ms */
  readonly lengths: Readonly<Record<string, number>>
  readonly book: Book
  /** where somebody who is not here can open this same file; without it there is no code to scan */
  readonly home?: string | undefined
  /** there is a second screen, and it keeps the code of one squad up while the next one plays */
  readonly wall?: boolean
  /** a new seed for every session */
  seed(): string
}

/** A session while it is going on. */
export interface Live {
  /** still growing */
  readonly take: Take
  /** when it began */
  readonly from: number
  /** how many of them have really turned up */
  readonly people: number
  /** nobody is climbing yet: this is only the mic check */
  readonly check: boolean
}

/** One thing the booth can be doing. It says itself what comes next, and nothing else can interrupt it. */
export interface Scene {
  readonly name: 'title' | 'demo' | 'join' | 'check' | 'play' | 'result'
  /** the microphone everybody is on */
  readonly channel: Channel
  /** set once this scene is over */
  readonly next: Scene | null
  readonly live: Live | null
  /** what is going on, for somebody who cannot see the picture. Empty while there is nothing that the page has not said already */
  readonly words: string
  press(button: Button, at: number): void
  release(id: string, at: number): void
  tick(now: number): void
  draw(ctx: CanvasRenderingContext2D, now: number): void
  /** Everybody has gone, and it will not go on. The last chance to write something down. */
  abandon(now: number): void
}
