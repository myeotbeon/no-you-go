import { describe, expect, it, vi } from 'vitest'
import { Ledger } from '../src/kernel/ledger.ts'
import { numberOf } from '../src/home/number.ts'
import type { Channel as Wire } from '../src/kernel/link.ts'
import { rng } from '../src/kernel/rng.ts'
import { Scope } from '../src/kernel/scope.ts'
import { type Booth, type Button, DEAF } from '../src/show/booth.ts'
import { Book, type Entry, isEntry, printed } from '../src/show/book.ts'
import { csv, summary } from '../src/show/daybook.ts'
import { placeOf, Result } from '../src/show/scenes.ts'
import { Show } from '../src/show/show.ts'
import type { Moment, Seat } from '../src/sim/channel.ts'
import { newScript } from '../src/sim/script.ts'
import { Replay } from '../src/sim/take.ts'
import { NINE } from '../src/sim/waves.ts'
import { lengths } from '../src/sound/lines.ts'
import { type Chair, SEAT_X, Stage } from '../src/stage/stage.ts'
import { Bot, KEYS } from '../tools/bot.ts'

const VOICES = lengths()
const SPACE = KEYS[0] as Button
const P = KEYS[2] as Button
const Z: Button = { id: 'key:KeyZ', label: 'Z', x: 0.1 }
const finger = (seat: Seat): Button => ({ id: `touch:${seat}`, label: `P${seat + 1}`, x: seat / 4, seat })
const NOON = new Date(2026, 11, 25, 12).getTime()

async function table(seed = 'table', more: Partial<Booth> = {}) {
  let now = 0
  const seeds = rng(seed)
  const booth: Booth = { stage: new Stage(), ears: DEAF, lengths: VOICES, book: new Book(await Ledger.open('test', isEntry, undefined), () => NOON + now), seed: () => String(seeds.next()), ...more }
  const show = new Show(booth, now)
  const run = (ms: number, bots: Bot[] = []): void => {
    for (const end = now + ms; now < end;) {
      now += 1000 / 60
      for (const bot of bots) bot.act(show, booth.stage, now)
      show.tick(now)
    }
  }
  const until = (name: string, bots: Bot[] = [], most = 120_000): void => {
    for (const end = now + most; show.scene.name !== name && now < end;) run(1000 / 60, bots)
    expect(show.scene.name).toBe(name)
  }
  return { booth, show, run, until, now: () => now }
}

/** One whole session with a visitor on every key. */
async function session(people: number, seed = 'table', more: Partial<Booth> = {}) {
  const t = await table(seed, more)
  const bots = KEYS.slice(0, people).map((key, i) => new Bot(key, { lag: 250 + 70 * i, rude: 0.3 }, seed))
  t.run(500)
  bots[0]?.start(t.show, t.now())
  t.until('result', bots)
  return { ...t, bots, entry: t.booth.book.today.at(-1) as Entry }
}

/** Which cloud they are at, from 0. */
const clouds = (stage: Stage): (() => number) => {
  let wave = 0
  const handle = stage.handle.bind(stage)
  stage.handle = (m, channel) => {
    if (m.kind === 'wave') ({ wave } = m)
    handle(m, channel)
  }
  return () => wave
}

/** Everything the strip under the table says from now on. */
const listening = (stage: Stage): string[] => {
  const told: string[] = []
  const tell = stage.tell.bind(stage)
  stage.tell = (text, ...rest) => {
    told.push(text)
    tell(text, ...rest)
  }
  return told
}

