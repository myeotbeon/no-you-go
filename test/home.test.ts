import jsqr from 'jsqr'
import { describe, expect, it } from 'vitest'
import { addressOf } from '../src/home/address.ts'
import { keep } from '../src/home/keepsake.ts'
import { type Leaf, leafFor, momentAt } from '../src/home/leaf.ts'
import { minute } from '../src/home/minute.ts'
import { minuteOf, numberOf } from '../src/home/number.ts'
import { type Modules, qr } from '../src/home/qr.ts'
import { Rerun } from '../src/home/rerun.ts'
import { Ledger } from '../src/kernel/ledger.ts'
import { rng } from '../src/kernel/rng.ts'
import { Book, type Entry, isEntry } from '../src/show/book.ts'
import { type Booth, type Button, DEAF } from '../src/show/booth.ts'
import { Show } from '../src/show/show.ts'
import type { Take } from '../src/sim/take.ts'
import { lengths } from '../src/sound/lines.ts'
import { Stage } from '../src/stage/stage.ts'
import { KEYS } from '../tools/bot.ts'
import { day } from '../tools/day.ts'

const HOME = 'https://somewhere.example/no-you-go/#'

/** What a camera would see, four dots to a module, with a white edge. */
function photo(m: Modules): { data: Uint8ClampedArray; side: number } {
  const side = (m.length + 8) * 4
  const data = new Uint8ClampedArray(side * side * 4).fill(255)
  m.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) for (let i = 0; i < 16; i++) data.fill(0, (((y + 4) * 4 + (i >> 2)) * side + (x + 4) * 4 + (i & 3)) * 4, (((y + 4) * 4 + (i >> 2)) * side + (x + 4) * 4 + (i & 3)) * 4 + 3)
  }))
  return { data, side }
}

/** Read by somebody else's program, not by ours. */
function read(m: Modules): string | undefined {
  const { data, side } = photo(m)
  return jsqr(data, side, side)?.data
}

describe('A minute to take home', () => {
  it('is a number, and the number is the minute', async () => {
    const { entries } = await day(60)
    const digits: number[] = []
    for (const { take } of entries) {
      const number = numberOf(take, 'c0ffee12') as bigint
      const again = minuteOf(BigInt(number.toString()))
      expect(again?.build).toBe('c0ff')
      expect(again?.take.seed).toBe(take.seed)
      expect(again?.take.presses).toEqual(take.presses)
      expect(again?.take.seats).toEqual(take.seats.map(({ who, person, key }) => (person ? { who, person, key } : { who, person })))
      digits.push(number.toString().length)
    }
    expect(entries.length).toBeGreaterThan(40)
    expect(Math.max(...digits)).toBeLessThan(900)
  })

  it('keeps a short seed short, and any key anybody can have', () => {
    const take: Take = { seed: '00c0ffee0001', seats: [{ who: 'tank', person: true, key: 'SPACE' }, { who: 'um', person: false }, { who: 'dash', person: true, key: '~' }, { who: 'lag', person: false }, { who: 'sorry', person: true, key: '' }], presses: [[0, 0, 1], [0, 2, 1], [1, 2, 0], [70_000, 0, 0], [70_000, 4, -1], [70_001, 4, 1], [70_009, 4, -1], [70_010, 4, 1]] }
    const number = numberOf(take, 'dev') as bigint
    expect(minuteOf(number)?.take).toEqual(take)
    expect(number.toString().length).toBeLessThan(100)
  })

  it('does not take just any number for a minute', () => {
    const r = rng('garbage')
    for (let i = 0; i < 300; i++) {
      const digits = Array.from({ length: r.int(1, 700) }, () => r.int(0, 9)).join('')
      expect(() => minuteOf(BigInt(digits))).not.toThrow()
    }
    for (const nonsense of [0n, 1n, 999_983n, -5n]) expect(minuteOf(nonsense)).toBeNull()
  })

  it('notices when the end of the link is missing', async () => {
    const { entries } = await day(4)
    const whole = (numberOf((entries[0] as (typeof entries)[number]).take, 'c0ffee12') as bigint).toString()
    let fooled = 0
    for (let cut = 1; cut < 200; cut++) if (minuteOf(BigInt(whole.slice(0, -cut)))) fooled++
    expect(fooled).toBe(0)
  })
})

