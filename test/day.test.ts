import { describe, expect, it } from 'vitest'
import { Ledger } from '../src/kernel/ledger.ts'
import { rng } from '../src/kernel/rng.ts'
import { DEAF } from '../src/show/booth.ts'
import { Book, isEntry } from '../src/show/book.ts'
import { Show } from '../src/show/show.ts'
import { lengths } from '../src/sound/lines.ts'
import { Stage } from '../src/stage/stage.ts'
import { Bot, KEYS } from '../tools/bot.ts'

/** Somebody who has just walked up, and what they get. */
async function visitor(people: number, squadsBefore: number) {
  let now = 0
  let seeds = rng('the morning')
  const stage = new Stage()
  const book = new Book(await Ledger.open('day', isEntry, undefined), () => Date.UTC(2026, 11, 25, 9) + now)
  const show = new Show({ stage, book, lengths: lengths(), seed: () => String(seeds.next()), ears: DEAF }, now)
  let whole = 0
  let frames = 0
  const run = (bots: Bot[], done: () => boolean): void => {
    for (const end = now + 200_000; !done() && now < end;) {
      now = whole + Math.round((++frames * 1000) / 60)
      for (const bot of bots) bot.act(show, stage, now)
      show.tick(now)
    }
    expect(done()).toBe(true)
  }
  const title = (): boolean => show.scene.name === 'title'
  const r = rng('the others')
  let quitters = 0
  for (let i = 0; i < squadsBefore; i++) {
    const bots = KEYS.slice(0, r.int(1, 5)).map((key) => new Bot(key, { lag: r.between(190, 560), rude: r.between(0, 0.9) }, String(r.next())))
    const [from, before] = [now, book.today.length]
    bots[0]?.start(show, now)
    // One in four gets a phone call. They leave with a finger still on the key.
    const leaves = r.next() < 0.25 ? now + r.between(3000, 60_000) : Infinity
    run(bots, () => now > leaves || show.scene.name === 'result')
    run([], title)
    if (leaves - from > 40_000) continue
    // That is too early for the board, even if there is still a bag on the space bar.
    quitters++
    expect(book.today).toHaveLength(before)
  }
  // From here on both have the same luck.
  seeds = rng('the same luck')
  run([], () => show.scene.name === 'demo')
  run([], title)
  // Both sit down on a whole second, so that their screens refresh at the same moments.
  now = whole = Math.ceil(now / 1000 + 1) * 1000
  frames = 0
  show.tick(now)
  const bots = KEYS.slice(0, people).map((key, i) => new Bot(key, { lag: 240 + 60 * i, rude: 0.4 }))
  bots[0]?.start(show, now)
  run(bots, () => show.scene.name === 'result')
  const { height, name, lost, take, clashes } = book.today.at(-1) as NonNullable<ReturnType<Book['today']['at']>>
  return { height, name, lost, clashes, seats: take.seats, presses: take.presses, squads: book.today.length, quitters }
}

describe('Late in the day', () => {
  it.each([1, 3, 5])('the squad after forty others gets the game the first one would have got (%i people)', async (people) => {
    const [first, late] = await Promise.all([visitor(people, 0), visitor(people, 40)])
    expect(first.squads).toBe(1)
    expect(late.squads).toBeGreaterThan(25)
    expect(late.quitters).toBeGreaterThan(2)
    expect(first.presses.length).toBeGreaterThan(8)
    expect({ ...late, squads: 0, quitters: 0 }).toEqual({ ...first, squads: 0, quitters: 0 })
  })
})
