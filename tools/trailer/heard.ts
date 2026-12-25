import { readFileSync } from 'node:fs'
import { THROATS, type Throat } from '../../src/sound/mouth.ts'
import { hear, mark, wordsHeard } from '../ear/ear.ts'
import { KEY } from './key.ts'

/** OPENAI_API_KEY=... node tools/trailer/heard.ts ['{"pitch":140}' ...] — how much of the narrator comes across, as it is and with other voices. */
const source = readFileSync(new URL('script.ts', import.meta.url), 'utf8')
const lines = [...new Set([...source.matchAll(/(?:say|halt|lineOf)\(\s*(['"])(.*?)\1/g)].map((m) => m[2] as string))].map((text) => ({ who: KEY, text, urgent: false }))
const normal = { ...THROATS[KEY] }
for (const change of ['{}', ...process.argv.slice(2)]) {
  ;(THROATS as Record<string, Throat>)[KEY] = { ...normal, ...JSON.parse(change) }
  const rows = await hear(lines, ['gpt-4o-mini-transcribe', 'gpt-4o-transcribe', 'whisper-1'])
  console.log(change.padEnd(40), `${wordsHeard(rows).toFixed(1)}% of the words, mark ${mark(rows).toFixed(1)}`)
  if (change === '{}') for (const r of rows.filter((r) => !r.exact).sort((a, b) => a.text.localeCompare(b.text))) console.log(`   ${r.model.slice(0, 18).padEnd(18)} ${r.text}\n   ${''.padEnd(18)} ${r.heard}`)
}
