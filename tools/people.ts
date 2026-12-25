import { rng } from '../src/kernel/rng.ts'
import { CAST, castFour, type Name } from '../src/sim/cast.ts'
import { Channel, type Moment, type Seat, type Sitting } from '../src/sim/channel.ts'
import { newScript } from '../src/sim/script.ts'
import { NINE, type Wave } from '../src/sim/waves.ts'
import { lengths } from '../src/sound/lines.ts'

/**
 * Simulated visitors. They notice who starts to talk, who stops and who breathes in one reaction time
 * late, like anybody would. What lies on the table they simply know: whose call is red, and who sits where.
 */
export interface Person {
  /** reaction time to anything on the screen, ms */
  react: [number, number]
  /** how long they let the silence last before they dare, ms */
  nerve: [number, number]
  /** hold back when a teammate breathes in */
  reads: boolean
  /** let somebody else's urgent call go first */
  redFirst: boolean
  /** two voices at once: keep talking, let go, or decide by who it is */
  crossed: 'hold' | 'yield' | 'mixed' | 'judge'
  /** the group has agreed: red first, then left to right */
  protocol?: boolean
  /** talk whenever there is something to say, whoever is talking */
  deaf?: boolean
  /** taps all the time: down for this long, up for this long, ms */
  taps?: number
  absent?: boolean
}

export const PEOPLE = {
  first: { react: [260, 420], nerve: [150, 900], reads: false, redFirst: false, crossed: 'mixed' },
  learnt: { react: [220, 330], nerve: [40, 260], reads: true, redFirst: true, crossed: 'judge' },
  agreed: { react: [240, 380], nerve: [60, 220], reads: true, redFirst: false, crossed: 'judge', protocol: true },
  // What is it that makes them so good? Each of these two has one half of it: strangers with a plan, and the same five without one.
  planned: { react: [260, 420], nerve: [150, 900], reads: false, redFirst: false, crossed: 'mixed', protocol: true },
  listening: { react: [240, 380], nerve: [60, 220], reads: true, redFirst: false, crossed: 'judge' },
  shy: { react: [260, 420], nerve: [900, 2000], reads: true, redFirst: true, crossed: 'yield' },
  // The dumb strategies. If one of these did as well as `learnt`, there would be no game.
  bulldozer: { react: [200, 300], nerve: [0, 60], reads: false, redFirst: false, crossed: 'hold', deaf: true },
  firstAlways: { react: [180, 240], nerve: [0, 20], reads: false, redFirst: false, crossed: 'hold' },
  doormat: { react: [220, 330], nerve: [1200, 2000], reads: true, redFirst: true, crossed: 'yield' },
  hammer: { react: [200, 300], nerve: [0, 60], reads: false, redFirst: false, crossed: 'yield', taps: 100 },
  slowHammer: { react: [200, 300], nerve: [0, 60], reads: false, redFirst: false, crossed: 'yield', taps: 180 },
  // Just long enough not to look like hammering, until a shorter press than this was called a blip.
  lazyHammer: { react: [200, 300], nerve: [0, 60], reads: false, redFirst: false, crossed: 'yield', taps: 340 },
  absent: { react: [300, 400], nerve: [0, 0], reads: false, redFirst: false, crossed: 'yield', absent: true },
} satisfies Record<string, Person>
export type PersonName = keyof typeof PEOPLE

/** The real lines, at the real speed of the real voices. */
const VOICES = lengths()

export interface Outcome {
  /** who sat where; people are called "you" */
  names: string[]
  height: number
  heardBySeat: number[]
  dealtBySeat: number[]
  crossings: number
  afterYou: number
  mutes: number
  presses: number[]
  /** the longest that each of them stood there with nothing to say, s */
  idle: number[]
  seconds: number
  air: [clear: number, crossed: number, quiet: number]
  lifts: number[]
  moments: Moment[]
}

