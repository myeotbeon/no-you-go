import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Meter } from '../src/kernel/meter'
import { rng } from '../src/kernel/rng'
import { Scope, ScopeClosedError } from '../src/kernel/scope'

describe('Scope', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('puts back listeners, timers and children on close, newest first', () => {
    const order: string[] = []
    const target = new EventTarget()
    const scope = new Scope('round')
    const heard = vi.fn()
    scope.hold('first', () => order.push('first'))
    scope.listen(target, 'press', heard)
    scope.after(1000, heard)
    scope.every(100, heard)
    scope.child('photo').hold('inner', () => order.push('inner'))
    expect(scope.size).toBe(5)
    scope.close()
    target.dispatchEvent(new Event('press'))
    vi.advanceTimersByTime(5000)
    expect(heard).not.toHaveBeenCalled()
    expect(scope.audit()).toEqual([])
    expect(order).toEqual(['inner', 'first'])
  })

  it('forgets a timer once it has fired', () => {
    const scope = new Scope('round')
    const fn = vi.fn()
    scope.after(50, fn)
    vi.advanceTimersByTime(50)
    expect(fn).toHaveBeenCalledOnce()
    expect(scope.size).toBe(0)
  })

  it('forgets a child that has gone home by itself', () => {
    const scope = new Scope('booth')
    const inner = vi.fn()
    for (let i = 0; i < 100; i++) {
      const panel = scope.child('staff')
      panel.hold('inner', inner)
      panel.close()
      panel.close()
    }
    expect(inner).toHaveBeenCalledTimes(100)
    expect(scope.audit()).toEqual([])
  })

  it('refuses to open anything after close and still puts the late thing back', () => {
    const scope = new Scope('round')
    scope.close()
    const release = vi.fn()
    expect(() => scope.hold('late', release)).toThrow(ScopeClosedError)
    expect(release).toHaveBeenCalledOnce()
  })

  it('one failing release does not keep the others open', () => {
    const scope = new Scope('round')
    const other = vi.fn()
    scope.hold('good', other)
    scope.hold('bad', () => {
      throw new Error('stuck')
    })
    expect(() => scope.close()).toThrow(AggregateError)
    expect(other).toHaveBeenCalledOnce()
    expect(scope.size).toBe(0)
  })
})

describe('rng', () => {
  it('repeats exactly for the same seed and differs for another', () => {
    const take = (seed: string): number[] => {
      const r = rng(seed)
      return Array.from({ length: 6 }, () => r.next())
    }
    expect(take('booth-1')).toEqual(take('booth-1'))
    expect(take('booth-1')).not.toEqual(take('booth-2'))
  })

  it('is flat enough for a game', () => {
    const r = rng('flat')
    const bins = new Array<number>(10).fill(0)
    for (let i = 0; i < 100_000; i++) bins[Math.floor(r.next() * 10)]!++
    for (const n of bins) expect(Math.abs(n - 10_000)).toBeLessThan(400)
  })
})

describe('Meter', () => {
  it('reports quantiles without keeping samples', () => {
    const m = new Meter(0.5, 200)
    for (let i = 1; i <= 1000; i++) m.add(i / 20)
    expect(m.count).toBe(1000)
    expect(m.max).toBe(50)
    // Never better than the truth, and at most one bin worse.
    for (const [q, truth] of [[0.5, 25], [0.99, 49.5]] as const) {
      expect(m.quantile(q)).toBeGreaterThanOrEqual(truth)
      expect(m.quantile(q)).toBeLessThanOrEqual(truth + 0.5)
    }
    m.add(10_000)
    expect(m.quantile(1)).toBe(10_000)
  })
})
