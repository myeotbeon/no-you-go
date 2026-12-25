import { mkdirSync, writeFileSync } from 'node:fs'
import type { Name } from '../src/sim/cast.ts'
import { HELLO, lineId, LINES } from '../src/sim/script.ts'
import { RATE, speak, THROATS } from '../src/sound/mouth.ts'
import { wav } from './wav.ts'

/** node tools/say.ts <folder> [who] — writes every line as a WAV file, for listening and for checking. */
const [folder = 'dist/voices', only] = process.argv.slice(2)
mkdirSync(folder, { recursive: true })
const began = performance.now()
let seconds = 0
const list: { id: string; text: string; ms: number }[] = []
for (const who of Object.keys(LINES) as Name[]) {
  if (only && who !== only) continue
  const all: [string, string, boolean][] = [[`${who}-hello`, HELLO[who], false], ...LINES[who].plain.map((t, i): [string, string, boolean] => [lineId(who, false, i), t, false]), ...LINES[who].red.map((t, i): [string, string, boolean] => [lineId(who, true, i), t, true])]
  for (const [id, text, urgent] of all) {
    const samples = speak(text, THROATS[who], { urgent })
    seconds += samples.length / RATE
    list.push({ id, text, ms: Math.round((samples.length / RATE) * 1000) })
    writeFileSync(`${folder}/${id}.wav`, wav(samples))
  }
  const mine = list.filter((l) => l.id.startsWith(`${who}-`))
  const of = (k: string): number[] => mine.filter((l) => l.id.startsWith(`${who}-${k}`)).map((l) => l.ms).sort((a, b) => a - b)
  console.log(who.padEnd(6), 'plain', of('p')[0], of('p')[7], of('p').at(-1), ' red', of('r')[0], of('r')[4], of('r').at(-1))
}
writeFileSync(`${folder}/lines.json`, JSON.stringify(list, null, 1))
console.log(`${list.length} lines, ${seconds.toFixed(0)} s of speech in ${((performance.now() - began) / 1000).toFixed(1)} s`)
