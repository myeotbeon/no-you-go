import { describe, expect, it } from 'vitest'
import { rng } from '../src/kernel/rng.ts'
import { CAST, castFour, NAMES } from '../src/sim/cast.ts'
import { Channel, type Moment, type Script, type Sitting } from '../src/sim/channel.ts'
import { newScript } from '../src/sim/script.ts'
import { type Press, Replay, type Take, withoutYou } from '../src/sim/take.ts'
import { NINE, type Wave } from '../src/sim/waves.ts'

const you: Sitting = { who: 'um', person: true }
const also: Sitting = { who: 'sorry', person: true }
const second: Script = (_, urgent) => ({ line: urgent ? 'red' : 'plain', ms: 1000 })
const wave = (over: Partial<Wave> = {}): Wave => ({ calls: 2, urgent: 0, alone: 0.5, slack: 1, grace: 8000, perPerson: 0, spread: 0, urgentFuse: 2000, tempo: 1, ...over })
const two = (over: Partial<Wave> = {}, waves = 1): Channel => new Channel([you, also], Array.from({ length: waves }, () => wave(over)), second, 'test')
const kinds = (moments: Moment[]): string[] => moments.map((m) => m.kind)
const only = <K extends Moment['kind']>(moments: Moment[], kind: K) => moments.filter((m): m is Extract<Moment, { kind: K }> => m.kind === kind)

describe('hold to talk', () => {
  it('a sentence that is alone to the end is heard', () => {
    const c = two()
    c.down(0, 100)
    c.advance(1099)
    expect(c.said(0)).toBeCloseTo(0.999, 3)
    expect(only(c.advance(1100), 'heard')).toMatchObject([{ at: 1100, seat: 0, waited: 1100 }])
    expect(c.hand(0)).toHaveLength(0)
  })

  it('letting go early loses the sentence, not the thing to say', () => {
    const c = two()
    c.down(0, 100)
    c.up(0, 900)
    expect(only(c.advance(900), 'stop')).toMatchObject([{ seat: 0, said: 0.8, over: false }])
    expect(c.hand(0)).toHaveLength(1)
    c.down(0, 1000)
    expect(only(c.advance(1999), 'heard')).toHaveLength(0)
    expect(only(c.advance(2000), 'heard')).toHaveLength(1)
  })

  it('two at once: nobody is heard for as long as both go on', () => {
    const c = two()
    c.down(0, 100)
    c.down(1, 111)
    const moments = c.advance(5000)
    expect(only(moments, 'cross')).toMatchObject([{ seats: [0, 1], gap: 11 }])
    expect(only(moments, 'heard')).toHaveLength(0)
    expect(c.air.crossed).toBe(4889)
  })

  it('cutting in on the last word costs the whole sentence', () => {
    const c = two()
    c.down(0, 0)
    c.down(1, 990)
    c.up(1, 1100)
    expect(only(c.advance(2099), 'heard')).toHaveLength(0)
    expect(only(c.advance(2100), 'heard')).toMatchObject([{ seat: 0, at: 2100 }])
  })

  it('whoever keeps talking starts again when the other lets go', () => {
    const c = two()
    c.down(0, 0)
    c.down(1, 500)
    c.up(0, 700)
    const moments = c.advance(1700)
    expect(only(moments, 'clear')[0]).toMatchObject({ at: 700, seat: 1 })
    expect(only(moments, 'heard')).toMatchObject([{ seat: 1, at: 1700 }])
  })

  it('"sorry." "no, you go."', () => {
    const c = two()
    c.down(0, 0)
    c.down(1, 50)
    c.up(0, 400)
    c.up(1, 600)
    expect(only(c.advance(700), 'afterYou')).toMatchObject([{ seats: [0, 1], gap: 200 }])
  })

  it('every sentence needs a press of its own', () => {
    const c = two({ calls: 4 })
    c.down(0, 0)
    c.advance(3000)
    expect(c.talking(0)).toBe(false)
    expect(c.hand(0)).toHaveLength(1)
  })

  it('a key that is already down when the thing to say arrives says it', () => {
    const c = two({ calls: 4, spread: 0.4 })
    c.advance(0)
    const empty = [0, 1].find((s) => c.hand(s).length === 0) as number
    c.down(empty, 10)
    expect(c.talking(empty)).toBe(false)
    expect(c.holding(empty)).toBeGreaterThan(0)
    const moments = c.advance(8000)
    const mine = moments.filter((m) => m.kind === 'talk' && m.seat === empty)
    const dealt = moments.find((m) => m.kind === 'deal' && m.call.seat === empty)
    expect(mine).toHaveLength(1)
    expect(mine[0]?.at).toBe(dealt?.at)
  })

  it('but never by cutting in on somebody', () => {
    const c = two({ calls: 4, spread: 0.1 })
    c.advance(0)
    const [first, second] = c.hand(0).length > 0 ? ([0, 1] as const) : ([1, 0] as const)
    c.down(first, 5)
    c.down(second, 10)
    // Now the next thing to say arrives, and it is for the one who is waiting. The other one is in the middle of a sentence.
    let now: number = 10
    while (c.hand(second).length === 0) c.advance((now += 10))
    expect(c.talking(first)).toBe(true)
    expect(c.talking(second)).toBe(false)
    // It does not come out by itself later on, either: they have to let go, and hold again.
    expect(c.waiting(second)).toBe(false)
    const moments = c.advance(6000)
    expect(only(moments, 'heard')).toHaveLength(1)
    expect(moments.some((m) => m.kind === 'talk' && m.seat === second)).toBe(false)
  })

  it('and one that has been let go again does not', () => {
    const c = two({ calls: 4, spread: 0.4 })
    c.advance(0)
    const empty = [0, 1].find((s) => c.hand(s).length === 0) as number
    c.down(empty, 10)
    c.up(empty, 20)
    expect(only(c.advance(8000), 'talk')).toHaveLength(0)
  })

  it('whoever holds on through being muted is heard after it', () => {
    const c = two()
    for (let t = 0; t < 800; t += 200) {
      c.down(0, t)
      c.up(0, t + 60)
    }
    c.down(0, 800)
    const [muted] = only(c.advance(800), 'muted')
    expect(only(c.advance(5000), 'talk').map((m) => m.at)).toEqual([muted?.until])
  })

  it('tapping slowly is still tapping, and it costs more every time', () => {
    const c = two({ grace: 60_000 })
    for (let t = 0; t < 12_000; t += 360) {
      c.down(0, t)
      c.up(0, t + 180)
    }
    // Every press while it lasts says so again, with the same end.
    const plugs = new Map(only(c.advance(12_000), 'muted').reverse().map((m) => [m.until, m.until - m.at]))
    expect([...plugs.values()].reverse().slice(0, 3)).toEqual([1500, 3000, 6000])
  })

  it('tapping like a woodpecker gets you muted, and nobody else', () => {
    const c = two()
    for (let t = 0; t < 800; t += 200) {
      c.down(0, t)
      c.up(0, t + 60)
    }
    c.down(0, 800)
    const moments = c.advance(800)
    expect(only(moments, 'muted').length).toBeGreaterThan(0)
    expect(c.talking(0)).toBe(false)
    c.down(1, 810)
    expect(only(c.advance(1810), 'heard')).toMatchObject([{ seat: 1 }])
  })
})