describe('A visit', () => {
  it('goes round and round while nobody is there', async () => {
    const { show, run } = await table()
    const seen = new Set<string>()
    for (let i = 0; i < 40; i++) {
      run(1000)
      seen.add(show.scene.name)
    }
    expect([...seen].sort()).toEqual(['demo', 'title'])
  })

  it.each([1, 3, 5])('takes %i people from the first key to the result, and back to an empty chair', async (people) => {
    const { booth, entry, until, now } = await session(people, `visit ${people}`)
    expect(entry.people).toBe(people)
    expect(entry.height).toBeGreaterThan(entry.box)
    expect(now()).toBeLessThan(125_000)
    until('title')
    expect(booth.stage.chairs[2]).toBeNull()
    expect(booth.stage.chairs.filter((chair) => chair?.person)).toEqual([])
    expect(booth.stage.heard).toBe(0)
  })

  it('seats people the way their hands lie on the keyboard', async () => {
    const { booth, show, run, now } = await table()
    run(500)
    show.press(SPACE, now())
    run(700)
    for (const key of [P, KEYS[1] as Button]) show.press(key, now())
    expect(booth.stage.chairs.map((chair) => (chair?.person ? chair.key : '-')).join(' ').replaceAll('- ', '')).toMatch(/^Q SPACE P/)
  })

  it('gives a finger the chair that it is on, and does not count it twice', async () => {
    const { booth, show, run, now } = await table('fingers')
    const taken = (): number[] => booth.stage.chairs.flatMap((chair, seat) => (chair?.person ? [seat] : []))
    run(500)
    show.press(finger(1), now())
    run(300)
    show.release('touch:1', now())
    run(300)
    // Everybody does this: they let go, and then they put their finger on themselves.
    show.press(finger(1), now())
    run(200)
    expect(taken()).toEqual([1])
    show.press(finger(3), now())
    run(200)
    expect(taken()).toEqual([1, 3])
  })

  it('lets a finger on any chair have another go, and is right about who has stayed', async () => {
    for (let i = 0; i < 24; i++) {
      const seat = [0, 1, 3, 4][i % 4] as Seat
      const t = await table(`finger ${i}`)
      const bot = new Bot(finger(seat), { lag: 300, rude: 0.5 }, `${i}`)
      t.run(500)
      bot.start(t.show, t.now())
      t.until('result', [bot])
      t.run(4500)
      const told = listening(t.booth.stage)
      // One finger is as good as another: this is still the same person.
      t.show.press(finger(seat), t.now())
      t.run(600)
      expect(t.show.scene.name).toBe('join')
      expect(told).not.toContain('Keep holding until the last word.')
      const { chairs } = t.booth.stage
      expect(chairs.map((chair) => chair?.person)).toEqual([0, 1, 2, 3, 4].map((other) => other === seat))
      expect(new Set(chairs.map((chair) => chair?.who)).size).toBe(5)
      const stayed = /^(\w+) stayed/.exec(told[0] ?? '')?.[1]
      if (stayed) expect(chairs.some((chair) => chair?.who.toUpperCase() === stayed && !chair.person)).toBe(true)
    }
  })

  it('does not put a finger that is on a teammate into the chair of somebody else', async () => {
    const t = await table('next in line')
    const bots = [finger(1), finger(3)].map((button) => new Bot(button, { lag: 260 }))
    t.run(500)
    bots[0]?.start(t.show, t.now())
    t.until('play', bots)
    t.show.release('touch:3', t.now())
    while (!t.booth.stage.chairs[3]?.away) t.run(100, bots.slice(0, 1))
    const told = listening(t.booth.stage)
    t.show.press(finger(4), t.now())
    t.run(300, bots.slice(0, 1))
    expect(told).toContain('Somebody new? You are next!')
    expect(t.booth.stage.chairs[3]).toMatchObject({ key: 'P4', away: true })
  })

  it.each([1, 3])('does not write down a round that was only played by %i bags on the keyboard', async (bags) => {
    const { booth, show, run, until, now } = await table('bags')
    run(500)
    for (const key of KEYS.slice(0, bags)) show.press(key, now())
    until('play')
    until('title', [], 60_000)
    expect(booth.book.today).toHaveLength(0)
  })

  it('gives the chair away when somebody has gone, and ends early when everybody has', async () => {
    const { booth, show, run, until, now } = await table('left')
    run(500)
    show.press(SPACE, now())
    run(900)
    show.release(SPACE.id, now())
    until('play')
    until('title', [], 30_000)
    expect(booth.book.today).toHaveLength(0)
  })

  it('does not call somebody gone who only waits for their turn', async () => {
    const { booth } = await session(4, 'patient')
    expect(booth.stage.chairs.some((chair) => chair?.away)).toBe(false)
  })

  it('does not call somebody gone who would talk if anybody could hear them', async () => {
    const { booth, show, run, until, now } = await table('unplugged')
    run(500)
    show.press(SPACE, now())
    run(900)
    show.release(SPACE.id, now())
    until('play')
    const { channel } = show.scene
    channel.muted = () => true
    run(20_000)
    expect(booth.stage.chairs[2]?.away).toBeFalsy()
    channel.muted = () => false
    run(15_000)
    expect(booth.stage.chairs[2]?.away).toBe(true)
  })

  it('gives a beginner the time to find out that they have to let go', async () => {
    for (let i = 0; i < 10; i++) {
      const { booth, show, run, until, now } = await table(`beginner ${i}`)
      run(500)
      show.press(SPACE, now())
      until('play')
      const { scene } = show
      const told = listening(booth.stage)
      // They read it four times before it sinks in.
      while (told.filter((text) => text === 'Let go, then hold again.').length < 4) run(100)
      run(700)
      show.release(SPACE.id, now())
      run(350)
      show.press(SPACE, now())
      run(100)
      expect(show.scene).toBe(scene)
      expect(booth.stage.chairs[2]?.away).toBeFalsy()
    }
  })

  it('has a code and a free chair for the others when something has been left lying on a key', async () => {
    let left = 0
    for (let i = 0; i < 8; i++) {
      const t = await table(`a bag on P ${i}`)
      const bots = [SPACE, P].map((key) => new Bot(key, { lag: 260 }, `${i}`))
      t.run(500)
      bots[0]?.start(t.show, t.now())
      t.until('play', bots)
      t.run(4000, bots)
      t.show.release(P.id, t.now())
      t.show.press(P, t.now())
      const seat = t.booth.stage.chairs.findIndex((chair) => chair?.key === 'P')
      const chair = (): Chair | null | undefined => t.booth.stage.chairs[seat]
      while (t.show.scene.name === 'play' && !t.booth.stage.chorus && !chair()?.away) t.run(100, bots.slice(0, 1))
      if (!chair()?.away || t.booth.stage.chorus) continue
      left++
      expect(chair()?.leans).toBe(true)
      if (i % 2 === 0) {
        // Somebody takes the bag away. That is not a word of anybody's.
        t.show.release(P.id, t.now())
        expect(chair()).toMatchObject({ away: true, leans: false })
      } else {
        // Somebody else sits down, and the bag stays where it is.
        t.show.press(Z, t.now())
        expect(chair()).toMatchObject({ key: 'Z', away: false })
        expect(t.show.scene.channel.holding(seat)).toBeGreaterThan(0)
      }
      t.until('result', bots.slice(0, 1))
      const { take } = t.booth.book.today.at(-1) as Entry
      expect(take.presses.some(([, , what]) => what === -1)).toBe(true)
      expect(numberOf(take, 'abcd1234')).not.toBeNull()
    }
    expect(left).toBeGreaterThan(2)
  })

  it('knows a bag that a squad has left behind from people who all hold on to the end', async () => {
    for (let i = 0; i < 8; i++) {
      const t = await table(`one bag ${i}`)
      const bots = [SPACE, P].map((key) => new Bot(key, { lag: 260 }, `${i}`))
      t.run(500)
      bots[0]?.start(t.show, t.now())
      t.until('play', bots)
      t.run(28_000, bots)
      for (const { button } of bots) t.show.release(button.id, t.now())
      t.show.press(SPACE, t.now())
      t.until('title')
      expect(t.booth.book.today).toHaveLength(0)
    }
    // All five of them, or the four who are left.
    for (let i = 0; i < 4; i++) {
      const t = await table(`five who hold ${i}`)
      const bots = KEYS.map((key, k) => new Bot(key, { lag: 260 + 40 * k }, `${i}`))
      const stay = i % 2 === 0 ? KEYS : KEYS.slice(0, 4)
      const cloud = clouds(t.booth.stage)
      t.run(500)
      bots[0]?.start(t.show, t.now())
      t.until('play', bots)
      t.run(15_000, bots)
      for (const { id } of KEYS) if (!stay.some((key) => key.id === id)) t.show.release(id, t.now())
      while (cloud() < 6) t.run(1000 / 60, bots.slice(0, stay.length))
      for (const { id } of stay) t.show.release(id, t.now())
      for (const key of stay) t.show.press(key, t.now())
      while (t.show.scene.name === 'play') t.run(1000 / 60)
      expect(t.show.scene.name).toBe('result')
      expect(t.booth.book.today.map(({ people }) => people)).toEqual([5])
    }
  })

  it('writes down what somebody has done who only lets go when it is over', async () => {
    for (let i = 0; i < 10; i++) {
      const t = await table(`until the end ${i}`)
      const bot = new Bot(SPACE, { lag: 300 }, `${i}`)
      const cloud = clouds(t.booth.stage)
      t.run(500)
      bot.start(t.show, t.now())
      t.until('play', [bot])
      // From the eighth cloud on, the next time they press is the last one.
      while (cloud() < 7 || t.show.scene.channel.holding(2) > 0) t.run(1000 / 60, [bot])
      while (t.show.scene.channel.holding(2) === 0) t.run(1000 / 60, [bot])
      while (t.show.scene.name === 'play') t.run(1000 / 60)
      expect(t.show.scene.name).toBe('result')
      expect(t.booth.book.today).toHaveLength(1)
    }
  })

  it('starts again from the title when the laptop has been asleep', async () => {
    const { show, run, until, now } = await table('nap')
    run(500)
    show.press(SPACE, now())
    until('play', [])
    show.tick(now() + 3_600_000)
    expect(show.scene.name).toBe('title')
  })

  it.each(['title', 'play'])('hears the key that wakes the laptop, if it fell asleep during the %s', async (scene) => {
    const { show, run, until, now } = await table('good morning')
    run(500)
    if (scene === 'play') {
      show.press(SPACE, now())
      until('play')
      show.release(SPACE.id, now())
    }
    const morning = now() + 3_600_000
    show.press(SPACE, morning)
    show.tick(morning + 16)
    expect(show.scene.name).toBe('join')
  })

  it('can be followed in words by somebody who does not see the picture', async () => {
    const { show, run, until, now } = await table('words')
    const bots = [new Bot(SPACE, { lag: 250 }, 'words'), new Bot(P, { lag: 320 }, 'words')]
    // The title never stops explaining itself, and the page has said all of that already.
    run(3000)
    expect(show.words).toBe('')
    bots[0]?.start(show, now())
    until('check', bots)
    expect(show.words).toBe('Mic check! Everybody hold!')
    // From here on there is always something. A strip that is empty for a moment does not send anybody back to the title.
    while (show.scene.name !== 'result') {
      run(1000 / 60, bots)
      expect(show.words).not.toBe('')
    }
    const { results, words } = show.scene as Result
    expect(words).toContain(`${results.name}: ${printed(results.height)} of nine clouds. ${results.place}. ${results.advice}`)
  })

  it('does not take the code away from somebody who has a finger on it', async () => {
    const t = await session(1, 'pointing')
    t.booth.stage.touch = true
    t.run(5000)
    const { scene } = t.show
    t.show.press({ ...finger(4), y: 308 }, t.now())
    t.run(1500)
    expect(t.show.scene).toBe(scene)
    t.show.release('touch:4', t.now())
    t.show.press({ ...finger(4), y: 1040 }, t.now())
    t.run(600)
    expect(t.show.scene.name).toBe('join')
  })

  it('asks for a deliberate key before it plays again', async () => {
    const { show, run, now } = await session(1, 'again')
    show.press(SPACE, now())
    run(200)
    show.release(SPACE.id, now())
    run(4500)
    expect(show.scene.name).toBe('result')
    show.press(SPACE, now())
    run(600)
    expect(show.scene.name).toBe('join')
    // They have just done all this. Nobody has to explain it to them again.
    while (show.scene.name === 'join') run(100)
    expect(show.scene.name).toBe('play')
  })

  it('starts from the beginning for whoever comes next, even if they press the same key', async () => {
    const { booth, show, run, now } = await session(1, 'next please')
    const told = listening(booth.stage)
    run(9500)
    show.press(SPACE, now())
    run(600)
    expect(told).toEqual(['Keep holding until the last word.'])
    while (show.scene.name === 'join') run(100)
    expect(show.scene.name).toBe('check')
  })

  it('gives everybody who holds a key at the end their chair back', async () => {
    const { booth, show, run, now } = await session(3, 'friends')
    run(4500)
    for (const key of KEYS.slice(0, 3)) {
      show.press(key, now())
      run(40)
    }
    run(600)
    expect(show.scene.name).toBe('join')
    expect(booth.stage.chairs.filter((chair) => chair?.person).map((chair) => chair?.key).sort()).toEqual(['P', 'Q', 'SPACE'])
  })

  it('does not lose a finger that has been on the key the whole time', async () => {
    const { show, run, until, now } = await table('held')
    run(500)
    show.press(SPACE, now())
    until('play')
    run(3000)
    expect(show.scene.live?.take.presses[0]?.slice(1)).toEqual([2, 1])
    expect(show.scene.channel.holding(2)).toBeGreaterThan(2500)
  })

  it('hears somebody who is only quick enough after the mic check', async () => {
    const { booth, show, run, until, now } = await table('late for the check')
    run(500)
    show.press(SPACE, now())
    run(700)
    show.press(P, now())
    run(90)
    show.release(P.id, now())
    until('check')
    // Both keys are down when everybody shouts, and then P comes back in the second before the first cloud.
    run(6200)
    if (show.scene.name === 'check') show.press(P, now())
    until('play')
    run(300)
    expect(booth.stage.chairs.filter((chair) => chair?.person && !chair.away)).toHaveLength(2)
    expect(show.scene.live?.people).toBe(2)
  })

  it('starts from nothing for whoever comes after a squad that has walked off, even with the same key', async () => {
    const t = await table('same key')
    const bots = KEYS.slice(0, 3).map((key) => new Bot(key, { lag: 260 }))
    t.run(500)
    bots[0]?.start(t.show, t.now())
    t.until('play', bots)
    t.run(8000, bots)
    for (const bot of bots) t.show.release(bot.button.id, t.now())
    const { channel } = t.show.scene
    const left = t.now()
    while (![0, 1, 2, 3, 4].every((seat) => !t.booth.stage.chairs[seat]?.person || channel.standingIn(seat))) t.run(100)
    expect(t.show.scene.name).toBe('play')
    expect(t.now() - left).toBeLessThan(25_000)
    t.show.press(SPACE, t.now())
    t.run(100)
    expect(t.show.scene.name).toBe('join')
    expect(t.booth.stage.chairs.filter((chair) => chair?.person)).toHaveLength(1)
  })

  it('does not take a brushed key for a friend', async () => {
    const { booth, show, run, until, now } = await table('brushed')
    run(500)
    show.press(SPACE, now())
    run(700)
    show.press(P, now())
    run(90)
    show.release(P.id, now())
    until('play')
    expect(show.scene.live?.people).toBe(1)
    expect(booth.stage.chairs.filter((chair) => chair?.person && !chair.away)).toHaveLength(1)
    // ...but if it was one after all, one press is enough.
    show.press(P, now())
    expect(show.scene.live?.people).toBe(2)
    expect(booth.stage.chairs.filter((chair) => chair?.person && !chair.away)).toHaveLength(2)
  })

  it('does not let the next visitor press in vain because the last ones have walked off', async () => {
    const t = await table('walked off')
    const bots = KEYS.slice(0, 4).map((key) => new Bot(key, { lag: 260 }))
    t.run(500)
    bots[0]?.start(t.show, t.now())
    t.until('play', bots)
    t.run(10_000, bots)
    for (const bot of bots) t.show.release(bot.button.id, t.now())
    const from = t.now()
    const seated = (): boolean => t.booth.stage.chairs.some((chair) => chair?.key === 'Z')
    while (!seated() && t.now() < from + 60_000) {
      t.show.press(Z, t.now())
      t.run(200)
      t.show.release(Z.id, t.now())
      t.run(1300)
    }
    expect(t.now() - from).toBeLessThan(20_000)
    // The chart, the advice and the telephone have to call them by the key that they are holding.
    expect(t.show.scene.live?.take.seats.some((seat) => seat.key === 'Z')).toBe(true)
  })

  it('counts nine clouds even if the computer goes to sleep during the last chord', async () => {
    const t = await table('asleep')
    const bots = KEYS.slice(0, 2).map((key) => new Bot(key, { lag: 260 }))
    t.run(500)
    bots[0]?.start(t.show, t.now())
    while (!t.booth.stage.chorus) t.run(1000 / 60, bots)
    expect(t.booth.book.today).toHaveLength(0)
    t.show.tick(t.now() + 60_000)
    expect(t.show.scene.name).toBe('title')
    expect(t.booth.book.today.map((e) => e.people)).toEqual([2])
  })

  it('lets a shy visitor join in on the last chord, although a teammate has their chair by now, and writes nothing down if they have gone', async () => {
    let answered = 0
    // They play along at first, and then they only watch. When exactly they stop decides whether the ninth cloud still finds them in their chair.
    for (let quits = 34_000; quits < 66_000; quits += 1000) {
      const t = await table('shy')
      const bot = new Bot(SPACE, { lag: 260 })
      t.run(500)
      bot.start(t.show, t.now())
      t.until('play', [bot])
      while (!t.booth.stage.chorus && t.show.scene.name === 'play') {
        if (t.now() > quits) t.show.release(SPACE.id, t.now())
        t.run(1000 / 60, t.now() > quits ? [] : [bot])
      }
      const { channel } = t.show.scene
      if (t.show.scene.name !== 'play' || !channel.standingIn(2)) continue
      const { height } = channel
      const key = [SPACE, P, null][answered++ % 3]
      t.run(900)
      if (key) t.show.press(key, t.now())
      t.run(6000)
      expect(t.show.scene.name).toBe(key ? 'result' : 'title')
      expect(t.booth.book.today.map((entry) => entry.height)).toEqual(key ? [height] : [])
    }
    expect(answered).toBeGreaterThan(2)
  })

  it('sings the last chord to its end when somebody alone holds one more key', async () => {
    const chord = async (more: boolean): Promise<number> => {
      const t = await table('with both hands')
      const bot = new Bot(SPACE, { lag: 280 })
      const cloud = clouds(t.booth.stage)
      t.run(500)
      bot.start(t.show, t.now())
      t.until('play', [bot])
      // The key that has said the last thing stays down.
      while (cloud() < 8 || t.show.scene.channel.holding(2) > 0) t.run(1000 / 60, [bot])
      while (t.show.scene.channel.holding(2) === 0) t.run(1000 / 60, [bot])
      while (!t.booth.stage.chorus) t.run(1000 / 60)
      const from = t.now()
      t.run(2200)
      if (more) t.show.press(P, t.now())
      t.until('result')
      return t.now() - from
    }
    expect(await chord(true)).toBeCloseTo(await chord(false), 0)
  })

  it('asks for the next key when they have had time to find a telephone, or at once if the code hangs somewhere else as well', async () => {
    const asked = async (more: Partial<Booth>): Promise<number> => {
      const pops: number[] = []
      const { run, now } = await session(1, 'invited', { ...more, ears: { ...DEAF, cue: (cue, at) => void (cue === 'pop' && pops.push(at)) } })
      const from = now()
      run(12_000)
      return (pops.at(-1) as number) - from
    }
    const home = 'https://somewhere.example/'
    const [alone, wall, nothing] = await Promise.all([asked({ home }), asked({ home, wall: true }), asked({})]) as [number, number, number]
    expect(wall).toBeLessThan(4500)
    expect(nothing).toBeLessThan(4500)
    expect(alone).toBeGreaterThan(10_000)
  })

  it('has no lesson about a chair on which there is nobody', async () => {
    for (let i = 0; i < 16; i++) {
      const t = await table(`curious ${i}`)
      const alone = i % 2 === 0
      const bots = [SPACE, P].slice(0, alone ? 1 : 2).map((key) => new Bot(key, { lag: 320, rude: 0.6 }, `${i}`))
      t.run(500)
      bots[0]?.start(t.show, t.now())
      t.run(1500, bots)
      // Somebody alone tries another key while they sit down, or one of two walks away in the middle.
      if (alone) t.show.press(Z, t.now())
      t.run(120, bots)
      t.show.release(Z.id, t.now())
      t.until('play', bots)
      t.run(22_000, bots)
      if (!alone) t.show.release(P.id, t.now())
      t.until('result', bots.slice(0, 1))
      const { chairs } = t.booth.stage
      expect(chairs.filter((chair) => chair?.away).map((chair) => chair?.key)).toEqual([alone ? 'Z' : 'P'])
      const { people, advice, papers } = (t.show.scene as Result).results
      expect(people).toBe(alone ? 1 : 2)
      expect(advice).not.toMatch(/\b[PZ]\b/)
      const { lost } = t.booth.book.today.at(-1) as Entry
      const mine = chairs.find((chair) => chair?.key === 'SPACE')?.who
      expect(papers.map(({ sign }) => sign)).toEqual(lost.slice(0, 3).map(({ who }) => (who !== mine ? who.toUpperCase() : alone ? 'you' : 'SPACE')))
    }
  })

  it('does not tell anybody that a teammate never got a word in who was heard five times', async () => {
    let said = 0
    for (let i = 0; i < 24; i++) {
      const { booth, show, run, until, now } = await table(`one more thing ${i}`)
      const bot = new Bot(SPACE, { lag: 420 })
      run(500)
      bot.start(show, now())
      until('result', [bot])
      const { advice, verdicts } = (show.scene as Result).results
      const [, who, what] = /^(\w+) (never got a word in|had one more thing to say)/.exec(advice) ?? []
      if (!what) continue
      const heard = Number(verdicts[booth.stage.chairs.findIndex((chair) => chair?.who.toUpperCase() === who)]?.text.split(' ')[0])
      expect(what).toBe(heard > 0 ? 'had one more thing to say' : 'never got a word in')
      if (heard > 0) said++
    }
    expect(said).toBeGreaterThan(0)
  })

  it('keeps the teammate that the advice was about', async () => {
    for (let i = 0; i < 12; i++) {
      const { booth, show, run, now } = await session(1, `stays ${i}`)
      if (!(show.scene instanceof Result)) throw new Error('no result')
      const about = /\b(DASH|ALSO|UM|SORRY|LAG|TANK|HUSH|ESSAY)\b/.exec(show.scene.results.advice)?.[1]
      const at = booth.stage.chairs.findIndex((chair) => chair !== null && chair.who.toUpperCase() === about && !chair.person)
      run(4500)
      show.press(SPACE, now())
      run(600)
      const chairs = booth.stage.chairs.map((chair) => chair?.who)
      expect(new Set(chairs).size).toBe(5)
      if (at >= 0) expect(chairs[at]?.toUpperCase()).toBe(about)
    }
  })
})

