import { describe, expect, it } from 'vitest'
import { Rerun } from '../src/home/rerun.ts'
import { minute } from '../src/home/minute.ts'
import { DEAF, type Ears } from '../src/show/booth.ts'
import type { Sitting } from '../src/sim/channel.ts'
import { type Change, Encore } from '../src/sim/encore.ts'
import { lengths } from '../src/sound/lines.ts'
import { day } from '../tools/day.ts'

const PERSON: Sitting = { who: 'dash', person: true }
const MATE: Sitting = { who: 'um', person: false }

type Hands = [at: number, seat: number, what: 1 | 0][]

/** Nine clouds are over at 1000. What do these hands make of it, if somebody looks this often? */
function chord(seats: Sitting[], hands: Hands, every = 1000 / 60, away: number[] = []) {
  const down = seats.map((): number | null => null)
  const encore = new Encore(1000)
  const changes: Change[] = []
  let now = 0
  for (const left = [...hands]; !encore.over && now < 20_000; now += every) {
    for (let hand = left[0]; hand && hand[0] <= now; hand = left[0]) {
      const [at, seat, what] = left.shift() as Hands[number]
      down[seat] = what ? at : null
    }
    if (now >= 1000) changes.push(...encore.advance({ now: Math.floor(now), seats, standingIn: (seat) => away.includes(seat), heldSince: (seat) => down[seat] ?? null }))
  }
  return { encore, changes, over: now, on: changes.filter((c) => c.on), off: changes.filter((c) => !c.on) }
}

describe('The last chord', () => {
  it('takes everybody who holds a key, and the teammates come in behind the first of them', () => {
    const { encore, on, off } = chord([MATE, PERSON, MATE, PERSON, MATE], [[1700, 1, 1], [1783, 3, 1]])
    expect(on.map(({ seat, at }) => [seat, at])).toEqual([[1, 1700], [3, 1783], [0, 1860], [2, 1970], [4, 2080]])
    expect(encore.apart).toBe(83)
    // Nobody lets go, so it ends for all of them in the same breath.
    expect(new Set(off.map(({ at }) => at)).size).toBe(1)
    expect(off).toHaveLength(5)
    expect(off[0]?.at).toBeGreaterThanOrEqual(1700 + 2700)
    expect(off[0]?.at).toBeLessThan(1700 + 2720)
  })

  it('does not depend on how often somebody looks', () => {
    const seats = [PERSON, PERSON, PERSON, MATE, MATE]
    const hands: Hands = [[1412, 2, 1], [1503, 0, 1], [1741, 1, 1]]
    const [smooth, slow] = [1000 / 144, 140].map((every) => chord(seats, hands, every)) as [ReturnType<typeof chord>, ReturnType<typeof chord>]
    expect(smooth.encore.apart).toBe(329)
    expect(slow.encore.apart).toBe(329)
    const when = ({ on }: typeof slow): number[][] => on.map(({ seat, at }) => [seat, at]).sort((a, b) => (a[0] as number) - (b[0] as number))
    expect(when(slow)).toEqual(when(smooth))
  })

  it('is over when everybody has let go, but not before the word is out', () => {
    const early = chord([PERSON, PERSON, MATE, MATE, MATE], [[1500, 0, 1], [1520, 1, 1], [1600, 0, 0], [1650, 1, 0]])
    expect(Math.max(...early.off.map(({ at }) => at))).toBeGreaterThanOrEqual(2400)
    expect(early.over).toBeLessThan(3000)
    const later = chord([PERSON, PERSON, MATE, MATE, MATE], [[1500, 0, 1], [1520, 1, 1], [2700, 0, 0], [3100, 1, 0]])
    expect(later.off.find(({ seat }) => seat === 0)?.at).toBeLessThan(2720)
    expect(later.off.filter(({ seat }) => seat > 1).every(({ at }) => at >= 3100 && at < 3120)).toBe(true)
  })

  it('waits for nobody', () => {
    const { changes, encore, over } = chord([PERSON, PERSON, MATE, MATE, MATE], [])
    expect(changes).toEqual([])
    expect(encore.apart).toBeNull()
    expect(over).toBeLessThan(5000)
  })

  it('counts a key that was down already from the first moment, and says nothing about who is missing', () => {
    const { encore, on } = chord([PERSON, PERSON, PERSON, MATE, MATE], [[400, 0, 1], [1900, 1, 1]])
    expect(on[0]).toEqual({ seat: 0, at: 1000, on: true })
    expect(encore.apart).toBeNull()
  })

  it('has somebody singing in for whoever has walked away', () => {
    const { encore, on } = chord([PERSON, PERSON, PERSON, MATE, MATE], [[1500, 0, 1], [1590, 1, 1]], undefined, [2])
    expect(on).toHaveLength(5)
    expect(on.find(({ seat }) => seat === 2)?.at).toBe(1660)
    expect(encore.apart).toBe(90)
  })

  it('is the same chord at the booth, on the chart and in somebody\'s pocket', async () => {
    const { entries } = await day(12, 'chords')
    let whole = 0
    for (const { take } of entries) {
      const { chord: spans, clouds, end, ms } = minute(take, lengths())
      const sung: number[][] = []
      const ears: Ears = { ...DEAF, sing: (seat, at) => void sung.push([seat, at]) }
      const rerun = new Rerun(take, lengths(), ears)
      while (!rerun.over) rerun.tick(1000 / 60)
      expect(sung).toEqual(spans.map(({ seat, from }) => [seat, from]))
      expect(clouds).toHaveLength(9)
      expect(spans.every(({ from, to }) => from >= end && to > from && to <= ms)).toBe(true)
      if (spans.length === 5) whole++
    }
    expect(whole).toBeGreaterThan(8)
  })
})
