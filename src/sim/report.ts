import type { Name } from './cast.ts'
import type { Call, Moment, Seat, Sitting } from './channel.ts'
import { textOf } from './script.ts'

/** Two at once. */
export interface Clash {
  seats: readonly [Seat, Seat]
  /** ms since the start of the session */
  at: number
  ms: number
}

/** Why things were not heard. The one that cost the most is what the squad is told. */
export type Blame =
  /** a person and somebody else, both talking */
  | { why: 'crossed'; seats: readonly [Seat, Seat]; ms: number }
  /** something red burned while something plain was being said */
  | { why: 'plain first'; red: Call; plain: Call }
  /** the channel was free and a person had something to say */
  | { why: 'nobody went'; call: Call; ms: number }
  /** one of the quiet ones never found a gap */
  | { why: 'no room'; seat: Seat; calls: number }
  /** a person let go in the middle of a sentence, though nobody was in the way */
  | { why: 'let go'; seat: Seat; times: number }
  /** a person kept their key down after a sentence, and nothing more came out */
  | { why: 'stuck' }

/** What became of one seat. */
export interface Tally {
  heard: number
  of: number
  /** how often they started while somebody else was already talking */
  cuts: number
}

/** What a session was like, for the end of it. */
export interface Report {
  height: number
  lifts: number[]
  heard: number
  of: number
  /** everything nobody ever heard, the urgent things first */
  lost: Call[]
  clashes: number
  worst: Clash | null
  /** the closest two people came to letting go in the same instant; ms is how far apart they were */
  politest: Clash | null
  /** how often two people have let go for each other */
  afterYou: number
  seats: Tally[]
  blame: Blame | null
}

/** Closer together than this, and it was nobody's fault. */
const TOGETHER = 100
/** This long with a finger on a dead key, and nothing else is worth saying. */
const STUCK = 8000

/** A piece of the session in which nothing changed. */
interface Stretch {
  ms: number
  to: number
  talkers: readonly { seat: Seat; call: Call }[]
  /** nobody was about to talk either */
  free: boolean
}

export class Reporter {
  readonly #from: number
  readonly #seats: readonly Sitting[]
  readonly #lost: { call: Call; at: number }[] = []
  readonly #lifts: number[] = []
  readonly #stretches: Stretch[] = []
  readonly #breathing = new Set<Seat>()
  readonly #letGo = new Map<Seat, number>()
  readonly #tallies: Tally[]
  #stuck = 0
  #talkers: { seat: Seat; call: Call }[] = []
  #last: number
  #heard = 0
  #of = 0
  #clashes = 0
  #afterYou = 0
  #worst: Clash | null = null
  #politest: Clash | null = null
  #open: { seats: readonly [Seat, Seat]; at: number } | null = null

  constructor(seats: readonly Sitting[], from = 0) {
    this.#seats = seats
    this.#from = this.#last = from
    this.#tallies = seats.map(() => ({ heard: 0, of: 0, cuts: 0 }))
  }

