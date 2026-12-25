import { rng, type Rng } from '../kernel/rng.ts'
import { CAST, type Name } from './cast.ts'
import type { Wave } from './waves.ts'

/**
 * One voice channel, five seats, no turns.
 *
 * Hold to talk, let go to stop. If two talk at once, nobody hears either of them: both sentences
 * are gone, and whoever is still talking when it is quiet again starts from the first word.
 * That is the whole rule. Everything else in here is timekeeping.
 *
 * One press is one sentence. A press that comes too early is not lost: it waits for the next thing there is to say.
 *
 * The channel knows nothing about screens, sound or clocks. Time only moves when it is told to,
 * and it moves in whole milliseconds, so the same seed and the same hands always give the same
 * minute, however many frames it was drawn in. A session can be kept as a seed and a list of presses.
 *
 * Without waves it is an open microphone: no clock, no score, everybody always has one thing to say.
 */
export type Seat = number

export interface Sitting {
  who: Name
  /** a person decides for themselves; everybody else follows the habit of the cast */
  person: boolean
}

export interface Call {
  id: number
  seat: Seat
  wave: number
  urgent: boolean
  /** which line of the script */
  line: string
  /** how long this voice needs to say it */
  ms: number
  dealtAt: number
  dueAt: number
}

/** Hands out something to say. Called once per call, in a fixed order. */
export type Script = (who: Name, urgent: boolean, r: Rng) => { line: string; ms: number }

export type Moment = { at: number } & (
  | { kind: 'wave'; wave: number; endsAt: number; calls: number }
  | { kind: 'deal'; call: Call }
  /** a computer teammate breathes in: it will talk at `until` unless something stops it */
  | { kind: 'inhale'; seat: Seat; until: number }
  /** ...and thinks better of it */
  | { kind: 'swallow'; seat: Seat }
  | { kind: 'talk'; seat: Seat; call: Call }
  /** one voice too many. gap: milliseconds between the last two to start */
  | { kind: 'cross'; seats: Seat[]; gap: number }
  /** back to one voice, or none */
  | { kind: 'clear'; seat: Seat | null }
  /** let go before the end; over: while somebody else was talking too */
  | { kind: 'stop'; seat: Seat; call: Call; said: number; over: boolean }
  /** both let go for each other. "Sorry." "No, you go." */
  | { kind: 'afterYou'; seats: [Seat, Seat]; gap: number }
  | { kind: 'heard'; seat: Seat; call: Call; waited: number }
  | { kind: 'lost'; seat: Seat; call: Call }
  | { kind: 'muted'; seat: Seat; until: number }
  | { kind: 'waveEnd'; wave: number; lift: number; height: number; heard: number; of: number }
  | { kind: 'end'; height: number }
)

/** What the channel was used for, in milliseconds, while somebody still had something to say. */
export interface Airtime {
  clear: number
  crossed: number
  quiet: number
}

interface Talk {
  id: number
  call: Call
  since: number
  said: number
  /** its time is up, but it was alone and is allowed to finish */
  overtime: boolean
}

type Plan =
  | { do: 'wave'; wave: number }
  | { do: 'deal'; call: Call }
  | { do: 'inhale' | 'talk'; seat: Seat; plan: number; until?: number }
  | { do: 'notice'; seat: Seat; other: Seat; talk: number }
  | { do: 'giveWay'; seat: Seat; talk: number }
  | { do: 'barge'; call: Call }
  | { do: 'due'; call: Call }
  | { do: 'unmute'; seat: Seat }
  | { do: 'end' }

interface Job {
  at: number
  order: number
  plan: Plan
}

const BETWEEN_WAVES = 950
/** Two people who let go this close together have both said "no, you go". */
export const AFTER_YOU = 320
/** A press this short is a blip. This many of them in a row and somebody pulls the plug, for twice as long every time. */
const BLIP = 400
const BLIPS = 4
const BLIP_SPAN = 3200
const MUTED_FOR = 1500