describe('The code', () => {
  it('can be read by a program that has never heard of us, in every size', () => {
    const r = rng('codes')
    const sizes = new Set<number>()
    for (let length = 1; length < 1900; length += 47) {
      const digits = `${r.int(1, 9)}${Array.from({ length: length - 1 }, () => r.int(0, 9)).join('')}`
      const code = qr(HOME, digits) as Modules
      sizes.add((code.length - 17) / 4)
      expect(read(code)).toBe(HOME + digits)
    }
    expect(sizes.size).toBeGreaterThan(14)
  })

  it('is still a minute after all that', async () => {
    const { entries } = await day(12)
    for (const { take } of entries) {
      expect(keep(take, 'c0ffee12', lengths()).code).toBeNull()
      const code = keep(take, 'c0ffee12', lengths(), HOME.slice(0, -1)).code as Modules
      expect(code.length).toBeLessThan(80)
      const [home, digits] = (read(code) as string).split('#')
      expect(`${home}#`).toBe(HOME)
      expect(minuteOf(BigInt(digits as string))?.take.presses).toEqual(take.presses)
    }
  })

  it('leaves the presses out that nobody has heard, before the dots get too small', async () => {
    for (const people of [1, 2, 3]) {
      const r = rng(`hammer ${people}`)
      const book = new Book(await Ledger.open('hammer', isEntry, null))
      const booth: Booth = { stage: new Stage(), ears: DEAF, lengths: lengths(), book, seed: () => String(r.next()) }
      const show = new Show(booth, 0)
      const keys = KEYS.slice(0, people)
      show.press(keys[0] as Button, 0)
      for (let step = 1; show.scene.name !== 'result'; step++) {
        const now = step * 10
        // Down for 60 ms, up for 70, all the time, and nobody waits for anybody.
        keys.forEach((key, i) => {
          if ((step + 4 * i) % 13 === 0) show.press(key, now)
          if ((step + 4 * i) % 13 === 6) show.release(key.id, now)
        })
        show.tick(now)
      }
      const { take } = book.today[0] as Entry
      const heard = minute(take, lengths())
      const { code } = keep(take, 'c0ffee12', lengths(), HOME.slice(0, -1))
      const digits = (read(code as Modules) as string).split('#')[1] as string
      const { take: home } = minuteOf(BigInt(digits)) as { take: Take }
      expect(home.presses.length).toBeLessThan(take.presses.length * 0.75)
      expect({ ...minute(home, lengths()), seats: 0 }).toEqual({ ...heard, seats: 0 })
    }
  })

  it('gives up when no camera could read it any more', () => {
    expect(qr(HOME, '7'.repeat(4000))).toBeNull()
  })
})

describe('What the channel has heard', () => {
  it('adds up to what the squad was told', async () => {
    const { entries } = await day(20)
    for (const { take, worst } of entries) {
      const { ms, voices, noise, clouds } = minute(take, lengths())
      expect(clouds).toHaveLength(9)
      expect(voices.every(({ from, to }) => from >= 0 && from <= to && to <= ms)).toBe(true)
      // Two voices at once are noise, one after the other is a conversation.
      for (const { from, to } of noise) expect(voices.filter((v) => v.from < to && v.to > from).length).toBeGreaterThan(1)
      if (worst) expect(noise.some(({ from, to }) => from <= worst.at && to >= worst.at + worst.ms)).toBe(true)
    }
  })
})

describe('In somebody else\'s pocket', () => {
  it('ends at the height it ended at, and can be wound to any moment', async () => {
    const { entries } = await day(5)
    for (const { take, height, name } of entries) {
      const heard: string[] = []
      const straight = new Rerun(take, lengths(), { ...DEAF, hear: (m) => void heard.push(`${m.at} ${m.kind}`) })
      expect(straight.name).toBe(name)
      expect(straight.minute.height).toBe(height)
      const notes = new Map<number, string>()
      while (!straight.over) {
        straight.tick(20)
        if (straight.t % 5000 === 0) notes.set(straight.t, straight.note)
      }
      expect(heard.at(-1)).toBe(`${straight.minute.end} end`)
      // Backwards, so that nothing can be left over from the time before.
      for (const [t, note] of [...notes].reverse()) {
        if (t > straight.minute.ms || !note.endsWith('clouds')) continue
        const wound = new Rerun(take, lengths(), DEAF)
        wound.wind(t)
        expect(wound.note).toBe(note)
      }
    }
  })

  it('finds a place for everything on any screen', () => {
    for (const [w, h] of [[320, 454], [390, 664], [412, 915], [844, 390], [1440, 810], [820, 1180], [1000, 1000]] as const) {
      const leaf = leafFor(w, h)
      const boxes = (['best', 'screen', 'chart', 'words', 'play'] as const).map((name) => leaf[name as keyof Leaf] as Leaf['best'])
      for (const { x, y, w: wide, h: high } of boxes) {
        expect(Math.min(x, y, wide - 100, high - 100)).toBeGreaterThan(0)
        expect(Math.max(x + wide - leaf.w, y + high - leaf.h)).toBeLessThan(0)
      }
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
        expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true)
      }))
    }
  })

  it('takes the finger for what it means', async () => {
    const { entries } = await day(1)
    const rerun = new Rerun((entries[0] as (typeof entries)[number]).take, lengths(), DEAF)
    const leaf = leafFor(390, 664)
    expect(momentAt(leaf, rerun, 0)).toBe(0)
    expect(momentAt(leaf, rerun, leaf.w)).toBe(rerun.minute.ms)
    const [a, b] = [500, 700].map((x) => momentAt(leaf, rerun, x)) as [number, number]
    expect(b).toBeGreaterThan(a)
  })

  it('needs an address that a telephone can open', () => {
    expect(addressOf('https://somewhere.example/no-you-go/')).toBe('https://somewhere.example/no-you-go/')
    expect(addressOf(' somewhere.example/game.html#1234 ')).toBe('https://somewhere.example/game.html')
    expect(addressOf('https://somewhere.example/play?booth=7#1234')).toBe('https://somewhere.example/play?booth=7')
    expect(addressOf('  ')).toBe('')
    for (const no of ['http://somewhere.example/', 'file:///C:/no-you-go.html', 'the game', 'https://', 'localhost']) expect(addressOf(no)).toBeNull()
  })
})
