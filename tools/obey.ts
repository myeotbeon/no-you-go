import { rng } from '../src/kernel/rng.ts'
import { castFour, NAMES } from '../src/sim/cast.ts'
import { Channel, type Seat, type Sitting } from '../src/sim/channel.ts'
import { newScript } from '../src/sim/script.ts'
import { NINE } from '../src/sim/waves.ts'
import { lengths } from '../src/sound/lines.ts'
import { prompt } from '../src/stage/prompt.ts'

const VOICES = lengths()
/** A finger that is this close to the key cannot be called back any more, ms. */
export const GONE = 180

/**
 * A whole round with people who hear nothing and look at nothing but the sign at their own seat. They need a quarter to half a second to do what it says.
 * node tools/obey.ts prints how far that gets them.
 */
export function obey(people: number, seed: string) {
  const r = rng(`${seed}/fingers`)
  const four = castFour(rng(seed))
  const fifth = NAMES.find((who) => !four.includes(who)) as Sitting['who']
  const seats = [...four, fifth].map((who, seat): Sitting => ({ who, person: seat < people }))
  const c = new Channel(seats, NINE, newScript(VOICES), seed)
  const signs: { words: string; next: { at: number; down: boolean } | null }[] = seats.map(() => ({ words: '', next: null }))
  /** since when each of them has been talking */
  const since = new Map<Seat, number>()
  /** how far into somebody else's sentence each of them came in, ms */
  const late: number[] = []
  /** what became of it when it said "ready" and then there was something to say */
  const ready: boolean[] = []
  for (let now = 0; !c.done; now += 10) {
    const promised = signs.flatMap(({ words }, seat) => (words === 'ready' && c.holding(seat) > 0 ? [seat] : []))
    const quiet = c.talkers.length === 0
    for (const m of c.advance(now)) {
      if (m.kind === 'talk') since.set(m.seat, m.at)
      if (m.kind === 'stop' || m.kind === 'heard' || m.kind === 'lost') since.delete(m.seat)
      if (m.kind === 'deal' && quiet && promised.includes(m.call.seat)) ready.push(c.talking(m.call.seat))
    }
    for (const [seat, sign] of signs.entries()) {
      if (seat >= people) continue
      const [words] = prompt(c, seat)
      if (words !== sign.words) {
        const at = now + r.between(250, 500)
        const next = words === 'hold to talk' ? { at, down: true } : words === 'now let go' || words === 'let go?' ? { at: at + (words === 'let go?' ? r.between(0, 600) : 0), down: false } : null
        if (!sign.next || sign.next.at - now > GONE) sign.next = next
        sign.words = words
      }
      if (!sign.next || now < sign.next.at) continue
      const { down } = sign.next
      sign.next = null
      if (down) {
        const first = Math.min(...[...since].filter(([other]) => other !== seat).map(([, at]) => at))
        if (first < Infinity) late.push(now - first)
        c.down(seat, now)
      } else c.up(seat, now)
      // Whatever it asks for by now is the next thing they do.
      sign.words = ''
    }
  }
  return { height: c.height, late, ready }
}

if (import.meta.main) {
  const ROUNDS = 60
  for (const people of [1, 2, 3, 4, 5]) {
    const rounds = Array.from({ length: ROUNDS }, (_, i) => obey(people, `signs ${i}`))
    const late = rounds.flatMap((round) => round.late)
    console.log(`${people} who only do what the sign says: ${(rounds.reduce((sum, { height }) => sum + height, 0) / ROUNDS).toFixed(1)} clouds, ${(late.length / ROUNDS).toFixed(1)} times a round into somebody else, never later than ${Math.max(0, ...late)} ms after they had begun`)
  }
}
