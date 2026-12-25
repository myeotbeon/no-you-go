import { Ledger } from '../src/kernel/ledger.ts'
import { rng } from '../src/kernel/rng.ts'
import { DEAF } from '../src/show/booth.ts'
import { Book, isEntry } from '../src/show/book.ts'
import { Show } from '../src/show/show.ts'
import { lengths } from '../src/sound/lines.ts'
import { RESULTS_READY, RESULTS_STAY } from '../src/stage/results.ts'
import { Stage } from '../src/stage/stage.ts'
import { Bot, KEYS } from './bot.ts'

/** How long a squad occupies the booth, from its first key until the next squad could press one. */
const VISITS = Number(process.argv[2] ?? 40)
console.log(`Simulated squads, not people. ${VISITS} of every size.`)
const voices = lengths()
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length
for (const people of [1, 2, 3, 4, 5]) {
  const parts: Record<string, number[]> = { join: [], check: [], play: [], chord: [], all: [] }
  for (let i = 0; i < VISITS; i++) {
    const r = rng(`pace ${people} ${i}`)
    let now = 0
    const stage = new Stage()
    const show = new Show({ stage, ears: DEAF, lengths: voices, book: new Book(await Ledger.open('pace', isEntry, undefined)), seed: () => String(r.next()) }, now)
    const bots = KEYS.slice(0, people).map((key) => new Bot(key, { lag: r.between(220, 480), rude: r.between(0, 0.5), stubborn: [200, 1400] }, String(i)))
    const spent: Record<string, number> = {}
    bots[0]?.start(show, now)
    while (show.scene.name !== 'result') {
      now += 1000 / 60
      for (const bot of bots) bot.act(show, stage, now)
      show.tick(now)
      const part = stage.chorus ? 'chord' : show.scene.name
      spent[part] = (spent[part] ?? 0) + 1 / 60
    }
    for (const part of ['join', 'check', 'play', 'chord']) parts[part]?.push(spent[part] ?? 0)
    parts.all?.push(now / 1000 + RESULTS_READY / 1000)
  }
  const [join, check, play, chord, all] = ['join', 'check', 'play', 'chord', 'all'].map((k) => mean(parts[k] as number[])) as [number, number, number, number, number]
  console.log(`${people} playing: sit down ${join.toFixed(1)} s, mic check ${check.toFixed(1)} s, nine clouds ${play.toFixed(1)} s, all together ${chord.toFixed(1)} s, result ${(RESULTS_READY / 1000).toFixed(1)} s = ${all.toFixed(0)} s (longest ${Math.max(...(parts.all as number[])).toFixed(0)}); at most ${Math.floor(3600 / all)} squads an hour, ${Math.floor(3600 / (all + (RESULTS_STAY - RESULTS_READY) / 1000))} if all of them read the result to the end`)
}