describe('The strip under the table', () => {
  /** A coach, and a channel on which nothing happens unless the test says so. */
  async function lesson(people: number) {
    const { Coach } = await import('../src/show/coach.ts')
    const { Channel } = await import('../src/sim/channel.ts')
    const stage = new Stage()
    const seats = (['dash', 'um', 'tank', 'lag', 'hush'] as const).map((who, seat) => ({ who, person: seat < people }))
    seats.forEach((chair, seat) => stage.sit(seat, { ...chair, key: 'K' }))
    const channel = new Channel(seats, [], newScript(VOICES), 'coach')
    const told = listening(stage)
    const coach = new Coach(stage, { last: 0 })
    const call = { id: 1, seat: 0, line: 'x', ms: 900, urgent: false, wave: 0, dealtAt: 0, dueAt: 9000 }
    return { stage, channel, told, see: (m: Partial<Moment> & Pick<Moment, 'kind'>) => coach.see({ call, seat: 0, ...m } as Moment, channel) }
  }

  it('does not change faster than somebody can look, whatever the table does', async () => {
    const { stage, channel } = await lesson(5)
    stage.tell('One', 0)
    stage.tell('Two', 100)
    stage.step(0.016, 400, channel)
    expect(stage.told).toBe('One')
    stage.step(0.016, 510, channel)
    expect(stage.told).toBe('Two')
    // They run into each other and make room for each other, ten times a second.
    const seen: string[] = []
    for (let t = 5000; t < 8000; t += 20) {
      if (t % 100 === 0) stage.tell(t % 200 ? '“Sorry.” “No, you go.”' : 'Two at once!', t, 1200)
      stage.step(0.02, t, channel)
      if (stage.told !== seen.at(-1)) seen.push(stage.told)
    }
    expect(seen.length).toBeGreaterThan(1)
    expect(seen.length).toBeLessThanOrEqual(7)
  })

  it('says a thing again if it was gone before anybody could have read it, and otherwise only once', async () => {
    const red = { id: 2, seat: 3, line: 'y', ms: 900, urgent: true, wave: 0, dealtAt: 0, dueAt: 9000 }
    const { told, see } = await lesson(2)
    see({ kind: 'deal', at: 3000, call: red })
    see({ kind: 'afterYou', at: 3400 } as Partial<Moment> & Pick<Moment, 'kind'>)
    see({ kind: 'deal', at: 9000, call: red })
    see({ kind: 'afterYou', at: 12_000 } as Partial<Moment> & Pick<Moment, 'kind'>)
    see({ kind: 'deal', at: 15_000, call: red })
    expect(told.filter((text) => text.startsWith('Red cards'))).toHaveLength(2)
  })

  it('has nothing to say against somebody who has just made room', async () => {
    const { told, see } = await lesson(2)
    // Both let go. The second one was alone on the channel by then, and it looks as if they had stopped in the middle.
    see({ kind: 'stop', at: 5000, seat: 1, over: true } as Partial<Moment> & Pick<Moment, 'kind'>)
    see({ kind: 'stop', at: 5060, seat: 0, over: false } as Partial<Moment> & Pick<Moment, 'kind'>)
    expect(told).toEqual([])
    see({ kind: 'stop', at: 8000, seat: 0, over: false } as Partial<Moment> & Pick<Moment, 'kind'>)
    expect(told).toEqual(['Hold it until the last word.'])
  })

  it('has seen the friend for whom there is no chair, and the fifth of five', async () => {
    const t = await table('sixth')
    const told = listening(t.booth.stage)
    const bots = KEYS.slice(0, 5).map((key, i) => new Bot(key, { lag: 200 + 40 * i }))
    t.run(500)
    bots[0]?.start(t.show, t.now())
    t.until('play', bots)
    expect(told).toContain('All five of you!')
    expect(told.some((text) => text.startsWith('5 of you'))).toBe(false)
    for (let i = 0; i < 30 && !told.includes('Somebody new? You are next!'); i++) {
      t.show.press({ id: 'key:KeyZ', label: 'Z', x: 0.1 }, t.now())
      t.run(120, bots)
      t.show.release('key:KeyZ', t.now())
      t.run(400, bots)
    }
    expect(told).toContain('Somebody new? You are next!')
  })

  it('does not talk about keys to people with a finger on the glass', async () => {
    const { booth, run } = await table('glass')
    const { stage } = booth
    stage.touch = true
    const told = listening(stage)
    let shown = ''
    for (let i = 0; i < 220; i++) {
      run(100)
      shown ||= stage.chairs.find((chair) => chair?.person)?.key ?? ''
    }
    expect(told).toContain('Hold your finger down to talk.')
    expect(told.filter((text) => /key/i.test(text))).toEqual([])
    expect(shown).toBe('TOUCH')
    const lessons = await lesson(2)
    lessons.stage.touch = true
    lessons.see({ kind: 'wave', wave: 0, at: 0 })
    lessons.see({ kind: 'wave', wave: 1, at: 9000 })
    expect(lessons.told).toContain('Shout all you like. Only the fingers are on air.')
  })

  it('does not tell somebody to let go who has just been told to hold', async () => {
    const { booth, show, run, until, now } = await table('mashing')
    run(500)
    show.press(SPACE, now())
    until('play')
    show.release(SPACE.id, now())
    const told = listening(booth.stage)
    const { channel } = show.scene
    for (let i = 0; i < 40 && !told.includes("Hold it, don't mash it."); i++) {
      show.press(SPACE, now())
      run(100)
      show.release(SPACE.id, now())
      run(200)
    }
    expect(told).toContain("Hold it, don't mash it.")
    // So they do. The plug goes back in after a second and a half, and then they are on the air without another press.
    show.press(SPACE, now())
    run(1600)
    expect(channel.talking(2)).toBe(true)
    expect(told).not.toContain('Let go, then hold again.')
  })

  it('does not go on about a teammate with somebody who has only just sat down', async () => {
    for (let i = 0; i < 12; i++) {
      const { booth, show, run, now } = await session(1, `stays ${i}`)
      const told = listening(booth.stage)
      run(4500)
      // The one before them had the space bar.
      show.press(P, now())
      run(600)
      expect(show.scene.name).toBe('join')
      expect(told).toEqual(['Keep holding until the last word.'])
    }
  })
})

