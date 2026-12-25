import { describe, expect, it } from 'vitest'
import { minute } from '../src/home/minute.ts'
import { Rerun } from '../src/home/rerun.ts'
import { Ledger } from '../src/kernel/ledger.ts'
import { rng } from '../src/kernel/rng.ts'
import { Book, type Entry, isEntry } from '../src/show/book.ts'
import { type Booth, DEAF, type Ears } from '../src/show/booth.ts'
import { Show } from '../src/show/show.ts'
import type { Moment, Sitting } from '../src/sim/channel.ts'
import { type Change, Encore } from '../src/sim/encore.ts'
import type { Press, Take } from '../src/sim/take.ts'
import { lengths } from '../src/sound/lines.ts'
import { Stage } from '../src/stage/stage.ts'
import { LiveAct } from '../src/wall/acts.ts'
import { Bot, KEYS } from '../tools/bot.ts'

const PERSON: Sitting = { who: 'dash', person: true }
const MATE: Sitting = { who: 'um', person: false }

/** Nine clouds are over at 1000. What do these hands make of it, if somebody looks this often? */
function chord(seats: Sitting[], presses: Press[], every = 1000 / 60) {
  const encore = new Encore(1000, { seats, presses })
  const changes: Change[] = []
  let now = 1000
  for (; !encore.over && now < 20_000; now += every) changes.push(...encore.advance(Math.floor(now)))
  return { encore, changes, over: now, on: changes.filter((c) => c.on), off: changes.filter((c) => !c.on) }
}

/** Down for 50 ms, up for 70, and so on. */
const hammer = (seat: number, from: number, to: number): Press[] =>
  Array.from({ length: Math.ceil((to - from) / 120) }, (_, i): Press[] => [[from + 120 * i, seat, 1], [from + 120 * i + 50, seat, 0]]).flat()
const inOrder = (...presses: Press[]): Press[] => presses.sort((a, b) => a[0] - b[0])

