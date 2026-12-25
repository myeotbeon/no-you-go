import { NAMES } from '../../src/sim/cast.ts'
import { EVERY, EXAMINER, hear, TEACHERS, wordsHeard } from './ear.ts'

/** OPENAI_API_KEY=... node tools/ear/exam.ts [model ...] — every line of the script, said once, and how much of it came across. */
const models = process.argv.length > 2 ? process.argv.slice(2) : [...TEACHERS, EXAMINER]
const rows = await hear(EVERY, models)
for (const model of models) {
  const mine = rows.filter((r) => r.model === model)
  console.log(model.padEnd(24), `${wordsHeard(mine).toFixed(0)}% of the words, ${mine.filter((r) => r.exact).length} of ${mine.length} lines word for word |`, NAMES.map((who) => `${who} ${wordsHeard(mine.filter((r) => r.who === who)).toFixed(0)}`).join('  '))
}
const missed = Map.groupBy(rows.filter((r) => !r.exact), (r) => `${r.who}: ${r.text}`)
for (const [line, those] of missed) if (those.length > models.length / 2) console.log(`  ${line} -> ${those.map((r) => r.heard).join(' / ')}`)
