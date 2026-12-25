import { readFileSync, writeFileSync } from 'node:fs'
import { SOUNDS } from '../../src/sound/phones.ts'
import { WORDS, wordsOf } from '../../src/sound/words.ts'
import { EVERY, hear, type Line, mark, TEACHERS } from './ear.ts'

/**
 * OPENAI_API_KEY=... node tools/ear/climb.ts [sound ...]
 *
 * One sound at a time: nudge one number, say all the lines that sound is in, ask a machine what it heard.
 * A nudge is only kept if two machines agree that it helped, against a fresh measurement of how it was before,
 * because the same line is not always heard the same way twice.
 */
type Loose = { f: number[]; to?: number[]; ms: number; voice: number; hiss?: number[]; burst?: number[]; vowel?: true }
const table = SOUNDS as unknown as Record<string, Loose>
const FILE = 'src/sound/phones.ts'
const ENOUGH = 40

const uses = (line: Line, code: string): boolean => wordsOf(line.text).some((word) => WORDS.get(word)?.some((sound) => sound.replace('1', '') === code))
const some = (lines: Line[]): Line[] => (lines.length <= ENOUGH ? lines : lines.filter((_, i) => Math.floor((i * ENOUGH) / lines.length) !== Math.floor(((i + 1) * ENOUGH) / lines.length)))

function nudges(sound: Loose): [string, Loose][] {
  const out: [string, Loose][] = []
  const add = (name: string, change: (s: Loose) => void): void => {
    const copy = structuredClone(sound)
    change(copy)
    out.push([name, copy])
  }
  const scale = (list: number[] | undefined, i: number, k: number): void => {
    if (list) list[i] = (list[i] as number) * k
  }
  for (const k of [0.8, 1.25]) add(`length x${k}`, (s) => (s.ms *= k))
  for (const [i, down, up] of [[0, 0.9, 1.1], [1, 0.92, 1.08], [2, 0.94, 1.06]] as const) {
    for (const k of [down, up]) {
      add(`resonance ${i + 1} x${k}`, (s) => {
        scale(s.f, i, k)
        scale(s.to, i, k)
      })
    }
  }
  if (!sound.vowel && sound.voice > 0) for (const k of [0.7, 1.3]) add(`voice x${k}`, (s) => (s.voice = Math.min(1, s.voice * k)))
  for (const part of ['hiss', 'burst'] as const) {
    if (!sound[part]) continue
    for (const db of [-4, 4]) add(`${part} ${db} dB`, (s) => ((s[part] as number[])[0]! += db))
    for (const k of [0.87, 1.15]) add(`${part} pitch x${k}`, (s) => scale(s[part], 1, k))
  }
  return out
}

/** Writes one row back into the table in the source file, and leaves everything around it alone. */
function keep(code: string, s: Loose): void {
  const hz = (list: number[]): string => `[${list.map((x) => Math.round(x / 5) * 5).join(', ')}]`
  const row = (readFileSync(FILE, 'utf8').match(new RegExp(`^  ${code}: \\{ .* \\},$`, 'm')) as RegExpMatchArray)[0]
  let next = row.replace(/f: \[[^\]]*\]/, `f: ${hz(s.f)}`).replace(/ms: \d+/, `ms: ${Math.round(s.ms)}`).replace(/voice: [\d.]+/, `voice: ${Math.round(s.voice * 100) / 100}`)
  if (s.to) next = next.replace(/to: \[[^\]]*\]/, `to: ${hz(s.to)}`)
  if (s.hiss) next = next.replace(/hiss: \[[^\]]*\]/, `hiss: [${Math.round(s.hiss[0] as number)}, ${hz(s.hiss.slice(1)).slice(1)}`)
  if (s.burst) next = next.replace(/burst: \[[^\]]*\]/, `burst: [${Math.round(s.burst[0] as number)}, ${hz(s.burst.slice(1, 3)).slice(1, -1)}, ${Math.round(s.burst[3] as number)}]`)
  writeFileSync(FILE, readFileSync(FILE, 'utf8').replace(row, () => next))
}

const wanted = process.argv.slice(2)
for (const code of wanted.length > 0 ? wanted : Object.keys(table)) {
  const lines = some(EVERY.filter((line) => uses(line, code)))
  if (lines.length < 4 || !table[code]) continue
  const was = table[code]
  const score = async (sound: Loose, models: readonly string[]): Promise<number> => {
    table[code] = sound
    const rows = await hear(lines, models)
    table[code] = was
    return mark(rows)
  }
  const quick = TEACHERS.slice(0, 1)
  const base = await score(was, quick)
  const tried: { name: string; sound: Loose; score: number }[] = []
  for (const [name, sound] of nudges(was)) tried.push({ name, sound, score: await score(sound, quick) })
  tried.sort((a, b) => b.score - a.score)
  let verdict = 'stays as it is'
  for (const { name, sound } of tried.filter((t) => t.score > base + 1.5).slice(0, 2)) {
    const [before, after] = [await score(was, TEACHERS), await score(sound, TEACHERS)]
    if (after <= before + 1) continue
    table[code] = sound
    keep(code, sound)
    verdict = `${name}: ${before.toFixed(1)} -> ${after.toFixed(1)}`
    break
  }
  console.log(`${code.padEnd(3)} in ${String(lines.length).padStart(2)} lines, ${base.toFixed(1)}; best idea ${tried[0]?.name} ${tried[0]?.score.toFixed(1)}; ${verdict}`)
}
