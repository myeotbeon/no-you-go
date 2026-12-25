import { drawKeepsake, type Keepsake, SECOND_PAGE } from '../home/keepsake.ts'
import type { Book } from '../show/book.ts'
import { DEAF, type Ears } from '../show/booth.ts'
import { Coach } from '../show/coach.ts'
import { Finale } from '../show/finale.ts'
import { Show } from '../show/show.ts'
import type { Channel, Moment } from '../sim/channel.ts'
import { hello, newScript } from '../sim/script.ts'
import { type Press, Replay, type Take } from '../sim/take.ts'
import { NINE } from '../sim/waves.ts'
import { drawResults, pose, type Results, RESULTS_READY } from '../stage/results.ts'
import { type Chair, onGlass, Stage } from '../stage/stage.ts'
import type { Highlight } from './sight.ts'

export type Lengths = Readonly<Record<string, number>>

/** One thing the big panel can be showing. */
export interface Act {
  /** the narrator's box in the corner */
  readonly title: string
  /** and the one at the other end */
  readonly note: string
  readonly over: boolean
  /** it has made its point: something newer may push it off */
  readonly told: boolean
  /** @param dt milliseconds since the last frame */
  tick(dt: number): void
  draw(ctx: CanvasRenderingContext2D): void
}

/** Plays a take on a stage of its own, forwards, at any speed. */
class Screening {
  readonly stage = new Stage()
  readonly #take: Take
  readonly #replay: Replay
  #next = 0
  #t = 0
  /** what had happened already when it was switched on */
  readonly before: readonly Moment[]
  /** when the ninth cloud was over, if it is */
  ended: number | null = null

  constructor(take: Take, lengths: Lengths, from: number, chairs: readonly (Chair | null)[] = take.seats, check = false) {
    this.#take = take
    this.#replay = check ? new Replay(take, [], hello(lengths)) : new Replay(take, NINE, newScript(lengths))
    chairs.forEach((chair, seat) => this.stage.sit(seat, chair))
    this.stage.touch = chairs.some((chair) => onGlass(chair?.key))
    this.before = this.to(from)
    // Everybody has been sitting there for a while: let the springs come to rest.
    for (let i = 0; i < 30; i++) this.stage.step(0.1, from, this.channel)
  }

  get t(): number {
    return this.#t
  }

  get channel(): Channel {
    return this.#replay.channel
  }