export function playSession(players: PersonName[], seed: string, waves: readonly Wave[] = NINE, size = 5): Outcome {
  const r = rng(`people-${seed}`)
  const four = castFour(rng(`cast-${seed}`))
  const spare = (Object.keys(CAST) as Name[]).filter((n) => !four.includes(n))
  const seats: Sitting[] = [
    ...four.slice(0, Math.max(0, size - players.length)).map((who) => ({ who, person: false })),
    ...players.map((_, i) => ({ who: [...spare, ...four][i] as Name, person: true })),
  ]
  const channel = new Channel(seats, waves, newScript(VOICES), seed)
  const first = seats.length - players.length
  const minds = players.map((name, i) => mind(PEOPLE[name], first + i))
  const moments: Moment[] = []

  function mind(person: Person, me: Seat) {
    const inbox: { at: number; moment: Moment }[] = []
    const inhaling = new Set<Seat>()
    const talking = new Set<Seat>()
    let goAt = Infinity
    let letGoAt = Infinity
    let presses = 0
    let held = false
    const mine = () => channel.hand(me)[0]
    const plan = (t: number): void => {
      if (person.absent || held || !mine()) return
      if (!person.deaf && talking.size > 0) return
      let wait = r.between(...person.nerve)
      // Somebody who has learnt the game does not wait with a red call.
      if (person.redFirst && person.crossed === 'judge' && mine()?.urgent) return void (goAt = t + r.between(20, 90))
      if (person.reads && inhaling.size > 0) return
      if (person.protocol) {
        const rank = (s: Seat): number => (channel.hand(s)[0]?.urgent ? 0 : 10) + s
        wait += 330 * seats.filter((o, s) => o.person && s !== me && channel.hand(s).length > 0 && rank(s) < rank(me)).length
      }
      if (person.redFirst && !mine()?.urgent && seats.some((_, s) => s !== me && channel.hand(s).some((c) => c.urgent))) wait += 650
      goAt = t + wait
    }
    const judge = (t: number, others: Seat[]): void => {
      if (person.crossed === 'hold') return
      if (person.crossed === 'yield') return void (letGoAt = t + r.between(60, 400))
      if (person.crossed === 'mixed') return void (letGoAt = t + (r.next() < 0.5 ? r.between(60, 400) : r.between(700, 1500)))
      const call = mine()
      const wall = others.some((s) => {
        const o = seats[s] as Sitting
        return (o.who === 'tank' || o.who === 'essay') && !o.person
      })
      const theirRed = others.some((s) => channel.hand(s)[0]?.urgent)
      if (call?.urgent && !wall) return
      if (wall || theirRed) letGoAt = t
      else if (others.some((s) => (seats[s] as Sitting).person)) letGoAt = channel.said(me) > 0.5 ? Infinity : t + r.between(0, 200)
    }
    return {
      get presses() { return presses },
      see(at: number, moment: Moment) { inbox.push({ at: at + r.between(...person.react), moment }) },
      act(t: number) {
        while (inbox.length > 0 && (inbox[0] as { at: number }).at <= t) {
          const { moment } = inbox.shift() as { moment: Moment }
          if ('seat' in moment && moment.seat === me && moment.kind !== 'clear') continue
          switch (moment.kind) {
            case 'inhale': inhaling.add(moment.seat); if (person.reads && !held && !(person.crossed === 'judge' && mine()?.urgent)) goAt = Infinity; break
            case 'swallow': inhaling.delete(moment.seat); if (goAt === Infinity) plan(t); break
            case 'talk': inhaling.delete(moment.seat); talking.add(moment.seat); if (!person.deaf && !held) goAt = Infinity; break
            case 'cross': if (held && moment.seats.includes(me)) judge(t, moment.seats.filter((s) => s !== me)); break
            case 'stop': case 'heard': case 'lost': talking.delete(moment.seat); break
            case 'clear': if (moment.seat === null) { talking.clear(); plan(t) } else letGoAt = Infinity; break
            case 'wave': talking.clear(); inhaling.clear(); break
            case 'deal': if (goAt === Infinity || (moment.call.seat === me && moment.call.urgent)) plan(t); break
          }
        }
        if (person.taps) {
          if (t % (2 * person.taps) === 0) { channel.down(me, t); presses++ }
          if (t % (2 * person.taps) === person.taps) channel.up(me, t)
          return
        }
        if (held && !channel.talking(me)) { held = false; letGoAt = Infinity; channel.up(me, t); if (person.deaf) goAt = t + 80 }
        if (held && t >= letGoAt) { held = false; letGoAt = Infinity; channel.up(me, t); if (person.deaf) goAt = t + 80; else if (talking.size === 0) plan(t) }
        if (!held && t >= goAt && mine()) { goAt = Infinity; held = true; presses++; channel.down(me, t); if (!channel.talking(me)) held = false }
        else if (!held && goAt === Infinity && mine() && (person.deaf || (talking.size === 0 && (!person.reads || inhaling.size === 0))) && r.next() < 0.02) plan(t)
      },
    }
  }

  let t = 0
  for (; !channel.done && t < 200_000; t += 10) {
    for (const m of minds) m.act(t)
    for (const moment of channel.advance(t)) {
      moments.push(moment)
      for (const m of minds) m.see(t, moment)
    }
  }
  const idle = players.map((_, i) => {
    const mine = moments.filter((m) => (m.kind === 'deal' && m.call.seat === first + i) || ((m.kind === 'heard' || m.kind === 'lost') && m.seat === first + i))
    let [cards, since, most] = [0, 0, 0]
    for (const m of mine) {
      if (m.kind === 'deal' && cards++ === 0) most = Math.max(most, m.at - since)
      else if (m.kind !== 'deal' && --cards === 0) since = m.at
    }
    return Math.max(most, cards > 0 ? 0 : t - since) / 1000
  })
  const count = (kind: Moment['kind']): number => moments.filter((m) => m.kind === kind).length
  const bySeat = (kind: 'heard' | 'deal'): number[] => seats.map((_, s) => moments.filter((m) => m.kind === kind && (m.kind === 'deal' ? m.call.seat : (m as { seat: Seat }).seat) === s).length)
  return {
    names: seats.map((s) => (s.person ? 'you' : s.who)),
    height: channel.height,
    heardBySeat: bySeat('heard'),
    dealtBySeat: bySeat('deal'),
    crossings: count('cross'),
    afterYou: count('afterYou'),
    mutes: new Set(moments.flatMap((m) => (m.kind === 'muted' ? [m.until] : []))).size,
    presses: minds.map((m) => m.presses),
    idle,
    seconds: t / 1000,
    air: [channel.air.clear, channel.air.crossed, channel.air.quiet],
    lifts: moments.flatMap((m) => (m.kind === 'waveEnd' ? [m.lift] : [])),
    moments,
  }
}
