import { drawKeepsake, keep, type Keepsake, SECOND_PAGE } from '../home/keepsake.ts'
import { rng } from '../kernel/rng.ts'
import { castFour, type Name, NAMES } from '../sim/cast.ts'
import { Channel, type Moment, type Script, type Seat, type Sitting } from '../sim/channel.ts'
import { advice, lesson, type Report, Reporter, squadName, verdicts } from '../sim/report.ts'
import { hello, newScript, textOf } from '../sim/script.ts'
import { type Press, type Take, type Taken, withoutYou } from '../sim/take.ts'
import { NINE } from '../sim/waves.ts'
import { drawInvite, drawResults, pose, type Results, RESULTS_READY, RESULTS_STAY } from '../stage/results.ts'
import { type Chair, H, onGlass, type Stage } from '../stage/stage.ts'
import { type Book, printed, type Table, tableOf } from './book.ts'
import type { Booth, Button, Cue, Live, Scene } from './booth.ts'
import { Coach } from './coach.ts'
import { Finale } from './finale.ts'

declare const __BUILD__: string
/** A take can only be played again by the rules it was played with. */
export const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev'

const MIDDLE: Seat = 2
const EVERY_SEAT: readonly Seat[] = [0, 1, 2, 3, 4]
/** how loud the booth talks to itself */
const ASIDE = 0.25

/** What every scene does with what happens on the channel: show it, and let it be heard. */
abstract class OnAir implements Scene {
  abstract readonly name: Scene['name']
  abstract readonly channel: Channel
  protected readonly booth: Booth
  #next: Scene | null = null

  protected constructor(booth: Booth) {
    this.booth = booth
  }

  press(_: Button, __: number): void {}
  release(_: string, __: number): void {}
  abstract tick(now: number): void

  get next(): Scene | null {
    return this.#next
  }

  /** a session that is being played right now */
  get live(): Live | null {
    return null
  }

  get words(): string {
    return this.booth.stage.told
  }

  protected air(now: number): Moment[] {
    const { stage, ears } = this.booth
    const moments = this.channel.advance(now)
    for (const moment of moments) {
      stage.handle(moment, this.channel)
      ears.hear(moment, this.channel, (seat) => stage.chairs[seat]?.who)
    }
    return moments
  }

  draw(_: CanvasRenderingContext2D, __: number): void {}

  abandon(_: number): void {}

  /** Every scene builds the next one itself. Voices do not carry over. */
  protected leave(at: number, next: () => Scene): void {
    if (this.#next) return
    this.booth.ears.silence(at)
    this.#next = next()
  }
}

const everybody = (chairs: readonly (Chair | null)[], spare: Name): Sitting[] => chairs.map((chair) => ({ who: chair?.who ?? spare, person: true }))

/** Two of them start at the same moment. That is the name of the game, and all of its rules. */
export class Title extends OnAir {
  readonly name = 'title'
  readonly channel: Channel
  readonly #from: number
  readonly #spare: Name
  #act = 0