describe('The memory of a session', () => {
  it('plays again to the same height from the seed and the keys alone', async () => {
    const { entry } = await session(3, 'replay')
    const again = new Replay(JSON.parse(JSON.stringify(entry.take)) as Entry['take'], NINE, newScript(VOICES))
    again.advance(200_000)
    expect(again.channel.height).toBe(entry.height)
    expect(JSON.stringify(entry.take).length).toBeLessThan(6000)
  })

  it('plays again to the same height when somebody has walked off in the middle and come back', async () => {
    let left = 0
    for (let i = 0; i < 8; i++) {
      const t = await table(`phone call ${i}`)
      const bots = KEYS.slice(0, 3).map((key, k) => new Bot(key, { lag: 250 + 70 * k, rude: 0.4 }, `${i}`))
      const call = bots[i % 3] as Bot
      t.run(500)
      bots[0]?.start(t.show, t.now())
      t.until('play', bots)
      t.run(2000 + 900 * i, bots)
      // Half of them leave with a finger still on the key.
      if (i % 2 === 0) t.show.release(call.button.id, t.now())
      t.run(26_000, bots.filter((bot) => bot !== call))
      t.until('result', bots)
      const { take, height } = t.booth.book.today.at(-1) as Entry
      if (take.presses.some(([, , what]) => what === -1)) left++
      const again = new Replay(JSON.parse(JSON.stringify(take)) as Entry['take'], NINE, newScript(VOICES))
      again.advance(200_000)
      expect(again.channel.height).toBe(height)
    }
    expect(left).toBe(8)
  })

  it('knows its place among its own kind', async () => {
    const { booth } = await table()
    const { entry } = await session(1)
    for (const height of [5, 8, 6.5]) booth.book.add({ ...entry, height })
    for (const [people, height] of [[2, 6], [3, 7], [5, 4]] as const) booth.book.add({ ...entry, people, height })
    expect(booth.book.rank(7, 0)).toBe(2)
    expect(booth.book.rank(8, 0)).toBe(1)
    expect(booth.book.board(0).map((e) => e.height)).toEqual([8, 6.5, 5])
    // Two or three play against each other, and five strangers do not have to beat somebody who plays alone.
    expect(booth.book.board(1).map((e) => e.people)).toEqual([3, 2])
    expect(booth.book.rank(4, 2)).toBe(1)
  })

  it('gives two squads with the same number on the board the same place', async () => {
    const { booth } = await table()
    const { entry } = await session(1)
    for (const height of [8.27, 8.31, 8.1]) booth.book.add({ ...entry, height })
    expect([8.27, 8.31, 8.34, 8.1].map((height) => booth.book.rank(height, 0))).toEqual([1, 1, 1, 3])
    expect(booth.book.board(0).map((e) => e.height)).toEqual([8.27, 8.31, 8.1])
  })

  it('starts a new board without forgetting anybody, even after a power cut', async () => {
    let clock = NOON
    let slip = 0
    const ledger = await Ledger.open('test', isEntry, undefined)
    const open = () => new Book(ledger, () => clock, { read: () => slip, write: (at) => void (slip = at) })
    const { entry } = await session(1)
    const morning = open()
    morning.add({ ...entry, height: 8.7 })
    clock += 1000
    morning.wipe()
    clock += 1000
    morning.add({ ...entry, height: 6.1 })
    for (const book of [morning, open()]) {
      expect(book.board(0).map((e) => e.height)).toEqual([6.1])
      expect(book.rank(6.1, 0)).toBe(1)
      expect(book.today).toHaveLength(2)
    }
  })

  it('says so in words', () => {
    expect([placeOf(1, 1, 0), placeOf(1, 9, 1), placeOf(2, 9, 2), placeOf(11, 30, 0), placeOf(23, 30, 0)]).toEqual([
      'First solo today', 'Best of 9 small squads today', '2nd of 9 full tables today', '11th of 30 solos today', '23rd of 30 solos today',
    ])
  })

  it('goes home when nobody has played for five hours, not when some clock says midnight', async () => {
    const hour = 3_600_000
    // A laptop from Los Angeles in Berlin: its midnight is at nine in the morning.
    let clock = new Date(2026, 11, 25, 22).getTime()
    const ledger = await Ledger.open('test', isEntry, undefined)
    const book = new Book(ledger, () => clock)
    const { entry } = await session(1)
    for (const height of [6, 7, 5]) {
      book.add({ ...entry, height })
      clock += 1.5 * hour
    }
    expect(book.today).toHaveLength(3)
    expect(summary(book.today).hours.map((h) => [h.hour, h.squads])).toEqual([[22, 1], [23, 1], [0, 0], [1, 1]])
    clock += 14 * hour
    expect(book.today).toHaveLength(0)
    expect(book.lastDay).toHaveLength(3)
    book.add({ ...entry, height: 4 })
    expect(book.today).toHaveLength(1)
    expect(book.rank(4, 0)).toBe(1)
    expect(ledger.since(0)).toHaveLength(4)
  })

  it('adds up in the evening', async () => {
    const { entry } = await session(2)
    const day = [0, 0, 1, 3].map((hours, i) => ({ ...entry, at: NOON + hours * 3_600_000, people: i + 1, height: 4 + i, box: 5, unheard: 2 }))
    expect(summary(day)).toMatchObject({ squads: 4, people: 10, hours: [{ squads: 2 }, { squads: 1 }, { squads: 0 }, { squads: 1 }], sizes: [1, 1, 1, 1, 0], best: 7, beatTheBox: 0.5, unheard: 8 })
    const lines = csv([{ ...entry, name: 'The "Loud" Ones' }]).trim().split('\r\n')
    expect(lines).toHaveLength(2)
    expect(lines[1]).toContain('"The ""Loud"" Ones"')
  })
})

