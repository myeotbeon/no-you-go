import { howLong, type Mood, THROATS } from '../../src/sound/mouth.ts'
import { KEY } from './key.ts'

/** One continuous piece of film. It is told the time of the whole film and knows itself when it began. */
export interface Shot {
  /** called sixty times per second of film, in order, from its first moment to its last */
  tick(now: number): void
  draw(ctx: CanvasRenderingContext2D, now: number): void
  /** resolves when everything the next picture needs is there */
  ready?(): Promise<void>
  /** sound that was recorded somewhere else */
  readonly tapes?: readonly Tape[]
}

export interface Tape {
  url: string
  /** when it starts in the film, ms */
  at: number
  /** where it starts on the tape, ms */
  from: number
  ms: number
}

/** The lower corner in which the narrator turns up, and how wide its bubble may get there. */
export interface Corner {
  side: 'left' | 'right'
  room: number
}

export interface Line {
  text: string
  at: number
  ms: number
  mood: Mood
  corner: Corner
}

/** Something to read, on a piece of paper that is stuck onto the picture. */
export interface Strip {
  text: string
  at: number
  ms: number
  x: number
  y: number
  yellow: boolean
}

/** One shot in the cutting room: what happens in it, written down one thing after the other. */
export class Cut {
  readonly from: number
  readonly make: (cut: Cut) => Shot
  /** what the narrator says over it */
  readonly lines: Line[] = []
  /** the game holds its breath while the narrator explains it: there is only one channel */
  readonly stops: { at: number; ms: number }[] = []
  readonly strips: Strip[] = []
  now: number
  #corner: Corner = { side: 'left', room: 900 }

  constructor(from: number, make: (cut: Cut) => Shot) {
    this.from = this.now = from
    this.make = make
  }

  get to(): number {
    return this.now
  }

  wait(ms: number): this {
    this.now += ms
    return this
  }

  /** The next thing does not happen before the shot has run for this long. */
  until(ms: number): this {
    this.now = Math.max(this.now, this.from + ms)
    return this
  }

  /** From here on the narrator looks in from this side. */
  corner(side: Corner['side'], room = 900): this {
    this.#corner = { side, room }
    return this
  }

  /** A strip of paper, from now on. Nothing waits for it. */
  strip(text: string, ms: number, x = 58, y = 82, yellow = false): this {
    this.strips.push({ text, at: this.now, ms, x, y, yellow })
    return this
  }

  /** The narrator, over the picture. The next thing waits until it is out. */
  say(text: string, after = 200, mood: Mood = {}): this {
    const ms = howLong(text, THROATS[KEY], mood)
    this.lines.push({ text, at: this.now, ms, mood, corner: this.#corner })
    this.now += ms + after
    return this
  }

  /** The narrator, and nobody else: the picture stands still until the sentence is out. */
  halt(text: string, before = 120, after = 160): this {
    const at = this.now
    this.wait(before).say(text, after)
    this.stops.push({ at, ms: this.now - at })
    return this
  }

  /** from the time of the film to the time of what is going on in this shot, which begins at 0 */
  inside(film: number): number {
    return this.stops.reduce((t, { at, ms }) => t - Math.min(ms, Math.max(0, film - at)), film - this.from)
  }

  /** ...and back */
  outside(own: number): number {
    return this.stops.reduce((t, { at, ms }) => (t > at ? t + ms : t), own + this.from)
  }
}

export class Reel {
  readonly cuts: Cut[] = []

  get end(): number {
    return this.cuts.at(-1)?.to ?? 0
  }

  cut(make: (cut: Cut) => Shot, write: (cut: Cut) => void): this {
    const cut = new Cut(this.end, make)
    write(cut)
    this.cuts.push(cut)
    return this
  }

  get lines(): Line[] {
    return this.cuts.flatMap((cut) => cut.lines)
  }

  get strips(): Strip[] {
    return this.cuts.flatMap((cut) => cut.strips)
  }
}
