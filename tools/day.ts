import { Ledger } from '../src/kernel/ledger.ts'
import { rng } from '../src/kernel/rng.ts'
import { DEAF } from '../src/show/booth.ts'
import { Book, type Entry, isEntry } from '../src/show/book.ts'
import { Show } from '../src/show/show.ts'
import { lengths } from '../src/sound/lines.ts'
import { RESULTS_STAY } from '../src/stage/results.ts'
import { Stage } from '../src/stage/stage.ts'
import { Bot, KEYS } from './bot.ts'

/** A day at the booth in a second or two: real sessions, played by robots, written into a real book. */
export async function day(sessions: number, seed = 'day', from = new Date().setHours(10, 0, 0, 0)): Promise<{ book: Book; entries: readonly Entry[]; scenes: number; later: (ms: number) => void }> {
  const r = rng(seed)
  let now = 0
  const book = new Book(await Ledger.open('day', isEntry, undefined), () => from + now)
  const stage = new Stage()
  const show = new Show({ stage, book, lengths: lengths(), seed: () => String(r.next()), ears: DEAF }, now)
  let scenes = 0
  let last = ''
  while (book.today.length < sessions) {
    const people = r.pick([1, 1, 1, 2, 2, 3, 4, 5])
    const bots = KEYS.slice(0, people).map((key) => new Bot(key, { lag: r.between(190, 560), rude: r.between(0, 0.6), stubborn: [100, r.between(300, 2200)] }, String(r.next())))
    const start = now + r.between(500, 9000)
    const before = book.today.length
    let started = false
    while (book.today.length === before) {
      now += 1000 / 60
      if (!started && now >= start && (show.scene.name === 'title' || show.scene.name === 'demo')) {
        started = true
        bots[0]?.start(show, now)
      }
      if (started) for (const bot of bots) bot.act(show, stage, now)
      show.tick(now)
      if (show.scene.name !== last) {
        last = show.scene.name
        scenes++
      }
    }
    now += RESULTS_STAY + 500
    show.tick(now)
    show.tick(now + 17)
  }
  // The clock of this day stands still now, unless somebody moves it.
  return { book, entries: book.today, scenes, later: (ms) => void (now += ms) }
}

if (globalThis.process?.argv?.[1]?.endsWith('day.ts')) {
  const began = performance.now()
  const { entries, scenes } = await day(Number(process.argv[2] ?? 20))
  for (const e of entries.slice(-8)) console.log(new Date(e.at).toTimeString().slice(0, 5), e.people, e.height.toFixed(1), 'box', e.box.toFixed(1), e.name, '|', e.worst ? `${e.worst.ms} ms at ${e.worst.at}` : '-', '|', e.lost.map((l) => l.line).join(' '))
  console.log(entries.length, 'sessions', scenes, 'scenes', ((performance.now() - began) / 1000).toFixed(1), 's; mean', (entries.reduce((s, e) => s + e.height, 0) / entries.length).toFixed(2), 'beat the box', entries.filter((e) => e.height > e.box).length)
}