describe('The last chord', () => {
  it('takes everybody who holds a key, and the teammates come in behind the first of them', () => {
    const { encore, on, off } = chord([MATE, PERSON, MATE, PERSON, MATE], [[1700, 1, 1], [1783, 3, 1]])
    expect(on.map(({ seat, at }) => [seat, at])).toEqual([[1, 1700], [3, 1783], [0, 1860], [2, 1970], [4, 2080]])
    expect(encore.apart).toBe(83)
    expect(encore.whole).toBe(true)
    // Nobody lets go, so it ends for all of them in the same breath.
    expect(off.map(({ seat, at }) => [seat, at])).toEqual([0, 1, 2, 3, 4].map((seat) => [seat, 1700 + 2700]))
    expect(encore.landed).toBe(4400)
  })

  it('is over when everybody has let go, but not before the word is out', () => {
    const early = chord([PERSON, PERSON, MATE, MATE, MATE], [[1500, 0, 1], [1520, 1, 1], [1950, 0, 0], [1960, 1, 0]])
    expect(early.encore.landed).toBe(1500 + 900)
    expect(early.over).toBeLessThan(3000)
    const later = chord([PERSON, PERSON, MATE, MATE, MATE], [[1500, 0, 1], [1520, 1, 1], [2700, 0, 0], [3100, 1, 0]])
    expect(later.off.map(({ seat, at }) => [seat, at])).toEqual([[0, 2700], [1, 3100], [2, 3100], [3, 3100], [4, 3100]])
  })

  it('waits for nobody', () => {
    const { changes, encore, over } = chord([PERSON, PERSON, MATE, MATE, MATE], [])
    expect(changes).toEqual([])
    expect([encore.landed, encore.apart, encore.whole]).toEqual([null, null, false])
    expect(over).toBeLessThan(5000)
    // Too late is too late: the page has turned.
    expect(chord([PERSON, MATE, MATE, MATE, MATE], [[4900, 0, 1]]).changes).toEqual([])
  })

  it('gives a finger that was down already the time to read what is going on, and says nothing about who is missing', () => {
    const { encore, on } = chord([PERSON, PERSON, PERSON, MATE, MATE], [[400, 0, 1], [1900, 1, 1]])
    expect(on[0]).toEqual({ seat: 1, at: 1900, on: true })
    expect(on.find(({ seat }) => seat === 0)?.at).toBe(2200)
    expect(encore.apart).toBeNull()
    // Somebody alone who has simply not let go hears it all the same.
    const alone = chord([PERSON, MATE, MATE, MATE, MATE], [[400, 0, 1]])
    expect(alone.on[0]).toEqual({ seat: 0, at: 2200, on: true })
    expect(alone.on).toHaveLength(5)
  })

  it('does not end for the others because somebody hammers, or has only just let go', () => {
    const slow: Press[] = [[2600, 1, 1], [3500, 1, 0]]
    const { on, encore } = chord([PERSON, PERSON, MATE, MATE, MATE], inOrder(...hammer(0, 700, 2200), ...slow))
    expect(on.some(({ seat, at }) => seat === 1 && at === 2600)).toBe(true)
    expect(encore.landed).toBe(3500)
    // Alone: they were still on the key when the sign went up, let go, read it, and do what it says.
    const alone = chord([PERSON, MATE, MATE, MATE, MATE], [[400, 0, 1], [1300, 0, 0], [2350, 0, 1], [3300, 0, 0]])
    expect(alone.on[0]).toEqual({ seat: 0, at: 2350, on: true })
    expect(alone.on).toHaveLength(5)
    // And whoever only hammers has had time to look up as well.
    expect(chord([PERSON, MATE, MATE, MATE, MATE], hammer(0, 1040, 2600)).encore.landed).toBeGreaterThanOrEqual(3400)
  })

  it('has somebody singing in for whoever has walked away, until they come back', () => {
    const { encore, on } = chord([PERSON, PERSON, PERSON, MATE, MATE], [[200, 2, -1], [1500, 0, 1], [1590, 1, 1]])
    expect(on).toHaveLength(5)
    expect(on.find(({ seat }) => seat === 2)?.at).toBe(1660)
    expect(encore.people).toBe(2)
    expect(encore.apart).toBe(90)
    const back = chord([PERSON, PERSON, PERSON, MATE, MATE], [[200, 2, -1], [1500, 0, 1], [1590, 2, 1], [1700, 1, 1]])
    expect(back.encore.people).toBe(3)
    expect(back.encore.apart).toBe(200)
  })

  it('does not depend on how often somebody looks, whatever the hands do', () => {
    const r = rng('hands')
    for (let i = 0; i < 300; i++) {
      const seats = Array.from({ length: 5 }, (_, seat) => (seat === 0 || r.next() < 0.5 ? PERSON : MATE))
      const presses = inOrder(...seats.flatMap(({ person }, seat): Press[] => {
        if (!person || r.next() < 0.1) return []
        const mine: Press[] = r.next() < 0.15 ? [[r.int(1, 900), seat, -1]] : []
        for (let at = r.int(900, 2600), what: 1 | 0 = 1; at < 6500; at += r.int(1, r.next() < 0.5 ? 200 : 1500), what = what === 1 ? 0 : 1) mine.push([at, seat, what])
        return mine
      }))
      const [once, ...often] = [15_000, 1000 / 144, 1000 / 60, 140].map((every) => {
        const { encore, changes } = chord(seats, presses, every)
        return { changes, landed: encore.landed, apart: encore.apart, whole: encore.whole, people: encore.people }
      })
      for (const look of often) expect(look).toEqual(once)
    }
  })
})

