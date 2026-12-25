import { describe, expect, it } from 'vitest'
import { type PersonName, playSession } from '../tools/people.ts'

const heights = (...people: PersonName[]): number[] => Array.from({ length: 40 }, (_, i) => playSession(people, `fair ${i}`).height)
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length

describe('Is there a game in it', () => {
  const learnt = mean(heights('learnt'))

  it.each(['bulldozer', 'firstAlways', 'doormat', 'shy', 'hammer', 'slowHammer', 'absent'] as const)('somebody who has learnt to listen beats a %s by more than a cloud', (stupid) => {
    expect(learnt - mean(heights(stupid))).toBeGreaterThan(1)
  })

  it('a first try is worth something, and there is room above it', () => {
    const first = mean(heights('first'))
    expect(first).toBeGreaterThan(6)
    expect(learnt - first).toBeGreaterThan(0.8)
  })

  it('cloud nine can be reached, and hardly ever is', () => {
    // These three did it.
    expect(playSession(['agreed', 'agreed', 'agreed'], 'nine 207').height).toBe(9)
    const nines = heights('learnt', 'learnt').concat(heights('learnt')).filter((h) => h > 8.999).length
    expect(nines).toBeLessThan(12)
  })

  it.each(['hammer', 'slowHammer', 'lazyHammer'] as const)('one %s does not take the evening away from four others', (tapper) => {
    const with4 = (one: PersonName): number => mean(heights('first', 'first', 'first', 'first', one))
    expect(with4('first') - with4(tapper)).toBeLessThan(1.6)
  })

  it('does not take somebody who lets go early for somebody who hammers', () => {
    const punished = (['first', 'learnt', 'shy', 'doormat', 'bulldozer', 'agreed'] as const).flatMap((who) => [1, 3, 5].flatMap((n) => Array.from({ length: 10 }, (_, i) => playSession(Array<PersonName>(n).fill(who), `polite ${i}`).mutes)))
    expect(punished.filter((n) => n > 0).length / punished.length).toBeLessThan(0.02)
  })

  it('everybody has had something to say before anybody waits long', () => {
    const waits = Array.from({ length: 30 }, (_, i) => {
      const { moments } = playSession(['first', 'first', 'first', 'first', 'first'], `turns ${i}`)
      const first = [0, 1, 2, 3, 4].map((seat) => moments.find((m) => m.kind === 'deal' && m.call.seat === seat)?.at ?? Infinity)
      return Math.max(...first)
    })
    expect(Math.max(...waits)).toBeLessThan(10_000)
  })

  it('at a full table nobody stands there for long with nothing to say', () => {
    const waits = Array.from({ length: 40 }, (_, i) => playSession(['first', 'first', 'first', 'first', 'first'], `idle ${i}`).idle).flat()
    expect(mean(waits)).toBeLessThan(9)
    expect(waits.filter((s) => s > 13).length / waits.length).toBeLessThan(0.05)
  })

  it('five friends who have agreed on something beat five who have not', () => {
    const five = <T,>(x: T): T[] => [x, x, x, x, x]
    expect(mean(heights(...five('agreed' as const))) - mean(heights(...five('first' as const)))).toBeGreaterThan(1.5)
  })
})