describe('time running out', () => {
  it('a voice that is alone may finish its sentence', () => {
    const c = two({ slack: 1, grace: 0 })
    c.down(0, 1500)
    const moments = c.advance(2500)
    expect(only(moments, 'lost')).toMatchObject([{ seat: 1, at: 2000 }])
    expect(only(moments, 'heard')).toMatchObject([{ seat: 0, at: 2500 }])
  })

  it('but not if somebody talks over it', () => {
    const c = two({ slack: 1, grace: 0, calls: 3, urgent: 0 })
    c.advance(0)
    c.down(0, 2900)
    c.down(1, 2950)
    const moments = c.advance(4000)
    expect(only(moments, 'heard')).toHaveLength(0)
    expect(only(moments, 'waveEnd')).toMatchObject([{ lift: 0, heard: 0, of: 3 }])
  })

  it('a wave where everybody was heard lifts the squad by exactly one cloud', () => {
    const c = two({}, 2)
    c.down(0, 0)
    c.down(1, 1200)
    expect(only(c.advance(2200), 'waveEnd')).toMatchObject([{ lift: 1, height: 1 }])
    const moments = c.advance(60_000)
    expect(only(moments, 'end')).toMatchObject([{ height: 1 }])
    expect(c.done).toBe(true)
  })

  it('an urgent call counts twice', () => {
    const c = two({ urgent: 1 })
    const moments = c.advance(60_000)
    expect(only(moments, 'lost')).toHaveLength(2)
    const d = two({ urgent: 1 })
    d.advance(0)
    const plain = d.hand(0)[0]?.urgent ? 1 : 0
    d.down(plain, 10)
    expect(only(d.advance(60_000), 'waveEnd')[0]?.lift).toBeCloseTo(1 / 3)
  })
})