describe('The second screen', () => {
  /** Two windows on one computer. */
  function wires() {
    const ends: Wire[] = []
    return (): Wire => {
      const end: Wire = {
        onmessage: null,
        close: () => void ends.splice(ends.indexOf(end), 1),
        postMessage: (data) => ends.filter((other) => other !== end).forEach((other) => other.onmessage?.({ data: structuredClone(data) } as MessageEvent)),
      }
      ends.push(end)
      return end
    }
  }

  it('sees the same session from the keys alone, even when it is plugged in half way', async () => {
    const { Lookout, LINK } = await import('../src/wall/sight.ts')
    const { WallLink } = await import('../src/kernel/link.ts')
    const { LiveAct } = await import('../src/wall/acts.ts')
    const { Wall } = await import('../src/wall/wall.ts')
    const open = wires()
    const t = await table('wall')
    const scope = new Scope('stage')
    const lookout = new Lookout(scope, t.booth.book, t.show.scene, t.booth.stage.chairs, t.now, undefined, open)
    const bots = KEYS.slice(0, 2).map((key, i) => new Bot(key, { lag: 280 + 90 * i, rude: 0.4 }))
    const nobody = new Book(await Ledger.open('nobody', isEntry, undefined))
    const walls = [new Wall(VOICES, nobody, rng('a')), new Wall(VOICES, nobody, rng('b'))] as const
    const wallScope = new Scope('wall')
    new WallLink(wallScope, LINK, walls[0], t.now, open)
    t.run(500)
    bots[0]?.start(t.show, t.now())
    const heights: string[][] = [[], []]
    let playing = 0
    while (t.show.scene.name !== 'result') {
      t.run(1000 / 60, bots)
      lookout.watch(t.show.scene, t.now())
      if (t.show.scene.name === 'play' && ++playing === 1500) new WallLink(wallScope, LINK, walls[1], t.now, open)
      walls.forEach((wall, i) => {
        wall.tick(t.now())
        if (wall.act instanceof LiveAct) (heights[i] as string[]).push(wall.act.note)
      })
    }
    for (let i = 0; i < 90; i++) {
      t.run(1000 / 60)
      walls.forEach((wall, k) => {
        wall.tick(t.now())
        if (wall.act instanceof LiveAct) (heights[k] as string[]).push(wall.act.note)
      })
    }
    const height = (t.booth.book.today[0] as Entry).height
    expect(heights.map((seen) => seen.findLast((note) => note.endsWith('clouds')))).toEqual([`${height.toFixed(1)} of nine clouds`, `${height.toFixed(1)} of nine clouds`])
    expect((heights[1] as string[]).length).toBeLessThan((heights[0] as string[]).length)
    scope.close()
    wallScope.close()
  })

  /** A stage, a wall, and what has been on the wall so far. */
  async function hall(seed: string, people: number, more: Partial<Booth> = {}) {
    const { Lookout, LINK } = await import('../src/wall/sight.ts')
    const { WallLink } = await import('../src/kernel/link.ts')
    const { LiveAct, ReplayAct, ResultAct } = await import('../src/wall/acts.ts')
    const { Wall } = await import('../src/wall/wall.ts')
    const open = wires()
    const t = await table(seed, more)
    const scope = new Scope('both')
    const lookout = new Lookout(scope, t.booth.book, t.show.scene, t.booth.stage.chairs, t.now, undefined, open)
    const wall = new Wall(VOICES, new Book(await Ledger.open('nobody', isEntry, undefined)), rng(seed))
    new WallLink(scope, LINK, wall, t.now, open)
    const bots = KEYS.slice(0, people).map((key, i) => new Bot(key, { lag: 280 + 90 * i, rude: 0.6 }))
    const seen: string[] = []
    const run = (ms: number): void => {
      for (const end = t.now() + ms; t.now() < end;) {
        t.run(1000 / 60, bots)
        lookout.watch(t.show.scene, t.now())
        wall.tick(t.now())
        const { act } = wall
        const what = act instanceof LiveAct ? (act.title === 'Mic check!' ? 'check' : 'live') : act instanceof ReplayAct ? 'replay' : act instanceof ResultAct ? (act.photo ? 'photo' : 'result') : 'idle'
        if (seen.at(-1) !== what) seen.push(what)
      }
    }
    run(500)
    bots[0]?.start(t.show, t.now())
    while (t.show.scene.name !== 'result') run(1000 / 60)
    return { ...t, bots, seen, run, wall, close: () => scope.close() }
  }

  it('keeps the code of the last squad up while the next one plays', async () => {
    const { bots, booth, show, run, now, wall, close } = await hall('queue', 3, { home: 'https://somewhere.example/' })
    const { name } = booth.book.today[0] as Entry
    // First everybody wants to see the board.
    run(4250)
    expect(wall.leaving).toBeNull()
    for (const bot of bots) show.press(bot.button, now())
    run(4000)
    expect(show.scene.name).not.toBe('result')
    expect(wall.leaving?.name).toBe(name)
    expect(wall.leaving?.code.length).toBeGreaterThan(20)
    run(38_000)
    expect(show.scene.name).toBe('play')
    expect(wall.leaving?.name).toBe(name)
    run(8000)
    expect(wall.leaving).toBeNull()
    close()
  })

  it('knows what nobody has heard since the round began, even if it was only switched on now', async () => {
    const { look } = await import('../src/wall/sight.ts')
    const { LiveAct } = await import('../src/wall/acts.ts')
    const { booth, show, run, until, now } = await table('loud')
    const bots = KEYS.slice(0, 5).map((key, i) => new Bot(key, { lag: 240 + 60 * i, rude: 0.8 }))
    let lost = 0
    const handle = booth.stage.handle.bind(booth.stage)
    booth.stage.handle = (moment, channel) => {
      if (moment.kind === 'lost') lost++
      handle(moment, channel)
    }
    run(500)
    bots[0]?.start(show, now())
    until('play', bots)
    run(45_000, bots)
    const { live, chairs } = look(booth.book, show.scene, now(), booth.stage.chairs)
    if (!live) throw new Error('nobody is playing')
    expect(lost).toBeGreaterThan(1)
    expect(new LiveAct(live, chairs, { record: 0, last: 0 }, VOICES).lost).toBe(lost)
  })

  it('hears of a new key on an old chair', async () => {
    const { LiveAct } = await import('../src/wall/acts.ts')
    const { bots, booth, show, run, now, wall, close } = await hall('swap', 3)
    run(4250)
    for (const bot of bots) show.press(bot.button, now())
    while (show.scene.name !== 'play') run(100)
    run(16_000)
    const { live } = show.scene
    if (!live || !(wall.act instanceof LiveAct)) throw new Error('nobody is playing')
    const seat = booth.stage.chairs.findIndex((chair) => chair?.person)
    booth.stage.sit(seat, { ...(booth.stage.chairs[seat] as Chair), key: 'NEW' })
    ;(live.take.seats[seat] as Chair).key = 'NEW'
    run(200)
    const { act } = wall
    if (!(act instanceof LiveAct)) throw new Error('the wall has lost them')
    expect(act.table.stage.chairs[seat]?.key).toBe('NEW')
    expect(Math.abs(act.table.t - (now() - live.from))).toBeLessThan(400)
    expect(act.note).toBe(`${show.scene.channel.height.toFixed(1)} of nine clouds`)
    close()
  })

  it('shows the height, then the worst moment to its end, and only then whoever plays next', async () => {
    const { bots, show, seen, run, now, close } = await hall('show me', 3)
    // The next squad is in a hurry.
    run(4250)
    for (const bot of bots) show.press(bot.button, now())
    run(600)
    expect(show.scene.name).toBe('join')
    run(16_000)
    expect(show.scene.name).toBe('play')
    expect(seen.join(' ')).toMatch(/^idle check live result replay (idle )?check live$/)
    close()
  })

  it('talks about fingers if they have played on glass', async () => {
    const { LiveAct } = await import('../src/wall/acts.ts')
    const chairs = (['dash', 'um', 'tank', 'lag', 'hush'] as const).map((who, seat) => ({ who, person: seat < 2, key: `P${seat + 1}` }))
    const act = (keys: Chair[]): boolean => new LiveAct({ name: 'x', take: { seed: 'x', seats: keys, presses: [] }, t: 0, check: false }, keys, { record: 0, last: 0 }, VOICES).table.stage.touch
    expect(act(chairs)).toBe(true)
    expect(act(chairs.map((chair) => ({ ...chair, key: 'F' })))).toBe(false)
  })

  it('puts the height up again for the photo, long enough to find a telephone', async () => {
    const { show, seen, run, close } = await hall('stay', 2)
    run(25_000)
    expect(seen).toEqual(['idle', 'check', 'live', 'result', 'replay', 'photo'])
    // The stage is looking for somebody new by now. The code still hangs next to it.
    run(2000)
    expect(show.scene.name).toBe('title')
    expect(seen.at(-1)).toBe('photo')
    run(45_000)
    expect(seen.at(-1)).toBe('idle')
    close()
  })

  it('takes the photo down when somebody else sits down', async () => {
    const { bots, show, seen, run, now, close } = await hall('stay', 2)
    run(27_000)
    expect(seen.at(-1)).toBe('photo')
    bots[0]?.start(show, now())
    run(100)
    expect(show.scene.name).toBe('join')
    expect(seen.at(-1)).toBe('idle')
    close()
  })
})