export class Channel {
  readonly seats: readonly Sitting[]
  readonly waves: readonly Wave[]
  readonly air: Airtime = { clear: 0, crossed: 0, quiet: 0 }
  readonly #script: Script
  readonly #seed: string
  /** for the habits of the computer teammates only; what there is to say never depends on how it is said */
  readonly #rng: Rng
  /** seats a computer is looking after right now */
  readonly #auto: boolean[]
  readonly #hands: Call[][]
  readonly #talks: (Talk | null)[]
  readonly #plan: number[]
  readonly #inhaling: boolean[]
  readonly #dared: number[]
  readonly #blips: number[][]
  readonly #mutedUntil: number[]
  readonly #mutes: number[]
  /** since when a person has had their key down, or null */
  readonly #held: (number | null)[]
  /** a key that is down and has not said anything yet */
  readonly #eager: boolean[]
  /** how many things each seat has been given to say so far */
  readonly #given: number[]
  /** since when each of them has had nothing to say */
  readonly #idle: number[]
  #jobs: Job[] = []
  #moments: Moment[] = []
  #now: number
  #banked: number
  #order = 0
  #ids = 0
  #lastStart = -Infinity
  #lastGaveWay: { seat: Seat; at: number } | null = null
  #lastHeard: Seat | null = null
  #wave = 0
  #open = false
  #undealt = 0
  #heard = 0
  #of = 0
  #weightHeard = 0
  #weight = 0
  #height = 0
  #done = false

