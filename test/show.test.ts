import { describe, expect, it } from 'vitest'
import { Ledger } from '../src/kernel/ledger.ts'
import type { Channel as Wire } from '../src/kernel/link.ts'
import { rng } from '../src/kernel/rng.ts'
import { Scope } from '../src/kernel/scope.ts'
import { type Booth, type Button, DEAF } from '../src/show/booth.ts'
import { Book, type Entry, isEntry } from '../src/show/book.ts'
import { csv, summary } from '../src/show/daybook.ts'
import { placeOf, Result } from '../src/show/scenes.ts'
import { Show } from '../src/show/show.ts'
import { newScript } from '../src/sim/script.ts'
import { Replay } from '../src/sim/take.ts'
import { NINE } from '../src/sim/waves.ts'
import { lengths } from '../src/sound/lines.ts'
import { Stage } from '../src/stage/stage.ts'
import { Bot, KEYS } from '../tools/bot.ts'

const VOICES = lengths()
const SPACE = KEYS[0] as Button
const P = KEYS[2] as Button
const NOON = new Date(2026, 11, 25, 12).getTime()

async function table(seed = 'table') {
  let now = 0
  const seeds = rng(seed)
  const booth: Booth = { stage: new Stage(), ears: DEAF, lengths: VOICES, book: new Book(await Ledger.open('test', isEntry, undefined), () => NOON + now), seed: () => String(seeds.next()) }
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
async function session(people: number, seed = 'table') {
  const t = await table(seed)
  const bots = KEYS.slice(0, people).map((key, i) => new Bot(key, { lag: 250 + 70 * i, rude: 0.3 }, seed))
  t.run(500)
  bots[0]?.start(t.show, t.now())
  t.until('result', bots)
  return { ...t, bots, entry: t.booth.book.today.at(-1) as Entry }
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

  it('starts again from the title when the laptop has been asleep', async () => {
    const { show, run, until, now } = await table('nap')
    run(500)
    show.press(SPACE, now())
    until('play', [])
    show.tick(now() + 3_600_000)
    expect(show.scene.name).toBe('title')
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
    const late: Button = { id: 'key:KeyZ', label: 'Z', x: 0.1 }
    const seated = (): boolean => t.booth.stage.chairs.some((chair) => chair?.key === 'Z')
    while (!seated() && t.now() < from + 60_000) {
      t.show.press(late, t.now())
      t.run(200)
      t.show.release(late.id, t.now())
      t.run(1300)
    }
    expect(t.now() - from).toBeLessThan(20_000)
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
  const listening = (stage: Stage): string[] => {
    const told: string[] = []
    const tell = stage.tell.bind(stage)
    stage.tell = (text, ...rest) => {
      told.push(text)
      tell(text, ...rest)
    }
    return told
  }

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
    expect(left).toBeGreaterThan(3)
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
  async function hall(seed: string, people: number) {
    const { Lookout, LINK } = await import('../src/wall/sight.ts')
    const { WallLink } = await import('../src/kernel/link.ts')
    const { LiveAct, ReplayAct, ResultAct } = await import('../src/wall/acts.ts')
    const { Wall } = await import('../src/wall/wall.ts')
    const open = wires()
    const t = await table(seed)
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
    return { ...t, bots, seen, run, close: () => scope.close() }
  }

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