  constructor(booth: Booth, now: number) {
    super(booth)
    const { stage } = booth
    const seed = booth.seed()
    const four = castFour(rng(seed))
    // Whoever says the title stands up a little, and Essay is so tall that it would hide its eyes.
    const tall = four.indexOf('essay')
    if (tall === 1 || tall === 2) four.push(...four.splice(tall, 1))
    this.#spare = NAMES.find((n) => !four.includes(n)) as Name
    this.#from = now
    stage.clear()
    stage.hush()
    stage.checking = null
    booth.ears.volume(ASIDE, now)
    stage.room = 0
    stage.height = 0
    stage.cards = stage.altimeter = false
    for (const seat of EVERY_SEAT) stage.sit(seat, seat === MIDDLE ? null : { who: four[seat < MIDDLE ? seat : seat - 1] as Name, person: false })
    const lines: Script = (who, urgent, r) => {
      const seat = stage.chairs.findIndex((chair) => chair?.who === who)
      return seat === 1 || seat === 3 ? { line: seat === 1 ? 'title-0' : 'title-1', ms: 60_000 } : hello(booth.lengths)(who, urgent, r)
    }
    this.channel = new Channel(everybody(stage.chairs, this.#spare), [], lines, seed, now)
  }

  override get words(): string {
    return ''
  }

  override press(button: Button, at: number): void {
    this.leave(at, () => new Join(this.booth, button, at))
  }

  tick(now: number): void {
    const { stage } = this.booth
    const t = now - this.#from
    const acts: [number, () => void][] = [
      [700, () => {
        stage.title = true
        this.channel.down(1, now)
        this.channel.down(3, now + 40)
      }],
      [1700, () => stage.tell('Five teammates. One voice channel.', now, 2700)],
      [4600, () => stage.tell(`One to five of you. One ${stage.touch ? 'finger' : 'key'} each.`, now, 2700)],
      [7400, () => {
        this.channel.up(1, now)
        this.channel.up(3, now + 90)
      }],
      [7600, () => (stage.title = false)],
    ]
    for (let act = acts[this.#act]; act && t >= act[0]; act = acts[++this.#act]) act[1]()
    this.air(now)
    if (t > 8700) this.leave(now, () => new Demo(this.booth, now, this.#spare))
  }
}

/** What is on the chair of whoever is only showing it. */
const anybody = ({ touch }: Stage): string => (touch ? 'TOUCH' : 'ANY KEY')

/** Twelve seconds of somebody else playing, for whoever is standing behind and wondering. */
export class Demo extends OnAir {
  readonly name = 'demo'
  readonly channel: Channel
  #holding = false
  #goAt = Infinity
  #letGoAt = Infinity
  #lesson = 0
  readonly #breathing = new Set<Seat>()

  constructor(booth: Booth, now: number, spare: Name) {
    super(booth)
    const { stage } = booth
    stage.clear()
    stage.hush()
    stage.sit(MIDDLE, { who: spare, person: true, key: anybody(stage) })
    stage.cards = stage.altimeter = true
    stage.height = null
    this.channel = new Channel(stage.chairs as Chair[], [NINE[2], NINE[4]] as (typeof NINE)[number][], newScript(booth.lengths), booth.seed(), now)
  }

  override get words(): string {
    return ''
  }

  override press(button: Button, at: number): void {
    this.leave(at, () => new Join(this.booth, button, at))
  }

  tick(now: number): void {
    const { stage } = this.booth
    const me = this.channel
    if (this.#holding && now >= this.#letGoAt) {
      me.up(MIDDLE, now)
      this.#holding = false
      this.#letGoAt = Infinity
      stage.tell('Let go, and they can go.', now)
    } else if (!this.#holding && now >= this.#goAt && me.hand(MIDDLE).length > 0) {
      me.down(MIDDLE, now)
      this.#holding = true
      this.#goAt = Infinity
    }
    for (const m of this.air(now)) {
      if (m.kind === 'inhale') this.#breathing.add(m.seat)
      if (m.kind === 'talk' || m.kind === 'swallow') this.#breathing.delete(m.seat)
      if ((m.kind === 'heard' || m.kind === 'lost') && m.seat === MIDDLE) this.#holding = false
      // First it does what everybody does first. Then it does it right.
      if (m.kind === 'talk' && m.seat !== MIDDLE && this.#lesson === 0 && me.hand(MIDDLE).length > 0) {
        this.#lesson = 1
        this.#goAt = now + 260
      }
      if (m.kind === 'talk' && m.seat === MIDDLE && this.#lesson === 2) {
        this.#lesson = 3
        stage.tell(`Hold your ${stage.touch ? 'finger down' : 'key'} to talk.`, now)
      }
      if (m.kind === 'cross' && m.seats.includes(MIDDLE)) {
        if (this.#lesson === 1) {
          this.#lesson = 2
          stage.tell('Two at once? Nobody hears either.', now, 2400, 'bad')
          this.#letGoAt = now + 1700
        } else this.#letGoAt = now + 260
      }
      if (this.#lesson !== 0 && (m.kind === 'clear' || m.kind === 'swallow' || m.kind === 'deal') && me.talkers.length === 0 && this.#breathing.size === 0) this.#goAt = now + 240
      if (m.kind === 'inhale' && m.seat !== MIDDLE && !this.#holding) this.#goAt = Infinity
    }
    if (me.done) this.leave(now, () => new Title(this.booth, now))
  }

  /** Without this it looks as if somebody else is already playing. */
  override draw(ctx: CanvasRenderingContext2D, now: number): void {
    drawInvite(ctx, this.booth.stage.touch ? 'No, You Go. Hold a finger here to play.' : 'No, You Go. Hold any key to play.', now, 0)
  }
}

/** Somebody pressed something. They have a chair now, and a few seconds to bring their friends. */
export class Join extends OnAir {
  readonly name = 'join'
  readonly channel: Channel
  readonly #owners = new Map<string, { seat: Seat; x: number }>()
  readonly #held = new Set<string>()
  readonly #from: number
  #until: number
  #heard = false
  /** the same person with the same key: they know all this */
  readonly #again: boolean

  /**
   * @param friends everybody else who is already holding a key
   * @param stays the seat of a teammate they have just been told something about
   */
  constructor(booth: Booth, first: Button, at: number, { again = false, friends = [], stays = null }: { again?: boolean; friends?: readonly Button[]; stays?: Seat | null } = {}) {
    super(booth)
    this.#again = again
    const { stage } = booth
    const seed = booth.seed()
    let old: Name | undefined
    const taken = stage.chairs.flatMap((chair) => (chair ? [chair.who] : []))
    if (new Set(taken).size < 4 || stage.chairs.some((chair) => chair?.person && chair.key !== anybody(stage))) {
      // After a session: a new table, except for the one they have something to try out on.
      const mine = first.seat ?? MIDDLE
      old = stays === null || stays === mine ? undefined : stage.chairs[stays]?.who
      const fresh = castFour(rng(seed)).filter((who) => who !== old)
      for (const seat of EVERY_SEAT) stage.sit(seat, seat === mine ? null : { who: seat === stays && old ? old : (fresh.pop() as Name), person: false })
    }
    stage.clear()
    stage.title = false
    stage.room = 0
    stage.height = 0
    stage.cards = stage.altimeter = false
    const sitting = stage.chairs.map((chair) => chair?.who)
    const spare = rng(seed).shuffle(NAMES).find((n) => !sitting.includes(n)) as Name
    for (const seat of EVERY_SEAT) stage.sit(seat, { who: stage.chairs[seat]?.who ?? spare, person: false })
    this.channel = new Channel(everybody(stage.chairs, spare), [], hello(booth.lengths), seed, at)
    this.#from = at
    this.#until = at + 7000
    booth.ears.volume(1, at)
    this.#claim(first, first.seat ?? MIDDLE, at)
    this.press(first, at)
    if (old) stage.tell(`${old.toUpperCase()} stayed. You know what to do.`, at, 3000)
    else if (!again) stage.tell('Keep holding until the last word.', at, 3000)
    for (const friend of friends) this.press(friend, at)
  }

  #claim(button: Button, seat: Seat, at: number): void {
    const { stage, ears } = this.booth
    this.#owners.set(button.id, { seat, x: button.x })
    stage.sit(seat, { who: (stage.chairs[seat] as Chair).who, person: true, key: button.label })
    ears.cue('sit', at)
  }

  /** People sit the way their fingers lie on the keyboard, as far as the free chairs allow it. A finger on a chair has chosen one. */
  #seatFor({ x, seat: chosen }: Button): Seat | null {
    const { chairs } = this.booth.stage
    if (chosen !== undefined) return chairs[chosen]?.person ? null : chosen
    const free = EVERY_SEAT.filter((seat) => !chairs[seat]?.person)
    const wrong = (seat: Seat): number => [...this.#owners.values()].filter((o) => (o.x - x) * (o.seat - seat) < 0).length
    return free.sort((a, b) => wrong(a) - wrong(b) || Math.abs(a - MIDDLE) - Math.abs(b - MIDDLE))[0] ?? null
  }

  override press(button: Button, at: number): void {
    if (!this.#owners.has(button.id)) {
      const seat = this.#seatFor(button)
      if (seat === null) return
      this.#claim(button, seat, at)
      this.#until = Math.max(this.#until, at + 3200)
      this.booth.stage.tell(this.#owners.size === EVERY_SEAT.length ? 'All five of you!' : `${this.#owners.size} of you. Anybody else?`, at, 3000)
    }
    this.#held.add(button.id)
    this.channel.down((this.#owners.get(button.id) as { seat: Seat }).seat, at)
  }

  override release(id: string, at: number): void {
    this.#held.delete(id)
    const owner = this.#owners.get(id)
    if (owner) this.channel.up(owner.seat, at)
  }

  tick(now: number): void {
    const { stage } = this.booth
    for (const m of this.air(now)) {
      if (m.kind === 'cross') stage.tell('Two at once? Nobody hears either.', now, 1800, 'bad')
      if (m.kind === 'stop' && !m.over && !this.#heard) stage.tell('Hold it until the last word.', now, 2200, 'bad')
      if (m.kind === 'heard' && !this.#heard) {
        this.#heard = true
        this.#until = Math.min(this.#until, now + (this.#again ? 1200 : 3600))
        stage.tell(`Heard! Got friends? One ${stage.touch ? 'finger' : 'key'} each.`, now, 3600, 'good')
      }
    }
    stage.clock(this.#from, this.#until)
    if (now < this.#until) return
    const owners = new Map([...this.#owners].map(([id, o]) => [id, o.seat]))
    const alone = this.#again && owners.size === 1
    this.leave(now, () => (alone ? new Play(this.booth, owners, this.#held, new Set(owners.values()), now) : new Check(this.booth, owners, this.#held, now)))
  }
}

/** Everybody talks at the same time, once, on purpose. Nobody has to be told the rule after that. It is a roll call as well. */
export class Check extends OnAir {
  readonly name = 'check'
  readonly channel: Channel
  readonly #owners: ReadonlyMap<string, Seat>
  readonly #held: Set<string>
  readonly #from: number
  readonly #take: Take
  #loudAt = Infinity
  #over = Infinity
  /** who has answered */
  readonly #here = new Set<Seat>()

  constructor(booth: Booth, owners: ReadonlyMap<string, Seat>, held: ReadonlySet<string>, now: number) {
    super(booth)
    this.#owners = owners
    this.#held = new Set(held)
    this.#from = Math.round(now)
    const { stage } = booth
    stage.clear()
    stage.checking = 'now'
    // The teammates have keys as well, this once. Somebody has to tell them when.
    this.#take = { seed: booth.seed(), seats: everybody(stage.chairs, 'um'), presses: [] }
    this.channel = new Channel(this.#take.seats, [], hello(booth.lengths), this.#take.seed, this.#from)
    for (const id of held) this.press({ id, label: '', x: 0 }, now)
    stage.tell(owners.size === 1 ? 'Mic check! All at once. Hold!' : 'Mic check! Everybody hold!', now, 9000)
    booth.ears.cue('ready', now)
  }

  override get live(): Live {
    return { take: this.#take, from: this.#from, people: this.#owners.size, check: true }
  }

  #key(seat: Seat, what: 1 | 0, at: number): void {
    this.#take.presses.push([Math.max(Math.round(at), this.channel.now) - this.#from, seat, what])
    if (what === 1) this.channel.down(seat, at)
    else this.channel.up(seat, at)
  }

  override press({ id }: Button, at: number): void {
    const seat = this.#owners.get(id) ?? (this.#owners.size === 1 ? [...this.#owners.values()][0] : undefined)
    if (seat === undefined) return
    // Also when the check is over already: the next scene takes over every key that is still down.
    this.#held.add(id)
    this.#here.add(seat)
    if (this.#over === Infinity) this.#key(seat, 1, at)
  }

  override release(id: string, at: number): void {
    this.#held.delete(id)
    const seat = this.#owners.get(id) ?? (this.#owners.size === 1 ? [...this.#owners.values()][0] : undefined)
    if (seat !== undefined && this.#over === Infinity) this.#key(seat, 0, at)
  }

  tick(now: number): void {
    const { stage } = this.booth
    const people = [...new Set(this.#owners.values())]
    const holding = new Set([...this.#held].map((id) => this.#owners.get(id) ?? people[0]))
    if (this.#loudAt === Infinity && (now > this.#from + 4200 || (now > this.#from + 500 && people.every((seat) => holding.has(seat))))) {
      this.#loudAt = now
      // Whoever was first has said their hello already. Once more, with everybody.
      for (const seat of people) if (holding.has(seat)) this.#key(seat, 1, now)
      EVERY_SEAT.filter((seat) => !people.includes(seat)).forEach((seat, i) => this.#key(seat, 1, now + 1 + i))
    }
    if (this.#over === Infinity && now > this.#loudAt + 1500) {
      this.#over = now
      for (const seat of EVERY_SEAT) this.#key(seat, 0, now)
      stage.checking = 'over'
      stage.tell('Let go! Now one at a time.', now, 1800)
    }
    this.air(now)
    if (now > this.#over + 1800) this.leave(now, () => new Play(this.booth, this.#owners, this.#held, this.#here, now))
  }
}

/** Somebody who has had something to say for this long, and has not even tried, is at another booth by now. */
const GONE_AFTER = 11_000
/** With a key down it may be a bag, or a beginner who is being told to let go. They get this long. */
const LEANS_FOR = 16_000
/** ...and if somebody new holds a key, a chair is free much sooner. */
const FREE_AFTER = 5000
/** Holding a key for this long after the last word: they are waiting for more to come out. */
const STUCK_AFTER = 700
/** No finger has gone down or up for this long, not even for the last chord: they have left. */
const NOBODY_FOR = 25_000

/** Nine clouds, about a minute, and then once more everybody at the same time. */
export class Play extends OnAir {
  readonly name = 'play'
  readonly channel: Channel
  readonly #owners: ReadonlyMap<string, Seat>
  readonly #take: Take
  readonly #from: number
  /** Who is a person at the moment. What a teammate does on somebody's chair is not that person's fault, and no lesson for anybody. */
  readonly #present: Taken[]
  readonly #reporter: Reporter
  readonly #down = new Map<Seat, Set<string>>()
  /** keys that came later, and the chairs they were given */
  readonly #guests = new Map<string, Seat>()
  /** how long each person could have said something and did not, ms */
  readonly #idle = new Map<Seat, number>()
  /** how long each of them has been holding a key that has nothing more to give, ms */
  readonly #stuck = new Map<Seat, number>()
  #last: number
  /** when one of their fingers last went down or up */
  #moved: number
  readonly #coach: Coach
  #finale: Finale | null = null
  /** the chairs of those who have played. Whoever only joins in on the last chord has not */
  #squad: readonly Seat[] | null = null

  /**
   * @param held keys that are still down from before; nobody has to press again
   * @param here seats that have answered the roll call
   */
  constructor(booth: Booth, owners: ReadonlyMap<string, Seat>, held: ReadonlySet<string>, here: ReadonlySet<Seat>, now: number) {
    super(booth)
    const { stage } = booth
    this.#owners = owners
    this.#from = Math.round(now)
    this.#take = { seed: booth.seed(), seats: stage.chairs.map((chair) => ({ ...(chair as Chair) })), presses: [] }
    this.#present = this.#take.seats.map((sitting) => ({ ...sitting }))
    this.#reporter = new Reporter(this.#present, this.#from)
    this.channel = new Channel(this.#take.seats, NINE, newScript(booth.lengths), this.#take.seed, this.#from)
    for (const seat of owners.values()) this.#idle.set(seat, 0)
    this.#last = this.#moved = now
    stage.clear()
    stage.hush()
    stage.height = null
    stage.cards = stage.altimeter = true
    stage.checking = null
    // A key that somebody brushed against while sitting down is not a friend. A teammate keeps the chair warm until it is pressed again.
    if (here.size > 0) for (const seat of this.#idle.keys()) if (!here.has(seat)) this.#leave(seat, now)
    const table = tableOf(this.#people)
    stage.record = booth.book.board(table)[0]?.height ?? 0
    stage.last = booth.book.last(table)?.height ?? 0
    this.#coach = new Coach(stage, { last: stage.last })
    for (const id of held) this.press({ id, label: '', x: 0 }, now)
  }

  override get live(): Live {
    return { take: this.#take, from: this.#from, people: this.#people, check: false }
  }

  /** Everybody who is playing, or has played. */
  get #players(): readonly Seat[] {
    if (this.#squad) return this.#squad
    const played = new Set(this.#take.presses.flatMap(([, seat, what]) => (what === 1 ? [seat] : [])))
    return [...this.#idle.keys()].filter((seat) => played.has(seat) || !this.channel.standingIn(seat))
  }

  get #people(): number {
    return Math.max(1, this.#players.length)
  }

  #sits(seat: Seat, person: boolean): void {
    this.#present[seat] = { ...(this.#take.seats[seat] as Taken), person }
  }

  #leave(seat: Seat, now: number): void {
    const { stage } = this.booth
    this.#idle.set(seat, Math.max(GONE_AFTER, this.#idle.get(seat) ?? 0))
    this.#log(now, seat, -1)
    this.#sits(seat, false)
    this.channel.standIn(seat, now)
    stage.sit(seat, { ...(stage.chairs[seat] as Chair), away: true, leans: this.#holds(seat) })
  }

  /** There is something on one of their keys. */
  #holds(seat: Seat): boolean {
    return (this.#down.get(seat)?.size ?? 0) > 0
  }

  /** Somebody alone may use any key they like. A squad has one each. */
  #seat(id: string): Seat | undefined {
    return this.#owners.get(id) ?? this.#guests.get(id) ?? (this.#owners.size === 1 ? [...this.#owners.values()][0] : undefined)
  }

  /** A key nobody owns: somebody new, or somebody who has forgotten which one was theirs. They get the chair that has been quiet for the longest time. */
  #welcome({ id, label, seat: chosen }: Button): Seat | undefined {
    // A finger on a chair has chosen that one, and a teammate is sitting in it.
    if (chosen !== undefined) return undefined
    const [longest] = [...this.#idle].filter(([seat, idle]) => idle > FREE_AFTER && (this.channel.standingIn(seat) || !this.#holds(seat))).sort((a, b) => b[1] - a[1])
    if (!longest) return undefined
    const { stage } = this.booth
    const [seat] = longest
    this.#guests.set(id, seat)
    stage.sit(seat, { ...(stage.chairs[seat] as Chair), key: label })
    // Whatever is said about this chair afterwards, on paper or on a phone, is said to them.
    ;(this.#take.seats[seat] as Taken).key = label
    return seat
  }

  #log(at: number, seat: Seat, what: Press[2]): void {
    this.#take.presses.push([Math.max(Math.round(at), this.channel.now) - this.#from, seat, what])
  }

  override press(button: Button, at: number): void {
    const { id } = button
    const { channel } = this
    const known = this.#seat(id)
    // They have all gone, and here is somebody new. The key may well be the same one: most people start with Space.
    // Silence alone does not prove it, though: two shy people can be quiet for half a minute.
    const gone = [...this.#idle].every(([seat, idle]) => idle > FREE_AFTER && (channel.standingIn(seat) || (known === undefined && !this.#holds(seat))))
    // But if everybody has just been asked to join in on the last chord, a key is only the answer.
    if (gone && !this.#finale) return this.leave(at, () => new Join(this.booth, button, at))
    const seat = known ?? this.#welcome(button)
    if (seat === undefined) {
      // A friend who has only just turned up. All they need to know is that somebody has seen them.
      if (!this.booth.stage.telling(at)) this.booth.stage.tell('Somebody new? You are next!', at, 1800)
      return
    }
    const fingers = this.#down.get(seat) ?? new Set()
    // Whatever still lies on another key of theirs has nothing more to give. This is a finger. Only in the last chord a key gives something for as long as it is down.
    const gives = this.#finale !== null || channel.talking(seat) || channel.waiting(seat)
    if (channel.standingIn(seat) || !gives) for (const old of fingers) this.release(old, at)
    if (!this.#finale) this.#sits(seat, true)
    this.#down.set(seat, fingers.add(id))
    this.#idle.set(seat, 0)
    this.#moved = at
    const chair = this.booth.stage.chairs[seat] as Chair
    if (chair.away) this.booth.stage.sit(seat, { ...chair, away: false })
    if (fingers.size > 1) return
    this.#log(at, seat, 1)
    channel.down(seat, at)
  }

  override release(id: string, at: number): void {
    const seat = this.#seat(id)
    const fingers = seat === undefined ? undefined : this.#down.get(seat)
    if (seat === undefined || !fingers?.delete(id) || fingers.size > 0) return
    // Nobody lets go from another booth.
    this.#idle.set(seat, 0)
    this.#moved = at
    if (this.channel.standingIn(seat)) {
      // The teammate goes on. After somebody has gone, the next thing to write down is that they are back.
      const { stage } = this.booth
      stage.sit(seat, { ...(stage.chairs[seat] as Chair), leans: false })
      return
    }
    this.#log(at, seat, 0)
    this.channel.up(seat, at)
  }

  /** The teammates have finished it among themselves, and it is nobody's result. */
  #deserted(now: number): boolean {
    const still = now - this.#moved > NOBODY_FOR
    // A key that is down is somebody. But if it is the only one, one of them has got up, and nobody has moved since, it is what they have left behind.
    const [held, up] = [this.#players.filter((seat) => this.#holds(seat)), this.#players.filter((seat) => !this.#holds(seat))]
    const left = held.length === 1 && up.some((seat) => this.channel.standingIn(seat))
    return [...this.#idle.keys()].every((seat) => this.channel.standingIn(seat) || (still && (left || !this.#holds(seat))))
  }

  #result(now: number): Result {
    const [players, people] = [this.#players, this.#people]
    // Where somebody has only brushed against a key, or has left, it is the teammate on that chair who has something to say.
    const seats = this.#take.seats.map((sitting, seat) => ({ ...sitting, person: players.includes(seat) && (people === 1 || (this.#present[seat] as Taken).person) }))
    return new Result(this.booth, this.#take, seats, people, this.#reporter.close(this.channel.height), now)
  }

  /** Nine clouds are nine clouds, even if the computer has gone to sleep during the last chord. */
  override abandon(now: number): void {
    if (this.#finale) this.#result(now)
  }

  tick(now: number): void {
    const { stage, ears } = this.booth
    if (this.#finale) {
      this.channel.advance(now)
      this.#finale.tick(this.channel.now, ears)
      if (this.#finale.over) this.leave(now, () => (this.#deserted(now) ? new Title(this.booth, now) : this.#result(now)))
      return
    }
    for (const m of this.air(now)) {
      this.#reporter.note(m)
      this.#coach.see(m, this.channel)
      if (m.kind !== 'end') continue
      this.#squad = this.#players
      this.#finale = new Finale(stage, m.at, this.#take, this.#from)
    }
    const spent = now - this.#last
    this.#last = now
    for (const [seat, fingers] of this.#down) {
      const stuck = fingers.size > 0 && !this.channel.standingIn(seat) && !this.channel.talking(seat) && !this.channel.muted(seat) && this.channel.hand(seat).length > 0
      const before = this.#stuck.get(seat) ?? 0
      this.#stuck.set(seat, stuck ? before + spent : 0)
      if (!stuck || before < STUCK_AFTER) continue
      this.#reporter.stuck(spent)
      // Not all the time: the strip belongs to the others as well.
      if ((before - STUCK_AFTER) % 3500 < spent) stage.tell('Let go, then hold again.', now, 1800, 'bad')
    }
    for (const [seat, before] of this.#idle) {
      // A key that is down and has nothing more to give is nobody's finger. Perhaps it is a bag on the space bar.
      const gives = this.#holds(seat) && this.#stuck.get(seat) === 0
      const waits = this.channel.standingIn(seat) || (this.channel.hand(seat).length > 0 && !gives && !this.channel.muted(seat))
      const idle = waits ? before + spent : before
      this.#idle.set(seat, idle)
      if (idle >= (this.#holds(seat) ? LEANS_FOR : GONE_AFTER) && !this.channel.standingIn(seat)) this.#leave(seat, now)
    }
    // Nobody left at the table: do not make the next visitor wait for the end.
    if ([...this.#idle.values()].every((idle) => idle > GONE_AFTER + 5000)) this.leave(now, () => new Title(this.booth, now))
  }
}

/** Whoever wants another go takes it soon after they have been asked. After that, the same key is somebody else's. */
const AGAIN_FOR = 4000

/** On glass they hold the strip, and not their chair. One finger is as good as another. */
const whose = (key: string | undefined): string | undefined => (onGlass(key) ? 'a finger' : key)

/**
 * One thing to do differently, in words that are right for them. The rules only have one sentence for each case, and they stay
 * as they are: every code that has gone home is played by them.
 */
function told(report: Report, seats: readonly Taken[], touch: boolean): string {
  const { blame } = report
  const heard = blame?.why === 'no room' ? (report.seats[blame.seat]?.heard ?? 0) : 0
  const text = advice(report, seats)
  const fair = heard > 0 ? text.replace('never got a word in', 'had one more thing to say and never got a gap') : text
  return touch ? fair.replace('Hold your key', 'Keep your finger down') : fair
}

const PLACES = ['th', 'st', 'nd', 'rd']
const nth = (n: number): string => `${n}${(n % 100 > 10 && n % 100 < 14 ? undefined : PLACES[n % 10]) ?? 'th'}`
const KIND = ['solo', 'small squad', 'full table'] as const

/** How a squad did among its own kind. */
export const placeOf = (rank: number, count: number, table: Table): string =>
  count === 1 ? `First ${KIND[table]} today` : `${rank === 1 ? 'Best' : nth(rank)} of ${count} ${KIND[table]}s today`

/** What it would take to stand one step higher. */
export function wantsMore(height: number, table: Table, book: Book): string {
  if (height > 8.999) return ''
  const above = book.board(table).findLast((e) => printed(e.height) > printed(height))
  const missing = (printed(above?.height ?? 9) - printed(height)).toFixed(1)
  return above ? `${missing} more for ${nth(book.rank(above.height, table))}` : `${missing} more for cloud nine`
}

/** What they reached, what they never heard, and one thing to do differently. */
export class Result extends OnAir {
  readonly name = 'result'
  readonly channel: Channel
  readonly results: Results
  readonly keepsake: Keepsake
  readonly #from: number
  readonly #cues: [number, Cue][]
  /** everybody who is holding a key, the first one first */
  readonly #held = new Map<string, { button: Button; at: number }>()
  /** the keys of those this is about */
  readonly #keys: ReadonlySet<string | undefined>
  readonly #stays: Seat | null
  /** ms from here on it asks for the next key. It takes one before that, too: whoever is in a hurry knows what to do */
  readonly #asks: number

  /** @param seats the chairs of the take, with a person only on those where somebody has played and is still there */
  constructor(booth: Booth, take: Take, seats: readonly Taken[], people: number, report: Report, now: number) {
    super(booth)
    const { stage, book } = booth
    this.#from = now
    const box = withoutYou(take, NINE, newScript(booth.lengths))
    const name = squadName(rng(`${take.seed}/name`))
    this.#keys = new Set(stage.chairs.flatMap((chair) => (chair?.person ? [whose(chair.key)] : [])))
    this.#stays = lesson(report, seats)
    const table = tableOf(people)
    const rank = book.rank(report.height, table)
    const last = printed(book.last(table)?.height ?? 9)
    const sign = (seat: Seat): string => {
      const sitting = seats[seat] as Sitting
      return sitting.person ? (people === 1 ? 'you' : `${stage.chairs[seat]?.key}`) : sitting.who.toUpperCase()
    }
    // Nobody needs to read "Look up!" twice.
    const lost = report.lost.filter((call, i, all) => all.findIndex((c) => textOf(c.line) === textOf(call.line)) === i).slice(0, 4)
    const papers = lost.slice(0, 3)
    book.add({
      build: BUILD, name, height: report.height, people, box, clashes: report.clashes, unheard: report.lost.length, worst: report.worst, politest: report.politest, take,
      lost: lost.map((call) => ({ who: (take.seats[call.seat] as Sitting).who, line: textOf(call.line) })),
    })
    this.results = {
      name, height: report.height, box, people,
      place: placeOf(rank, book.board(table).length, table),
      more: wantsMore(report.height, table, book),
      first: rank === 1,
      better: printed(report.height) > last,
      papers: papers.map((call) => ({ text: textOf(call.line), sign: sign(call.seat), urgent: call.urgent })),
      unheard: report.lost.length,
      advice: told(report, seats, stage.touch),
      verdicts: verdicts(report, take.seats),
    }
    this.keepsake = keep(take, BUILD, booth.lengths, booth.home)
    // The next squad takes this one's code down. If it does not hang anywhere else, it stays up long enough to find a phone.
    this.#asks = this.keepsake.code && !booth.wall ? SECOND_PAGE + 2400 : RESULTS_READY
    stage.hush()
    pose(stage, this.results, 0, now)
    this.channel = new Channel(everybody(stage.chairs, 'um'), [], hello(booth.lengths), take.seed, now)
    const nine = report.height > 8.999
    this.#cues = [[350, 'count'], ...papers.map((_, i): [number, Cue] => [1350 + i * 420, 'paper']), [1750, nine ? 'nine' : rank === 1 ? 'first' : 'stamp'], [3300, 'pop'], ...([[this.#asks, 'pop'], [SECOND_PAGE, 'paper']] as [number, Cue][]).sort(([a], [b]) => a - b)]
  }

  get #again(): string {
    return `Hold a ${this.booth.stage.touch ? 'finger here' : 'key'} to go again`
  }

  override get words(): string {
    const { name, height, place, advice: lesson } = this.results
    return `${name}: ${printed(height)} of nine clouds. ${place}. ${lesson} Hold ${this.booth.stage.touch ? 'a finger here' : 'any key'} for the next round.`
  }

  override press(button: Button, at: number): void {
    // A finger up here is on the code, or on something that nobody has heard. Whoever points at it is not done with it.
    if (button.y !== undefined && button.y < H / 2) return
    // Whoever was still hammering at the end has not read anything yet. If they keep holding, it counts from then on.
    this.#held.set(button.id, { button, at: Math.max(at, this.#from + RESULTS_READY) })
  }

  override release(id: string): void {
    this.#held.delete(id)
  }

  tick(now: number): void {
    this.air(now)
    pose(this.booth.stage, this.results, now - this.#from, now)
    for (let cue = this.#cues[0]; cue && now >= this.#from + cue[0]; cue = this.#cues[0]) {
      this.booth.ears.cue(cue[1], this.#from + cue[0], this.results.height)
      this.#cues.shift()
    }
    const [first, ...friends] = this.#held.values()
    if (first && now - first.at > 450) {
      // A key that nobody had, or that goes down late: the last squad has got up, and all of this was about somebody else.
      const same = this.#keys.has(whose(first.button.label)) && !this.#late(first.at)
      this.leave(now, () => new Join(this.booth, first.button, now, { again: same && this.results.people === 1 && friends.length === 0, friends: friends.map((f) => f.button), stays: same ? this.#stays : null }))
    } else if (now > this.#from + RESULTS_STAY) this.leave(now, () => new Title(this.booth, now))
  }

  /** By now it is no longer their turn. */
  #late(at: number): boolean {
    return at > this.#from + this.#asks + AGAIN_FOR
  }

  override draw(ctx: CanvasRenderingContext2D, now: number): void {
    const [first] = this.#held.values()
    const again = first ? Math.min(1, Math.max(0, (now - first.at) / 450)) : 0
    drawResults(ctx, this.results, now - this.#from, now)
    const next = `Who is next? Hold ${this.booth.stage.touch ? 'a finger here' : 'any key'}.`
    if (now > this.#from + this.#asks || again > 0) drawInvite(ctx, this.#late(first?.at ?? now) ? next : this.#again, now, again)
    drawKeepsake(ctx, this.keepsake, now - this.#from, now)
  }
}