  to(t: number): Moment[] {
    // Whoever has walked away is only sitting there in spirit, until they touch their key again.
    for (let press = this.#take.presses[this.#next]; press && press[0] <= t; press = this.#take.presses[++this.#next]) {
      const [, seat, what] = press
      const chair = this.stage.chairs[seat]
      if (chair?.person && what !== 0 && (chair.away ?? false) !== (what < 0)) this.stage.sit(seat, { ...chair, away: what < 0 })
    }
    const moments: Moment[] = []
    for (const moment of this.#replay.advance(t)) {
      // Nobody listens to the channel any more after the ninth cloud, because from then on all of them may talk.
      if (this.ended !== null) break
      moments.push(moment)
      this.stage.handle(moment, this.channel)
      if (moment.kind === 'end') this.ended = moment.at
    }
    this.stage.step((t - this.#t) / 1000, t, this.channel)
    this.#t = t
    return moments
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.stage.draw(ctx, this.#t, this.channel)
  }
}

/** How far the wall may fall behind the stage before it hurries, ms. */
const BEHIND = 150

export interface Session {
  name: string
  take: Take
  /** how much of it is known already */
  t: number
  /** only the mic check */
  check: boolean
}

/** What is going on at the table. The wall plays it again from the keys alone, a moment later. */
export class LiveAct implements Act {
  readonly told = true
  readonly #name: string
  readonly #take: Take
  readonly #check: boolean
  readonly #screen: Screening
  readonly #coach: Coach
  /** The wall hangs next to the loudspeaker of the stage and has none of its own. */
  ears: Ears = DEAF
  #finale: Finale | null = null
  #known: number
  #finished = false
  #cut = ''
  #warned = false
  /** how many things nobody has heard in this round, whether the wall was there or not */
  lost: number

  /** @param heights the ones to beat: the best of the day, and the squad before */
  constructor({ name, take, t, check }: Session, chairs: readonly (Chair | null)[], heights: { record: number; last: number }, lengths: Lengths) {
    this.#name = check ? 'Mic check!' : name
    this.#take = take
    this.#check = check
    this.#known = t
    this.#screen = new Screening(take, lengths, t, chairs, check)
    this.lost = check ? 0 : this.#screen.before.filter(({ kind }) => kind === 'lost').length
    const { stage } = this.#screen
    stage.record = heights.record
    stage.last = heights.last
    stage.checking = check ? 'now' : null
    stage.cards = stage.altimeter = !check
    if (check) {
      stage.height = 0
      stage.tell('Everybody at once!', t, 9000)
    }
    this.#coach = new Coach(stage, { last: heights.last, crowd: true })
  }

  /** It is all over, and now all of them are talking. */
  get together(): boolean {
    return this.#finale !== null
  }

  /** The two plaques are in the corners, and that is where the last bubble needs all the room there is. */
  get title(): string {
    return this.together ? '' : this.#name
  }

  get note(): string {
    return this.#check || this.together ? '' : this.#cut || `${this.#screen.channel.height.toFixed(1)} of nine clouds`
  }

  get over(): boolean {
    return this.#finished && this.#finale?.over === true
  }

  /** The five of them, still sitting there. */
  get table(): Screening {
    return this.#screen
  }

  hear(t: number, presses: readonly Press[]): void {
    this.#take.presses.push(...presses)
    this.#known = t
  }

  /** The stage has moved on. There is nothing left to wait for. */
  finish(chairs: readonly (Chair | null)[] = []): void {
    this.#known = Infinity
    this.#finished = true
    chairs.forEach((chair, seat) => this.#screen.stage.sit(seat, chair))
  }

  tick(dt: number): void {
    const { t, channel, stage } = this.#screen
    const late = this.#known === Infinity ? t : this.#known - BEHIND
    for (const m of this.#screen.to(Math.max(t, Math.min(this.#known, Math.max(t + dt, late))))) {
      this.ears.hear(m, channel, (seat) => stage.chairs[seat]?.who)
      if (this.#check) continue
      this.#coach.see(m, channel)
      if (m.kind === 'lost') this.lost++
      // Somebody is to blame, and the people behind them would like to know who.
      if (m.kind === 'cross') this.#cut = `${this.#nameOf(m.seats.at(-1) as number)} cut in on ${this.#nameOf(m.seats[0] as number)}`
      if (m.kind === 'clear' || m.kind === 'waveEnd' || m.kind === 'stop') this.#cut = channel.talkers.length > 1 ? this.#cut : ''
    }
    if (this.#screen.ended !== null) this.#finale ??= new Finale(stage, this.#screen.ended, this.#take)
    this.#finale?.tick(channel.now, this.ears)
    // The teammates let go on purpose, all at the same time: that was the mic check.
    if (this.#check && !this.#warned && this.#take.presses.some(([at, seat, what]) => what === 0 && at <= this.#screen.t && !stage.chairs[seat]?.person)) {
      this.#warned = true
      stage.checking = 'over'
      stage.tell('One channel. One at a time.', this.#screen.t, 4000)
    }
  }

  #nameOf(seat: number): string {
    const chair = this.#screen.stage.chairs[seat]
    return chair?.person ? (chair.key ?? 'you') : (chair?.who.toUpperCase() ?? '')
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.#screen.draw(ctx)
  }
}

/** Long enough to read all of it once. */
const RESULTS_FOR = 4600
/** Long enough to find the phone, too. */
export const PHOTO_FOR = 45_000

/** How high they got: the same picture that the five of them are looking at. It comes back after the slow part, for the photo and with their minute on it. */
export class ResultAct implements Act {
  /** the name of the squad is in the picture */
  readonly title = ''
  readonly note: string
  readonly results: Results
  readonly table: Screening
  readonly photo: Keepsake | null
  /** the code hangs next to the picture, where it can be bigger */
  readonly #sheet: Keepsake | null
  #t = 0

  constructor(results: Results, table: Screening, photo: Keepsake | null = null) {
    this.results = results
    this.table = table
    this.photo = photo
    this.#sheet = photo && { ...photo, code: null }
    this.note = photo ? 'Somebody take a picture!' : ''
  }

  /** The second time it stays until the stage has something new, or until everybody must have left. */
  get over(): boolean {
    return this.#t > (this.photo ? PHOTO_FOR : RESULTS_FOR)
  }

  get told(): boolean {
    return this.photo !== null
  }

  tick(dt: number): void {
    this.#t += dt
    pose(this.table.stage, this.results, this.#shown, this.table.t)
    this.table.to(this.table.t + dt)
  }

  /** The second time nothing has to be unfolded again. */
  get #shown(): number {
    return this.photo ? RESULTS_READY + this.#t : this.#t
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.table.draw(ctx)
    drawResults(ctx, this.results, this.#shown, this.table.t)
    if (this.#sheet) drawKeepsake(ctx, this.#sheet, SECOND_PAGE + this.#t, this.table.t)
  }
}

const clockTime = (at: number): string => new Date(at).toTimeString().slice(0, 5)
const BEFORE = 2000
const AFTER = 1700

/** Once more, slowly. */
export class ReplayAct implements Act {
  readonly title: string
  readonly #screen: Screening
  readonly #clash: Highlight['clash']
  readonly #polite: boolean
  readonly #mine: boolean
  readonly #rate: number
  readonly #end: number

  /** @param mine they are still in the room */
  constructor({ at, name, clash, polite, take }: Highlight, mine: boolean, lengths: Lengths) {
    this.#clash = clash
    this.#polite = polite
    this.#mine = mine
    // They know who they are, and their name is on the list next to it. The bubbles that this is about go all the way up.
    this.title = mine ? 'Once more, slowly' : `${clockTime(at)}, ${name}`
    // A moment lasts about three seconds on the wall, whatever it lasted at the table.
    const shown = polite ? 900 : clash.ms
    this.#rate = Math.min(1, Math.max(0.2, shown / 3000))
    this.#end = clash.at + Math.min(clash.ms, 5000)
    this.#screen = new Screening(take, lengths, Math.max(0, clash.at - BEFORE))
    this.#screen.stage.altimeter = false
  }

  get note(): string {
    const { t } = this.#screen
    const { at, ms } = this.#clash
    if (this.#polite) return t < at ? '' : ms < 1 ? 'Both let go. At the same time.' : `Both let go, ${(ms / 1000).toFixed(2)} s apart`
    return t < at ? '' : `${(Math.min(ms, t - at) / 1000).toFixed(2)} s of nobody hearing anybody`
  }

  get over(): boolean {
    return this.#screen.t > this.#end + AFTER
  }

  /** Whoever plays next starts within seconds. The best part is not cut off for that. */
  get told(): boolean {
    return !this.#mine || this.#screen.t > this.#end + 300
  }

  tick(dt: number): void {
    const { t } = this.#screen
    const slow = this.#polite ? Math.abs(t - this.#clash.at) < 450 : t > this.#clash.at - 60 && t < this.#end
    this.#screen.to(t + dt * (slow ? this.#rate : 1))
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.#screen.draw(ctx)
  }
}

/** The same thing the empty stage is doing, for the people who can only see the wall. */
export class IdleAct implements Act {
  readonly title: string
  readonly note = ''
  readonly told = true
  readonly #show: Show
  readonly #ms: number
  #t = 0

  constructor(title: string, book: Book, seed: () => string, lengths: Lengths, ms: number) {
    this.title = title
    this.#ms = ms
    this.#show = new Show({ stage: new Stage(), book, lengths, seed, ears: DEAF }, 0)
  }

  /** Never in the middle of a sentence. */
  get over(): boolean {
    return this.#t > this.#ms && this.#show.scene.name === 'title' && this.#show.scene.channel.talkers.length === 0
  }

  tick(dt: number): void {
    this.#t += dt
    this.#show.tick(this.#t)
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.#show.draw(ctx, this.#t)
  }
}