describe('What a key is called', () => {
  it('is what somebody would look for on the keyboard in front of them', async () => {
    const { label } = await import('../src/app/buttons.ts')
    const called = (code: string, key: string): string => label(code, key)
    expect([called('KeyQ', 'q'), called('KeyQ', 'Q'), called('Digit1', '!'), called('Space', ' ')]).toEqual(['Q', 'Q', '!', 'SPACE'])
    // A dot alone on a key cap is not something to look for.
    expect([called('Period', '.'), called('NumpadDecimal', ','), called('Slash', '-'), called('Quote', "'")]).toEqual(['DOT', 'DOT', 'MINUS', 'QUOTE'])
    // Letters with something on top have to fit into the alphabet of the code that people take home.
    expect([called('Semicolon', 'ö'), called('Semicolon', 'Ñ'), called('BracketLeft', 'å'), called('Quote', 'æ')]).toEqual(['O', 'N', 'A', 'AE'])
    // Another alphabet, or a key that waits for the next one.
    expect([called('KeyQ', 'ㅂ'), called('Semicolon', 'ж'), called('KeyE', 'Dead'), called('Numpad4', 'ArrowLeft')]).toEqual(['Q', ';', 'E', '4'])
  })
})

describe('Fingers on the glass', () => {
  it('are on the chair that is under them, and two of them on one chair are one', async () => {
    const { listenToFingers } = await import('../src/app/buttons.ts')
    const on = new Map<string, (e: object) => void>()
    const heard: string[] = []
    vi.stubGlobal('window', {})
    try {
      // A telephone that is wider than the picture has a strip on either side: the picture begins at 300 here.
      const glass = { canvas: {} as HTMLCanvasElement, under: ({ clientX }: { clientX: number }) => [(clientX - 300) * 4, 0] as const }
      listenToFingers({ listen: (_: object, type: string, hear: (e: object) => void) => void on.set(type, hear) } as unknown as Scope, glass, {
        press: ({ label, seat }) => heard.push(`${label} on ${seat}`),
        release: (id) => heard.push(`${id} up`),
      })
      const touch = (type: string, pointerId: number, x = 0): void =>
        on.get(type)?.({ pointerType: 'touch', pointerId, clientX: 300 + x / 4, clientY: 0, timeStamp: 0, preventDefault() {} })
      touch('pointerdown', 1, SEAT_X[0])
      touch('pointerdown', 2, SEAT_X[1])
      touch('pointerdown', 3, SEAT_X[1])
      touch('pointerup', 2)
      expect(heard).toEqual(['P1 on 0', 'P2 on 1'])
      touch('pointercancel', 3)
      touch('pointerup', 1)
      expect(heard.slice(2)).toEqual(['touch:1 up', 'touch:0 up'])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('Hands on the glass', () => {
  /** What the show gets to hear of it. Everything is in the pixels of the picture. */
  async function glass(had: readonly Seat[] = [], sing?: () => boolean) {
    const { listenToFingers } = await import('../src/app/buttons.ts')
    const on = new Map<string, (e: object) => void>()
    const heard: string[] = []
    vi.stubGlobal('window', {})
    const under = ({ clientX, clientY }: { clientX: number; clientY: number }) => [clientX, clientY] as const
    listenToFingers({ listen: (_: object, type: string, hear: (e: object) => void) => void on.set(type, hear) } as unknown as Scope, { canvas: {} as HTMLCanvasElement, under }, {
      press: ({ label }, at) => heard.push(`${label} ${at}`),
      release: (id, at) => heard.push(`${id} up ${at}`),
    }, () => had, sing)
    vi.unstubAllGlobals()
    const touch = (type: string, pointerId: number, timeStamp: number, seat: Seat = 1, clientY = 700): void =>
      on.get(type)?.({ pointerType: 'touch', pointerId, clientX: SEAT_X[seat], clientY, timeStamp, preventDefault() {} })
    return { heard, down: touch.bind(null, 'pointerdown'), up: touch.bind(null, 'pointerup') }
  }

  it('do not keep the finger next to them from being heard', async () => {
    const { heard, down, up } = await glass()
    down(1, 0)
    for (const at of [3000, 5000, 7000]) {
      down(at, at)
      up(at, at + 900)
    }
    up(1, 9000)
    expect(heard.splice(0)).toEqual(['P2 0', 'touch:1 up 3000', 'P2 3000', 'touch:1 up 3900', 'P2 5000', 'touch:1 up 5900', 'P2 7000', 'touch:1 up 7900'])
    // But two fingers may still take turns in the middle of a sentence.
    down(2, 10_000)
    down(3, 10_900)
    up(2, 11_000)
    up(3, 11_700)
    expect(heard).toEqual(['P2 10000', 'touch:1 up 11700'])
  })

  it('are as good as a finger in the last chord', async () => {
    let chord = false
    const { heard, down, up } = await glass([], () => chord)
    down(1, 0)
    chord = true
    down(2, 3000)
    up(2, 3500)
    up(1, 4000)
    expect(heard).toEqual(['P2 0', 'touch:1 up 4000'])
  })

  it('get back a chair that was theirs when they hold the strip', async () => {
    const { heard, down, up } = await glass([0, 3])
    down(1, 0, 2, 1040)
    up(1, 600, 2, 1040)
    down(2, 700, 2, 800)
    expect(heard).toEqual(['P4 0', 'touch:3 up 600', 'P3 700'])
  })
})

describe('Boxes with buttons', () => {
  const pad = (mapping: GamepadMappingType, ...down: number[]) => ({ index: 1, mapping, buttons: Array.from({ length: 12 }, (_, i) => ({ pressed: down.includes(i), touched: false, value: 0 })) })

  it('have somebody on every button', async () => {
    const { pressed } = await import('../src/app/buttons.ts')
    expect(pressed(pad('standard', 0, 3, 9)).map((b) => b.label)).toEqual(['A', 'Y', 'B10'])
    expect(pressed(pad('', 0, 3, 4)).map((b) => b.label)).toEqual(['B1', 'B4', 'B5'])
    expect(new Set(pressed(pad('', 0, 3, 4)).map((b) => b.id)).size).toBe(3)
    expect(pressed(pad(''))).toEqual([])
  })
})