  note(m: Moment): void {
    if (m.at > this.#last) {
      this.#stretches.push({ ms: m.at - this.#last, to: m.at, talkers: this.#talkers, free: this.#talkers.length === 0 && this.#breathing.size === 0 })
      this.#last = m.at
    }
    switch (m.kind) {
      case 'wave': this.#of += m.calls; break
      case 'deal': (this.#tallies[m.call.seat] as Tally).of++; break
      case 'inhale': this.#breathing.add(m.seat); break
      case 'swallow': this.#breathing.delete(m.seat); break
      case 'talk':
        this.#breathing.delete(m.seat)
        this.#talkers = [...this.#talkers, { seat: m.seat, call: m.call }]
        break
      case 'stop':
        this.#hangUp(m.call)
        if (!m.over && m.said > 0.1 && this.#seats[m.seat]?.person) this.#letGo.set(m.seat, (this.#letGo.get(m.seat) ?? 0) + 1)
        break
      case 'heard':
        this.#hangUp(m.call)
        this.#heard++
        ;(this.#tallies[m.seat] as Tally).heard++
        break
      case 'lost':
        this.#hangUp(m.call)
        this.#lost.push({ call: m.call, at: m.at })
        break
      case 'waveEnd': this.#lifts.push(m.lift); break
      case 'afterYou':
        this.#afterYou++
        if (m.seats.some((seat) => this.#seats[seat]?.person) && (!this.#politest || m.gap < this.#politest.ms)) this.#politest = { seats: m.seats, at: m.at - this.#from, ms: m.gap }
        break
      case 'cross': {
        this.#clashes++
        if (m.gap >= TOGETHER) (this.#tallies[m.seats.at(-1) as Seat] as Tally).cuts++
        // Two computers who cannot agree are nobody's moment.
        const me = m.seats.find((seat) => this.#seats[seat]?.person)
        if (me !== undefined) this.#open ??= { seats: [me, m.seats.findLast((seat) => seat !== me) as Seat], at: m.at - this.#from }
        break
      }
      case 'clear':
        if (this.#open) {
          const ms = m.at - this.#from - this.#open.at
          if (ms > (this.#worst?.ms ?? 0)) this.#worst = { ...this.#open, ms }
          this.#open = null
        }
    }
  }

  /** Somebody has been holding a key that has already said its sentence, for this much longer. */
  stuck(ms: number): void {
    this.#stuck += ms
  }

  #hangUp({ id }: Call): void {
    this.#talkers = this.#talkers.filter((talk) => talk.call.id !== id)
  }

  /** Goes back over everything that was lost and asks what the channel was busy with in the meantime. */
  #blame(): Blame | null {
    const costs = new Map<string, { cost: number; blame: Blame }>()
    const charge = (key: string, cost: number, blame: Blame, more?: (before: Blame) => Blame): void => {
      const known = costs.get(key)
      costs.set(key, { cost: (known?.cost ?? 0) + cost, blame: known ? (more?.(known.blame) ?? known.blame) : blame })
    }
    const isPerson = (seat: Seat): boolean => this.#seats[seat]?.person === true
    for (const { call, at } of this.#lost) {
      const weight = call.urgent ? 2 : 1
      const meanwhile = this.#stretches.filter((s) => s.to > call.dealtAt && s.to <= at)
      const crossed = new Map<string, { seats: readonly [Seat, Seat]; ms: number }>()
      const plain = new Map<number, { call: Call; ms: number }>()
      let free = 0
      for (const { ms, talkers, free: open } of meanwhile) {
        if (open) free += ms
        const [first] = talkers
        if (first && talkers.length === 1 && call.urgent && !first.call.urgent && isPerson(first.seat)) plain.set(first.call.id, { call: first.call, ms: (plain.get(first.call.id)?.ms ?? 0) + ms })
        if (talkers.length < 2) continue
        const me = talkers.find((t) => isPerson(t.seat))
        const other = talkers.find((t) => t !== me)
        if (!me || !other) continue
        // The same two people are the same two people, whoever of them was first.
        const seats: readonly [Seat, Seat] = isPerson(other.seat) && other.seat < me.seat ? [other.seat, me.seat] : [me.seat, other.seat]
        crossed.set(seats.join(), { seats, ms: (crossed.get(seats.join())?.ms ?? 0) + ms })
      }
      // Whatever took the longest while it was waiting is to blame for it. A silence is only somebody's fault if they had something to say.
      const suspects: [number, () => void][] = [
        ...[...crossed].map(([key, { seats, ms }]): [number, () => void] => [ms * 1.5, () => charge(`crossed ${key}`, weight, { why: 'crossed', seats, ms }, (b) => ({ ...b, ms: (b as { ms: number }).ms + ms }) as Blame)]),
        ...[...plain.values()].map(({ call: said, ms }): [number, () => void] => [ms, () => charge('plain first', weight, { why: 'plain first', red: call, plain: said })]),
      ]
      if (isPerson(call.seat)) suspects.push([free - 350, () => charge('nobody went', weight, { why: 'nobody went', call, ms: free }, (b) => ((b as { ms: number }).ms < free ? { why: 'nobody went', call, ms: free } : b))])
      else suspects.push([500, () => charge(`no room ${call.seat}`, weight, { why: 'no room', seat: call.seat, calls: 1 }, (b) => ({ ...b, calls: (b as { calls: number }).calls + 1 }) as Blame)])
      const [most] = suspects.filter(([ms]) => ms > 250).sort((a, b) => b[0] - a[0])
      most?.[1]()
    }
    for (const [seat, times] of this.#letGo) if (times > 2) charge(`let go ${seat}`, times * 0.8, { why: 'let go', seat, times })
    if (this.#stuck > STUCK) return { why: 'stuck' }
    const most = [...costs.values()].sort((a, b) => b.cost - a.cost)[0]?.blame ?? null
    if (most?.why !== 'crossed') return most
    // What it says on the screen is the time on the clock: every moment counts once, however many calls it cost.
    const both = this.#stretches.filter(({ talkers }) => most.seats.every((seat) => talkers.some((t) => t.seat === seat)))
    return { ...most, ms: both.reduce((sum, s) => sum + s.ms, 0) }
  }

  close(height: number): Report {
    const lost = this.#lost.map(({ call }) => call).sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.wave - a.wave)
    return { height, lifts: this.#lifts, heard: this.#heard, of: this.#of, lost, clashes: this.#clashes, worst: this.#worst, politest: this.#politest, afterYou: this.#afterYou, seats: this.#tallies, blame: this.#blame() }
  }
}

const ABOUT: Record<Name, string> = {
  dash: 'DASH always goes first. Let them.',
  also: 'ALSO is right behind you. Leave a gap.',
  um: 'UM only talks when it is quiet. Wait.',
  sorry: 'SORRY lets everybody go. So go.',
  lag: 'LAG hears you late. Let LAG finish.',
  tank: 'TANK never stops. Let go first.',
  hush: 'HUSH needs silence. Leave some.',
  essay: 'ESSAY takes forever. Get in first.',
}
/** What the ones who lost out would need. */
const ROOM: Record<Name, string> = {
  dash: 'Even DASH! Let go sooner.',
  also: 'ALSO needs a gap behind you.',
  um: 'UM only talks when it is quiet.',
  sorry: 'SORRY will never push in. Leave a gap.',
  lag: 'LAG hears the gap late. Leave a longer one.',
  tank: 'When TANK starts, let go.',
  hush: 'HUSH needs silence. Leave some.',
  essay: 'After the three dots, let ESSAY talk.',
}

/** With a space that no line can be broken at. */
const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)}\u00a0s`
/** Every line ends in a full stop of some kind already. */
const quote = ({ line }: Call): string => `“${textOf(line)}”`

/** One sentence to take into the next try: whatever cost the most, with the evidence. */
export function advice({ height, heard, blame }: Report, seats: readonly (Sitting & { key?: string })[]): string {
  if (height > 8.999) return 'Everybody was heard. Nobody does that.'
  if (blame?.why === 'stuck') return 'Every sentence needs a press of its own. Let go, then hold again.'
  if (heard === 0) return 'Hold your key until the whole sentence is out.'
  const alone = seats.filter((sitting) => sitting.person).length === 1
  const name = (seat: Seat): string => {
    const sitting = seats[seat] as Sitting & { key?: string }
    return !sitting.person ? sitting.who.toUpperCase() : alone ? 'you' : (sitting.key ?? 'you')
  }
  const who = (seat: Seat): Name => (seats[seat] as Sitting).who
  const first = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
  switch (blame?.why) {
    case 'crossed': {
      const [me, other] = blame.seats
      const both = `${first(name(me))} and ${name(other)} talked over each other for ${seconds(blame.ms)}.`
      return seats[other]?.person ? `${both} Point at who goes next.` : `${both} ${ABOUT[who(other)]}`
    }
    case 'plain first':
      return `${quote(blame.red)} burned while ${name(blame.plain.seat)} said ${quote(blame.plain)} Red cards go first.`
    case 'nobody went':
      return `Nobody talked for ${seconds(blame.ms)}, and ${name(blame.call.seat)} still had ${quote(blame.call)} to say. Just go.`
    case 'no room':
      return `${name(blame.seat)} ${blame.calls === 1 ? 'never got a word in' : `had ${blame.calls} things to say and never got a gap`}. ${ROOM[who(blame.seat)]}`
    case 'let go':
      return `${first(name(blame.seat))} let go ${blame.times} times before the end. Hold it until the last word.`
    default:
      return 'Red cards first. Then the rest, before the bar runs out.'
  }
}

/** The teammate that the advice is about, if it is about one. Whoever plays again gets to try it out on them. */
export function lesson({ blame }: Report, seats: readonly Sitting[]): Seat | null {
  const seat = blame?.why === 'crossed' ? blame.seats[1] : blame?.why === 'no room' ? blame.seat : null
  return seat === null || seats[seat]?.person ? null : seat
}

/** What the desk sign says about them afterwards. */
export interface Verdict {
  text: string
  /** the one everybody else is looking at */
  worst: boolean
}

const TIMES = ['never cut in', 'cut in once', 'cut in twice']

/** The people are told how often they cut in, and about the teammates how often somebody let them finish. */
export function verdicts({ seats: tallies }: Report, seats: readonly Sitting[]): Verdict[] {
  const cuts = tallies.map(({ cuts }, seat) => (seats[seat]?.person ? cuts : 0))
  const most = Math.max(...cuts)
  const worst = most > 1 && cuts.filter((n) => n === most).length === 1 ? cuts.indexOf(most) : -1
  return tallies.map(({ heard, of, cuts: n }, seat) => ({ text: seats[seat]?.person ? (TIMES[n] ?? `cut in ${n} times`) : `${heard} of ${of} heard`, worst: seat === worst }))
}

const HOW = ['Polite', 'Awkward', 'Breathless', 'Overlapping', 'Patient', 'Unmuted', 'Half-Muted', 'Interrupting', 'Whispering', 'Accidental', 'Simultaneous', 'Hesitant', 'Very Loud', 'Second-Guessing', 'Apologetic', 'Well-Spoken', 'Mumbling', 'Diplomatic', 'Echoing', 'Short-Winded', 'Long-Winded', 'Unanimous', 'Slightly Late', 'Hands-Free']
const WHAT = ['Foghorns', 'Commas', 'Pauses', 'Megaphones', 'Dial Tones', 'Answering Machines', 'Parrots', 'Sirens', 'Kettles', 'Doorbells', 'Walkie-Talkies', 'Librarians', 'Auctioneers', 'Choirboys', 'Crickets', 'Cuckoo Clocks', 'Ringtones', 'Referees', 'Umpires', 'Pigeons', 'Ventriloquists', 'Newsreaders', 'Tubas', 'Understudies']

/** Nobody types a name at a booth, so nobody types a rude one. */
export const squadName = (r: { pick<T>(items: readonly T[]): T }): string => `The ${r.pick(HOW)} ${r.pick(WHAT)}`