describe('the computer teammates', () => {
  const table = (person = false): Sitting[] => [...castFour(rng('x')).map((who) => ({ who, person: false })), { who: 'lag', person }]

  it('always breathe in before they talk', () => {
    const c = new Channel(table(), NINE, second, 'breath')
    const moments = c.advance(200_000)
    expect(c.done).toBe(true)
    const breath = new Map<number, number>()
    let checked = 0
    for (const m of moments) {
      if (m.kind === 'inhale') breath.set(m.seat, m.until)
      if (m.kind !== 'talk') continue
      const until = breath.get(m.seat)
      // The only other way in is cutting in for an urgent call.
      if (until === undefined || until !== m.at) expect(m.call.urgent).toBe(true)
      else checked++
      breath.delete(m.seat)
    }
    expect(checked).toBeGreaterThan(20)
  })

  it('there is always one you must let go and one who lets you', () => {
    for (let i = 0; i < 200; i++) {
      const four = castFour(rng(`c${i}`))
      expect(new Set(four).size).toBe(4)
      expect(four.some((n) => n === 'tank' || n === 'essay')).toBe(true)
      expect(four.some((n) => n === 'sorry' || n === 'um')).toBe(true)
    }
    expect(NAMES.every((n) => CAST[n].inhale >= 200)).toBe(true)
  })

  it('the same seed and the same hands give the same minute, however time is cut up', () => {
    const play = (step: number): string => {
      const c = new Channel(table(true), NINE, second, 'again')
      const presses = Array.from({ length: 60 }, (_, i) => i * 1117 + 400)
      const all: Moment[] = []
      let next = 0
      for (let t = 0; !c.done; t += step) {
        while (next < presses.length && (presses[next] as number) <= t) {
          const at = presses[next++] as number
          c.down(4, at)
          c.up(4, at)
        }
        all.push(...c.advance(t))
      }
      return JSON.stringify(all.map(({ at, ...rest }) => ({ ...rest, at: Math.round(at) })))
    }
    expect(play(5)).toBe(play(50))
  })

  it('never leaves a wave open or a call unaccounted for', () => {
    for (let i = 0; i < 40; i++) {
      const c = new Channel(table(), NINE, (who, urgent, r) => ({ line: '', ms: r.between(400, 1100) * CAST[who].wordy * (urgent ? 0.7 : 1) }), `s${i}`)
      const moments = c.advance(300_000)
      expect(c.done).toBe(true)
      const dealt = only(moments, 'deal').length
      expect(only(moments, 'heard').length + only(moments, 'lost').length).toBe(dealt)
      expect(kinds(moments).filter((k) => k === 'waveEnd')).toHaveLength(9)
      expect(c.height).toBeGreaterThan(0)
      expect(c.height).toBeLessThanOrEqual(9)
    }
  })
})

describe('a session is a seed and a list of presses', () => {
  const seats: Sitting[] = [{ who: 'tank', person: false }, { who: 'dash', person: false }, { who: 'also', person: true }, { who: 'hush', person: true }, { who: 'sorry', person: false }]
  const presses: Press[] = Array.from({ length: 90 }, (_, i): Press => [Math.round(i * 353.7), i % 4 < 2 ? 2 : 3, i % 2 === 0 ? 1 : 0])
  const take: Take = { seed: 'again', seats, presses }

  it('comes out the same however it is cut into frames', () => {
    const run = (frame: number): string => {
      const replay = new Replay(take, NINE, newScript())
      const moments: Moment[] = []
      for (let t = 0; t < 120_000; t += frame) moments.push(...replay.advance(t))
      moments.push(...replay.advance(200_000))
      return JSON.stringify([moments, replay.channel.height, replay.channel.air])
    }
    const whole = run(1000)
    expect(run(1000 / 60)).toBe(whole)
    expect(run(7.31)).toBe(whole)
    expect(whole).toContain('waveEnd')
  })

  it('comes out the same at any time of the day', () => {
    const run = (from: number): string => {
      const replay = new Replay(take, NINE, newScript(), from)
      return JSON.stringify(replay.advance(from + 200_000).map((m) => [m.kind, m.at - Math.round(from)]))
    }
    expect(run(81_234_567.891)).toBe(run(0))
  })

  it('what there is to say does not depend on how it is said', () => {
    const said = (hands: Press[]): string[] => new Replay({ ...take, presses: hands }, NINE, newScript()).advance(300_000).flatMap((m) => (m.kind === 'deal' ? [`${m.call.wave} ${m.call.seat} ${m.call.line}`] : []))
    expect(said([])).toEqual(said(presses))
  })

  it('knows how the minute goes with a box in the empty seats', () => {
    const height = withoutYou(take, NINE, newScript())
    expect(height).toBeGreaterThan(0)
    expect(height).toBeLessThanOrEqual(9)
    expect(withoutYou(take, NINE, newScript())).toBe(height)
  })
})

describe('somebody walks away', () => {
  it('a stand-in keeps the chair warm until they press again', () => {
    const c = new Channel([{ who: 'dash', person: true }, also], [wave()], second, 'test')
    c.advance(10)
    c.standIn(0, 10)
    expect(c.standingIn(0)).toBe(true)
    expect(only(c.advance(3000), 'heard')).toMatchObject([{ seat: 0 }])
    c.down(0, 3000)
    expect(c.standingIn(0)).toBe(false)
  })

  it('does not keep talking for somebody who left with the key down', () => {
    const c = new Channel([{ who: 'hush', person: true }, also], [wave()], second, 'test')
    c.down(0, 100)
    c.standIn(0, 200)
    expect(c.talking(0)).toBe(false)
  })
})

describe('the open microphone', () => {
  it('has no clock, no score and never runs out of things to say', () => {
    const c = new Channel([you, also], [], second, 'test')
    for (let i = 0; i < 5; i++) {
      c.down(0, i * 2000)
      expect(only(c.advance(i * 2000 + 1500), 'heard')).toHaveLength(1)
      expect(c.hand(0)).toHaveLength(1)
    }
    expect(c.height).toBe(0)
    expect(c.done).toBe(false)
  })
})