  constructor(seats: readonly Sitting[], waves: readonly Wave[], script: Script, seed: string, from = 0) {
    if (seats.length < 2) throw new RangeError('a channel needs at least two seats')
    this.seats = seats
    this.waves = waves
    this.#script = script
    this.#seed = seed
    this.#rng = rng(`${seed}/habits`)
    this.#auto = seats.map((sitting) => !sitting.person)
    this.#now = this.#banked = Math.round(from)
    this.#hands = seats.map(() => [])
    this.#talks = seats.map(() => null)
    this.#plan = seats.map(() => 0)
    this.#inhaling = seats.map(() => false)
    this.#dared = seats.map(() => -1)
    this.#blips = seats.map(() => [])
    this.#mutedUntil = seats.map(() => 0)
    this.#held = seats.map(() => null)
    this.#eager = seats.map(() => false)
    this.#mutes = seats.map(() => 0)
    this.#given = seats.map(() => 0)
    this.#idle = seats.map(() => this.#now)
    if (waves.length > 0) this.#at(this.#now, { do: 'wave', wave: 0 })
    else seats.forEach((_, seat) => this.#refill(seat))
  }

  get now(): number {
    return this.#now
  }

  get done(): boolean {
    return this.#done
  }

  /** How high the squad is: 1 for every cloud where everybody was heard. */
  get height(): number {
    return this.#height + (this.#weight > 0 && this.#open ? this.#weightHeard / this.#weight : 0)
  }

  /** What this seat still has to say, most urgent first. */
  hand(seat: Seat): readonly Call[] {
    return this.#hands[seat] ?? []
  }

  talking(seat: Seat): boolean {
    return this.#talks[seat] != null
  }

  get talkers(): Seat[] {
    return this.#talks.flatMap((talk, seat) => (talk ? [seat] : []))
  }

  /** The plug has been pulled. Whoever goes on holding is on the air again when this is over. */
  muted(seat: Seat): boolean {
    return this.#now < (this.#mutedUntil[seat] ?? 0)
  }

  /** How long this person has had their key down, ms; 0 if they have not. */
  holding(seat: Seat): number {
    const since = this.#held[seat] ?? null
    return since === null ? 0 : Math.max(1, this.#now - since)
  }

  /** A key that is down and has not said anything yet. The next thing there is to say comes out of it, if it is quiet by then. */
  waiting(seat: Seat): boolean {
    return this.#eager[seat] === true
  }

  /** 0 to 1: how much of the sentence has come across. */
  said(seat: Seat): number {
    const talk = this.#talks[seat]
    if (!talk) return 0
    const alone = this.talkers.length === 1
    return Math.min(1, (talk.said + (alone ? this.#now - this.#banked : 0)) / talk.call.ms)
  }

  /** A person presses. Input can arrive a few milliseconds behind the picture; it is never applied to the past. */
  down(seat: Seat, at: number): void {
    this.#runTo(Math.max(Math.round(at), this.#now))
    if (!this.seats[seat]?.person) return
    if (this.#auto[seat]) {
      // Back already? Then the stand-in gets up, whatever it was about to say.
      this.#auto[seat] = false
      this.#swallow(seat)
    }
    this.#held[seat] ??= this.#now
    this.#eager[seat] = true
    this.#start(seat)
  }

  up(seat: Seat, at: number): void {
    this.#runTo(Math.max(Math.round(at), this.#now))
    const talk = this.#talks[seat]
    this.#held[seat] = null
    this.#eager[seat] = false
    if (this.#auto[seat] !== false || !talk) return
    const held = this.#now - talk.since
    this.#stop(seat)
    if (held < BLIP) this.#blip(seat)
  }

  /** Somebody walked away in the middle of a session. The habit of whoever they were takes over until they press again. */
  standIn(seat: Seat, at: number): void {
    this.#runTo(Math.max(Math.round(at), this.#now))
    if (this.#auto[seat] !== false) return
    if (this.#talks[seat]) this.#stop(seat)
    this.#held[seat] = null
    this.#eager[seat] = false
    this.#auto[seat] = true
    if (this.#quiet) this.#think(seat)
  }

  standingIn(seat: Seat): boolean {
    return this.seats[seat]?.person === true && this.#auto[seat] === true
  }

  /** Moves time forward and returns what has happened since the last call, in order. */
  advance(to: number): Moment[] {
    this.#runTo(Math.max(Math.floor(to), this.#now))
    const moments = this.#moments
    this.#moments = []
    return moments
  }

  // ---------------------------------------------------------------- time

  #runTo(to: number): void {
    for (;;) {
      const job = this.#peek()
      const finishes = this.#finishesAt()
      const next = Math.min(job?.at ?? Infinity, finishes)
      if (next > to) break
      this.#bank(next)
      if (finishes <= (job?.at ?? Infinity)) this.#finish()
      else if (job) {
        this.#jobs.splice(this.#jobs.indexOf(job), 1)
        this.#do(job.plan)
      }
    }
    this.#bank(to)
  }

  /** Books the time since the last change: to the one voice, to nobody, or to the awkward silence. */
  #bank(to: number): void {
    const spent = to - this.#banked
    if (spent > 0) {
      const talkers = this.talkers
      const only = talkers.length === 1 ? this.#talks[talkers[0] as Seat] : null
      if (only) only.said += spent
      if (this.#open && this.#hands.some((h) => h.length > 0)) {
        this.air[talkers.length === 0 ? 'quiet' : only ? 'clear' : 'crossed'] += spent
      }
    }
    this.#banked = to
    this.#now = to
  }

  #finishesAt(): number {
    const talkers = this.talkers
    if (talkers.length !== 1) return Infinity
    const talk = this.#talks[talkers[0] as Seat] as Talk
    return this.#banked + Math.max(0, talk.call.ms - talk.said)
  }

  /** There are never more than a few dozen jobs, so a scan beats keeping a heap honest. */
  #peek(): Job | undefined {
    let best: Job | undefined
    for (const job of this.#jobs) if (!best || job.at < best.at || (job.at === best.at && job.order < best.order)) best = job
    return best
  }

  #at(at: number, plan: Plan): void {
    this.#jobs.push({ at: Math.max(Math.round(at), this.#now), order: this.#order++, plan })
  }

  #say(moment: Moment): void {
    this.#moments.push(moment)
  }

  #do(plan: Plan): void {
    switch (plan.do) {
      case 'wave':
        return this.#openWave(plan.wave)
      case 'deal':
        return this.#deal(plan.call)
      case 'inhale':
        if (plan.plan !== this.#plan[plan.seat]) return
        if (this.#inhaling.includes(true) && CAST[(this.seats[plan.seat] as Sitting).who].looks) {
          this.#plan[plan.seat] = plan.plan + 1
          return this.#think(plan.seat)
        }
        this.#inhaling[plan.seat] = true
        return this.#say({ at: this.#now, kind: 'inhale', seat: plan.seat, until: plan.until ?? this.#now })
      case 'talk': {
        if (plan.plan !== this.#plan[plan.seat]) return
        // It is frightening the first time. The second time it has to come out.
        const call = this.#hands[plan.seat]?.[0]
        const cold = call && this.#dared[plan.seat] !== call.id && this.#rng.next() < CAST[(this.seats[plan.seat] as Sitting).who].cold
        if (!cold) return this.#start(plan.seat)
        this.#dared[plan.seat] = call.id
        this.#swallow(plan.seat)
        return this.#think(plan.seat)
      }
      case 'notice':
        return this.#notice(plan.seat, plan.other, plan.talk)
      case 'giveWay':
        if (this.#auto[plan.seat] && this.#talks[plan.seat]?.id === plan.talk && this.talkers.length > 1) this.#stop(plan.seat)
        return
      case 'barge':
        if (this.#auto[plan.call.seat] && this.#hands[plan.call.seat]?.[0]?.id === plan.call.id && !this.#talks[plan.call.seat]) this.#start(plan.call.seat)
        return
      case 'due':
        return this.#due(plan.call)
      case 'unmute':
        if (this.#eager[plan.seat]) this.#start(plan.seat)
        return
      case 'end':
        this.#done = true
        return this.#say({ at: this.#now, kind: 'end', height: this.#height })
      default:
        return plan satisfies never
    }
  }

  // ---------------------------------------------------------------- waves

  #openWave(index: number): void {
    const people = this.seats.filter((sitting) => sitting.person).length
    const wave = this.#waveFor(index, people)
    const r = rng(`${this.#seed}/wave ${index}`)
    this.#wave = index
    this.#open = true
    this.#lastHeard = null
    this.#heard = this.#weightHeard = this.#weight = 0
    const seats = this.#shareOut(wave, r)
    for (const seat of seats) this.#given[seat] = (this.#given[seat] ?? 0) + 1
    // Red calls come in after the first plain one, so that somebody has to stop talking for them.
    // If only one person plays, most of them belong to the others: being quiet is half of the game.
    const alone = people === 1
    const later = r.shuffle(seats.map((_, i) => i).slice(1))
    if (alone) later.sort((a, b) => Number(this.seats[seats[a] as Seat]?.person) - Number(this.seats[seats[b] as Seat]?.person))
    const theirs = alone ? Math.ceil(wave.urgent * 0.6) : wave.urgent
    const urgent = new Set([...later.slice(0, theirs), ...later.slice(theirs).reverse().slice(0, wave.urgent - theirs)])
    const drafts = seats.map((seat, i) => ({ seat, urgent: urgent.has(i), ...this.#write(seat, urgent.has(i), r) }))
    const talk = drafts.reduce((sum, d) => sum + d.ms, 0)
    const fuse = Math.round(talk * wave.slack + wave.grace + wave.perPerson * Math.max(0, people - 1))
    this.#undealt = this.#of = drafts.length
    this.#say({ at: this.#now, kind: 'wave', wave: index, endsAt: this.#now + fuse, calls: drafts.length })
    drafts.forEach((draft, i) => {
      const dealtAt = this.#now + Math.round((fuse * wave.spread * i) / Math.max(1, drafts.length - 1))
      const dueAt = draft.urgent ? Math.min(this.#now + fuse, Math.round(dealtAt + draft.ms + wave.urgentFuse)) : this.#now + fuse
      this.#weight += draft.urgent ? 2 : 1
      this.#at(dealtAt, { do: 'deal', call: { id: this.#ids++, wave: index, dealtAt, dueAt, ...draft } })
    })
  }

  /** Nobody stands at a table for a whole cloud without anything to say. */
  #waveFor(index: number, people: number): Wave {
    const wave = this.waves[index] as Wave
    if (people === 1) return { ...wave, ...wave.solo }
    return { ...wave, calls: Math.max(wave.calls, people) }
  }

  /** People always have something to say. One person alone gets the most, because there is nobody else to be funny. */
  #shareOut({ calls, alone }: Wave, r: Rng): Seat[] {
    const everyone = this.seats.map((_, seat) => seat)
    // Whoever has had the least to say so far comes first.
    const inTurn = (person: boolean): Seat[] => r.shuffle(everyone.filter((seat) => this.seats[seat]?.person === person)).sort((a, b) => (this.#given[a] as number) - (this.#given[b] as number))
    const people = inTurn(true)
    const others = inTurn(false)
    const out: Seat[] = []
    if (people.length === 1) {
      const mine = Math.max(1, Math.round(calls * alone))
      for (let i = 0; i < mine; i++) out.push(people[0] as Seat)
      for (let i = 0; out.length < calls; i++) out.push(others[i % others.length] as Seat)
    } else {
      const order = [...people, ...others, ...people, ...others]
      for (let i = 0; i < calls; i++) out.push(order[i % order.length] as Seat)
    }
    // Among people, whoever has been standing there the longest without anything to say is up first.
    const dealt = r.shuffle(out)
    const turns = dealt.filter((seat) => this.seats[seat]?.person).sort((a, b) => (this.#idle[a] as number) - (this.#idle[b] as number))
    return dealt.map((seat) => (this.seats[seat]?.person ? (turns.shift() as Seat) : seat))
  }

  #write(seat: Seat, urgent: boolean, r: Rng): { line: string; ms: number } {
    const { line, ms } = this.#script((this.seats[seat] as Sitting).who, urgent, r)
    return { line, ms: Math.max(1, Math.round(ms)) }
  }

  /** At an open microphone nobody runs out of things to say. */
  #refill(seat: Seat): void {
    const at = this.#now
    const call: Call = { id: this.#ids++, seat, wave: -1, urgent: false, ...this.#write(seat, false, this.#rng), dealtAt: at, dueAt: Infinity }
    this.#hands[seat] = [call]
  }

  #deal(call: Call): void {
    this.#undealt--
    const hand = this.#hands[call.seat] as Call[]
    // Never swap the sentence in somebody's mouth.
    const from = this.#talks[call.seat] ? 1 : 0
    const at = call.urgent ? hand.findIndex((c, i) => i >= from && !c.urgent) : -1
    hand.splice(at < 0 ? hand.length : at, 0, call)
    this.#say({ at: this.#now, kind: 'deal', call })
    this.#at(call.dueAt, { do: 'due', call })
    if (!this.#auto[call.seat]) {
      if (!this.#eager[call.seat]) return
      // A key that is down already says it. But it never cuts in on anybody, because nobody has decided to do that: then it takes another press.
      if (this.#quiet) this.#start(call.seat)
      else if (!this.muted(call.seat)) this.#eager[call.seat] = false
      return
    }
    const sitting = this.seats[call.seat] as Sitting
    if (call.urgent && CAST[sitting.who].barges) this.#at(call.dueAt - call.ms - 450, { do: 'barge', call })
    if (this.#quiet) this.#think(call.seat)
  }

  #due(call: Call): void {
    if (!this.#hands[call.seat]?.some((c) => c.id === call.id)) return
    const talk = this.#talks[call.seat]
    if (talk?.call.id === call.id) {
      const talkers = this.talkers
      if (talkers.length === 1) {
        talk.overtime = true
        return
      }
      // Time is up in the middle of a clash: nobody in it gets to finish.
      for (const seat of talkers) {
        const other = (this.#talks[seat] as Talk).call
        if (other.id !== call.id && other.dueAt <= this.#now) this.#lose(other)
      }
    }
    this.#lose(call)
    this.#closeIfSaid()
  }

  #lose(call: Call): void {
    const hand = this.#hands[call.seat] as Call[]
    hand.splice(hand.findIndex((c) => c.id === call.id), 1)
    if (hand.length === 0) this.#idle[call.seat] = this.#now
    this.#say({ at: this.#now, kind: 'lost', seat: call.seat, call })
    if (this.#talks[call.seat]?.call.id === call.id) this.#hangUp(call.seat)
    else if (hand.length === 0) this.#swallow(call.seat)
  }

  /** A wave ends the moment nobody has anything left to say. */
  #closeIfSaid(): void {
    if (!this.#open || this.#undealt > 0 || this.#hands.some((h) => h.length > 0)) return
    this.#open = false
    const lift = this.#weightHeard / this.#weight
    this.#height += lift
    this.#say({ at: this.#now, kind: 'waveEnd', wave: this.#wave, lift, height: this.#height, heard: this.#heard, of: this.#of })
    const next = this.#wave + 1
    this.#at(this.#now + BETWEEN_WAVES, next < this.waves.length ? { do: 'wave', wave: next } : { do: 'end' })
  }

  // ---------------------------------------------------------------- talking

  get #quiet(): boolean {
    return this.#talks.every((talk) => talk === null)
  }

  #start(seat: Seat): void {
    const at = this.#now
    if (this.#talks[seat]) return
    if (this.muted(seat)) return this.#say({ at, kind: 'muted', seat, until: this.#mutedUntil[seat] ?? at })
    const call = this.#hands[seat]?.[0]
    if (!call) return
    this.#plan[seat] = (this.#plan[seat] ?? 0) + 1
    this.#inhaling[seat] = this.#eager[seat] = false
    const before = this.talkers
    const talk: Talk = { id: ++this.#ids, call, since: at, said: 0, overtime: false }
    this.#talks[seat] = talk
    this.#say({ at, kind: 'talk', seat, call })
    if (before.length > 0) {
      this.#say({ at, kind: 'cross', seats: [...before, seat], gap: at - this.#lastStart })
      for (const other of before) {
        const spoiled = this.#talks[other] as Talk
        spoiled.said = 0
        if (spoiled.overtime) this.#lose(spoiled.call)
      }
    }
    this.#lastStart = at
    this.seats.forEach((sitting, other) => {
      if (other === seat || !this.#auto[other]) return
      this.#at(at + CAST[sitting.who].notice, { do: 'notice', seat: other, other: seat, talk: talk.id })
    })
  }

  /** A computer teammate realises that somebody else is talking. */
  #notice(seat: Seat, other: Seat, id: number): void {
    if (this.#talks[other]?.id !== id || !this.#auto[seat]) return
    const mine = this.#talks[seat]
    if (!mine) return this.#swallow(seat)
    const habit = CAST[(this.seats[seat] as Sitting).who]
    const patience = habit.stubborn({ rng: this.#rng, afterSomebody: false, urgent: mine.call.urgent }) * (mine.call.urgent ? 2 : 1)
    if (Number.isFinite(patience)) this.#at(this.#now + patience, { do: 'giveWay', seat, talk: mine.id })
  }

  /** Lets go before the end. The sentence is lost, the thing to say is not. */
  #stop(seat: Seat): void {
    const talk = this.#talks[seat] as Talk
    const at = this.#now
    const over = this.talkers.length > 1
    this.#say({ at, kind: 'stop', seat, call: talk.call, said: Math.min(1, talk.said / talk.call.ms), over })
    const last = this.#lastGaveWay
    if (last && last.seat !== seat && at - last.at <= AFTER_YOU) {
      this.#say({ at, kind: 'afterYou', seats: [last.seat, seat], gap: at - last.at })
      this.#lastGaveWay = null
    } else if (over) this.#lastGaveWay = { seat, at }
    if (talk.overtime) this.#lose(talk.call)
    else this.#hangUp(seat)
    this.#closeIfSaid()
  }

  /** The sentence is out, all of it, and everybody heard it. */
  #finish(): void {
    const seat = this.talkers[0] as Seat
    const { call } = this.#talks[seat] as Talk
    const hand = this.#hands[seat] as Call[]
    hand.splice(hand.findIndex((c) => c.id === call.id), 1)
    if (hand.length === 0) this.#idle[seat] = this.#now
    this.#heard++
    this.#weightHeard += call.urgent ? 2 : 1
    this.#lastHeard = seat
    this.#say({ at: this.#now, kind: 'heard', seat, call, waited: this.#now - call.dealtAt })
    if (this.waves.length === 0) this.#refill(seat)
    this.#hangUp(seat)
    this.#closeIfSaid()
  }

  #hangUp(seat: Seat): void {
    const wasCrossed = this.talkers.length > 1
    this.#talks[seat] = null
    const left = this.talkers
    if (left.length === 1 && wasCrossed) this.#say({ at: this.#now, kind: 'clear', seat: left[0] as Seat })
    if (left.length > 0) return
    this.#say({ at: this.#now, kind: 'clear', seat: null })
    this.seats.forEach((_, other) => this.#think(other))
  }

  #blip(seat: Seat): void {
    const at = this.#now
    const recent = (this.#blips[seat] ?? []).filter((t) => at - t < BLIP_SPAN)
    recent.push(at)
    this.#blips[seat] = recent
    if (recent.length < BLIPS) return
    this.#blips[seat] = []
    const before = this.#mutes[seat] ?? 0
    this.#mutes[seat] = before + 1
    const until = (this.#mutedUntil[seat] = at + MUTED_FOR * 2 ** Math.min(3, before))
    this.#at(until, { do: 'unmute', seat })
    this.#say({ at, kind: 'muted', seat, until })
  }

  // ---------------------------------------------------------------- the computer teammates

  #swallow(seat: Seat): void {
    this.#plan[seat] = (this.#plan[seat] ?? 0) + 1
    if (!this.#inhaling[seat]) return
    this.#inhaling[seat] = false
    this.#say({ at: this.#now, kind: 'swallow', seat })
  }

  /** It is quiet and this teammate has something to say. When will it dare? */
  #think(seat: Seat): void {
    const sitting = this.seats[seat] as Sitting
    const call = this.#hands[seat]?.[0]
    if (!this.#auto[seat] || !call || this.#talks[seat] || this.#inhaling[seat]) return
    const habit = CAST[sitting.who]
    const { tempo } = (this.waves[this.#wave] ?? this.waves[0]) as Wave
    const afterSomebody = this.#lastHeard !== null && this.#lastHeard !== seat
    const theirs = !call.urgent && this.#hands.some((hand, other) => other !== seat && hand[0]?.urgent)
    const wait = habit.wait({ rng: this.#rng, afterSomebody, urgent: call.urgent }) * tempo + (theirs ? habit.manners : 0)
    const inhale = Math.min(wait, habit.inhale * Math.sqrt(tempo))
    const until = Math.round(this.#now + wait)
    const plan = (this.#plan[seat] = (this.#plan[seat] ?? 0) + 1)
    this.#at(until - inhale, { do: 'inhale', seat, plan, until })
    this.#at(until, { do: 'talk', seat, plan })
  }
}