describe('The same chord everywhere', () => {
  /** What somebody has heard of it. As soon as the ninth cloud is over, that must not be the channel any more. */
  const listen = (): { ears: Ears; heard: string[] } => {
    const heard: string[] = []
    let ended = false
    const hear = ({ kind }: Moment): void => {
      if (ended) heard.push(`${kind} on the channel`)
      ended ||= kind === 'end'
    }
    return { heard, ears: { ...DEAF, hear, sing: (seat, at) => void heard.push(`${seat} on ${Math.round(at)}`), rest: (seat, at) => void heard.push(`${seat} off ${Math.round(at)}`), cue: (cue, at) => void (cue === 'tada' && heard.push(`tada ${Math.round(at)}`)) } }
  }

  /** The last thing a stage has told them, up to now. */
  function reading(stage: Stage): () => string {
    const tell = stage.tell.bind(stage)
    let last = ''
    stage.tell = (text, ...rest) => {
      last = text
      tell(text, ...rest)
    }
    return () => last
  }

  /**
   * A whole session at a booth. As soon as they may all talk, everybody does whatever they like with their key.
   * @param wild one of them has done nothing else all the time, so their plug is out most of the time
   */
  async function booth(seed: string, people: number, wild = false): Promise<{ take: Take; from: number; heard: string[]; sign: string }> {
    const r = rng(`${seed}/taps`)
    const { ears, heard } = listen()
    const book = new Book(await Ledger.open('chord', isEntry, undefined))
    const place: Booth = { stage: new Stage(), ears, lengths: lengths(), book, seed: () => String(r.next()) }
    const read = reading(place.stage)
    const show = new Show(place, 0)
    const bots = KEYS.slice(0, people).map((key, i) => new Bot(key, { lag: 240 + 70 * i, rude: 0.2 }, seed))
    let [now, from] = [0, 0]
    bots[0]?.start(show, 0)
    const taps = KEYS.slice(0, people).map((key) => ({ key, down: false, at: Infinity }))
    while (show.scene.name !== 'result') {
      const before = now
      now += 1000 / 60 + r.between(-3, 3)
      if (show.scene.live && !show.scene.live.check) from = show.scene.live.from
      const free = place.stage.chorus ? people : wild && show.scene.name === 'play' ? 1 : 0
      for (const bot of bots.slice(0, people - free)) bot.act(show, place.stage, now)
      for (const tap of taps.slice(people - free)) {
        if (tap.at === Infinity) {
          tap.down = show.scene.channel.holding(place.stage.chairs.findIndex((chair) => chair?.key === tap.key.label)) > 0
          tap.at = before + r.between(0, 1500)
        }
        // Between two pictures, like real fingers.
        while (tap.at <= now) {
          if (tap.down) show.release(tap.key.id, tap.at)
          else show.press(tap.key, tap.at)
          tap.down = !tap.down
          tap.at += r.between(20, r.next() < 0.4 ? 1400 : 220)
        }
      }
      show.tick(now)
    }
    return { take: (book.today.at(-1) as Entry).take, from, heard, sign: read() }
  }

  it('at the booth, on the second screen, on the chart and in a pocket, even if everybody taps', async () => {
    let taps = 0
    for (let i = 0; i < 15; i++) {
      const { take, from, heard, sign } = await booth(`squad ${i}`, 1 + (i % 5), i % 3 === 0)
      const expected = heard.map((line) => line.replace(/\d+$/, (at) => String(Number(at) - from)))
      const { chord: spans, end, ms, clouds } = minute(take, lengths())
      expect(clouds).toHaveLength(9)
      expect(spans.map(({ seat, from: at }) => `${seat} on ${at}`)).toEqual(expected.filter((line) => line.includes(' on ')))
      if (spans.length > 0) expect(expected.at(-1)).toBe(`tada ${ms + 110}`)
      taps += Math.max(0, spans.length - 5)
      for (const every of [1000 / 15, 1000 / 30, 1000 / 144]) {
        const pocket = listen()
        const rerun = new Rerun(take, lengths(), pocket.ears)
        while (!rerun.over) rerun.tick(every)
        expect(pocket.heard).toEqual(expected)
        const wall = listen()
        const act = new LiveAct({ name: '', take: { ...take, presses: [] }, t: 0, check: false }, take.seats, { record: 0, last: 0 }, lengths())
        act.ears = wall.ears
        const read = reading(act.table.stage)
        let sent = 0
        for (let t = 0; t < ms + 700; t += every) {
          const upTo = take.presses.findIndex(([at]) => at > Math.floor(t))
          const next = upTo < 0 ? take.presses.length : upTo
          act.hear(Math.floor(t), take.presses.slice(sent, next))
          sent = next
          act.tick(every)
        }
        act.finish()
        for (let t = 0; t < 1000; t += every) act.tick(every)
        expect(wall.heard).toEqual(expected)
        expect(read()).toBe(sign)
        expect(act.over).toBe(true)
      }
      expect(ms).toBeGreaterThanOrEqual(end)
    }
    expect(taps).toBeGreaterThan(40)
  })

  it('from wherever somebody comes to it', async () => {
    for (let i = 0; i < 6; i++) {
      const { take } = await booth(`winder ${i}`, 1 + (i % 5))
      const { ears, heard } = listen()
      const straight = new Rerun(take, lengths(), ears)
      while (!straight.over) straight.tick(1000 / 60)
      const { end, ms } = straight.minute
      for (const t of [end - 100, end + 300, (end + ms) / 2, ms]) {
        const { ears: later, heard: rest } = listen()
        const wound = new Rerun(take, lengths(), later)
        wound.wind(t)
        while (!wound.over) wound.tick(1000 / 60)
        // Nobody hears what they have jumped over, and nothing of what comes after it is missing.
        expect(rest).toEqual(heard.filter((line) => Number(line.split(' ').at(-1)) - (line.startsWith('tada') ? 110 : 0) > t))
      }
    }
  })
})
