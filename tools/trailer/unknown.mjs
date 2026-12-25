// node tools/trailer/unknown.mjs — words in the film script that nobody has taught the narrator yet
import { readFileSync } from 'node:fs'
import { WORDS, wordsOf } from '../../src/sound/words.ts'
import './words.ts'
const source = readFileSync(new URL('script.ts', import.meta.url), 'utf8')
const lines = [...source.matchAll(/(?:say|halt|lineOf)\(\s*(['"])(.*?)\1/g)].map((m) => m[2])
const missing = new Set(lines.flatMap(wordsOf).filter((w) => !WORDS.has(w)))
console.log(lines.length, 'lines;', missing.size ? `missing: ${[...missing].join(' ')}` : 'every word is known')
