import { describe, expect, it } from 'vitest'
import { GONE, obey } from '../tools/obey.ts'

describe('The sign at a seat', () => {
  const rounds = [1, 2, 3, 5].map((people) => Array.from({ length: 12 }, (_, i) => obey(people, `signs ${i}`)))

  it('sends nobody into a sentence that somebody else is in the middle of', () => {
    // Whoever has just started was not on the air yet when the finger could still have been called back.
    for (const { late } of rounds.flat()) expect(Math.max(0, ...late)).toBeLessThanOrEqual(GONE + 10)
  })

  it('says ready only to a finger that will be heard', () => {
    const kept = rounds.flat().flatMap(({ ready }) => ready)
    expect(kept.every((heard) => heard)).toBe(true)
  })

  it('is enough to get somewhere, however many play', () => {
    for (const table of rounds) expect(table.reduce((sum, { height }) => sum + height, 0) / table.length).toBeGreaterThan(5.5)
  })
})
