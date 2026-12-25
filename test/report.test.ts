import { describe, expect, it } from 'vitest'
import type { Name } from '../src/sim/cast.ts'
import type { Call, Moment, Seat } from '../src/sim/channel.ts'
import { advice, lesson, Reporter, type Report, verdicts } from '../src/sim/report.ts'
import { lineId } from '../src/sim/script.ts'

const SEATS = [{ who: 'um' as Name, person: true, key: 'Q' }, { who: 'tank' as Name, person: false }, { who: 'hush' as Name, person: false }, { who: 'dash' as Name, person: true, key: 'P' }]
const ALONE = SEATS.map((seat, i) => ({ ...seat, person: i === 0 }))
let ids = 0
const call = (seat: Seat, urgent = false, dealtAt = 0): Call => ({ id: ids++, seat, wave: 0, urgent, line: lineId((SEATS[seat] as (typeof SEATS)[number]).who, urgent, 0), ms: 900, dealtAt, dueAt: 4000 })
const report = (moments: Moment[], seats = SEATS): Report => {
  const reporter = new Reporter(seats)
  // Something was heard at some point. Otherwise there is only one thing to say.
  const fine = call(1, false, -2000)
  for (const m of [{ at: 0, kind: 'deal', call: fine }, { at: 0, kind: 'talk', seat: 1, call: fine }, { at: 0, kind: 'heard', seat: 1, call: fine, waited: 0 }, ...moments] as Moment[]) reporter.note(m)
  return reporter.close(5)
}
/** What a squad would be told after these moments. */
const told = (moments: Moment[], seats = SEATS): string => advice(report(moments, seats), seats)

describe('What a squad is told', () => {
  it('names the one they talked over, and for how long', () => {
    const [mine, theirs] = [call(0), call(1)]
    const moments: Moment[] = [
      { at: 300, kind: 'talk', seat: 0, call: mine }, { at: 500, kind: 'talk', seat: 1, call: theirs }, { at: 500, kind: 'cross', seats: [0, 1], gap: 200 },
      { at: 2800, kind: 'stop', seat: 0, call: mine, said: 0, over: true }, { at: 2800, kind: 'clear', seat: 1 }, { at: 3700, kind: 'heard', seat: 1, call: theirs, waited: 0 }, { at: 4000, kind: 'lost', seat: 0, call: mine },
    ]
    expect(told(moments)).toBe('Q and TANK talked over each other for 2.3\u00a0s. TANK never stops. Let go first.')
    expect(told(moments, ALONE)).toBe('You and TANK talked over each other for 2.3\u00a0s. TANK never stops. Let go first.')
  })

  it('shows what was said while something red burned', () => {
    const [red, plain] = [call(1, true), call(3)]
    expect(told([{ at: 200, kind: 'talk', seat: 3, call: plain }, { at: 1900, kind: 'lost', seat: 1, call: red }, { at: 2000, kind: 'heard', seat: 3, call: plain, waited: 0 }])).toMatch(/^“.+” burned while P said “.+” Red cards go first\.$/)
  })

  it('tells the polite ones to go', () => {
    const mine = call(0)
    expect(told([{ at: 4000, kind: 'lost', seat: 0, call: mine }], ALONE)).toMatch(/^Nobody talked for 4\.0\u00a0s, and you still had “.+” to say\. Just go\.$/)
  })

  it('does not blame anybody for a silence that was the breath of somebody else', () => {
    expect(told([{ at: 100, kind: 'inhale', seat: 1, until: 5000 }, { at: 4000, kind: 'lost', seat: 0, call: call(0) }])).toBe('Red cards first. Then the rest, before the bar runs out.')
  })

  it('speaks up for the quiet ones', () => {
    expect(told([{ at: 4000, kind: 'lost', seat: 2, call: call(2) }, { at: 4000, kind: 'lost', seat: 2, call: call(2) }])).toBe('HUSH had 2 things to say and never got a gap. HUSH needs silence. Leave some.')
  })

  it('notices a finger that is too short', () => {
    const cut = [1, 2, 3].flatMap((i): Moment[] => { const c = call(0); return [{ at: i * 500, kind: 'talk', seat: 0, call: c }, { at: i * 500 + 300, kind: 'stop', seat: 0, call: c, said: 0.4, over: false }] })
    expect(told(cut, ALONE)).toBe('You let go 3 times before the end. Hold it until the last word.')
  })

  it('counts the time on the clock once, however many things were lost to it', () => {
    const [mine, theirs] = [call(0), call(1)]
    const moments: Moment[] = [
      { at: 1000, kind: 'talk', seat: 0, call: mine }, { at: 1200, kind: 'talk', seat: 1, call: theirs }, { at: 1200, kind: 'cross', seats: [0, 1], gap: 200 },
      { at: 3200, kind: 'stop', seat: 0, call: mine, said: 0, over: true }, { at: 3200, kind: 'clear', seat: 1 },
      { at: 4000, kind: 'lost', seat: 0, call: mine }, { at: 4000, kind: 'lost', seat: 1, call: theirs }, { at: 4000, kind: 'lost', seat: 2, call: call(2) },
    ]
    expect(told(moments)).toMatch(/for 2\.0\u00a0s\./)
  })

  it('tells somebody who never lets go that every sentence needs a press', () => {
    const reporter = new Reporter(ALONE)
    for (let i = 0; i < 500; i++) reporter.stuck(17)
    expect(advice(reporter.close(3), ALONE)).toBe('Every sentence needs a press of its own. Let go, then hold again.')
  })
})

describe('What is written on the desk signs', () => {
  const cut = (at: number, seats: Seat[], gap: number): Moment => ({ at, kind: 'cross', seats, gap })

  it('counts who came second, and lets it go if it was a tie', () => {
    const r = report([cut(1000, [3, 0], 300), cut(2000, [1, 0], 900), cut(3000, [0, 3], 60)])
    expect(verdicts(r, SEATS).map((v) => v.text)).toEqual(['cut in twice', '1 of 1 heard', '0 of 0 heard', 'never cut in'])
    expect(verdicts(r, SEATS).map((v) => v.worst)).toEqual([true, false, false, false])
  })

  it('does not point at anybody unless it is clear who', () => {
    expect(verdicts(report([cut(1000, [3, 0], 300)]), SEATS).some((v) => v.worst)).toBe(false)
    expect(verdicts(report([cut(1, [3, 0], 300), cut(2, [3, 0], 300), cut(3, [0, 3], 300), cut(4, [0, 3], 300)]), SEATS).some((v) => v.worst)).toBe(false)
    // A teammate made of cardboard cannot be embarrassed.
    expect(verdicts(report([cut(1, [0, 1], 300), cut(2, [0, 1], 300), cut(3, [0, 1], 300)]), SEATS).some((v) => v.worst)).toBe(false)
  })

  it('knows which teammate the lesson was about', () => {
    expect(lesson(report([{ at: 4000, kind: 'lost', seat: 2, call: call(2) }]), SEATS)).toBe(2)
    expect(lesson(report([{ at: 4000, kind: 'lost', seat: 0, call: call(0) }]), SEATS)).toBeNull()
  })
})
