// node tools/trailer/unknown.ts — words in the film script that nobody has taught the narrator yet
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { WORDS, wordsOf } from '../../src/sound/words.ts'
import './words.ts'
const source = readFileSync(join(import.meta.dirname, 'script.ts'), 'utf8')
const lines = [...source.matchAll(/(?:say|halt|lineOf)\(\s*(['"])(.*?)\1/g)].map(([, , line]) => line as string)
const missing = new Set(lines.flatMap(wordsOf).filter((w) => !WORDS.has(w)))
console.log(lines.length, 'lines;', missing.size ? `missing: ${[...missing].join(' ')}` : 'every word is known')
