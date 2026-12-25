// Does another JavaScript engine get the same minute out of the same keys?
//   node tools/engine/engine.ts [squads] > docs/engine.txt
// Windows still carries the engine of the old Edge, and it shares nothing with the one in Chrome. Needs Windows and Python.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { runInThisContext } from 'node:vm'
import { build } from 'vite'
import { day } from '../day.ts'

const dir = mkdtempSync(join(tmpdir(), 'engine-'))
try {
  await build({ configFile: false, logLevel: 'warn', build: { outDir: dir, emptyOutDir: false, minify: false, target: 'es2017', lib: { entry: join(import.meta.dirname, 'again.ts'), name: 'other', formats: ['iife'], fileName: () => 'again.js' } } })
  const { entries } = await day(Number(process.argv[2] ?? 200))
  const takes = JSON.stringify(entries.map(({ take }) => take))
  // The functions that the rules are not allowed to use, because every engine may round them as it likes
  const loose = `(function () { var o = []; for (var i = 1; i <= 4000; i++) { var x = i * 0.7371; o.push([Math.sin(x), Math.cos(x), Math.exp(x / 900), Math.pow(1.0001, x), Math.tanh(x / 3000)]) } return JSON.stringify(o) })()`
  writeFileSync(join(dir, 'takes.json'), takes)
  writeFileSync(join(dir, 'loose.js'), loose)
  const python = spawnSync('python', [join(import.meta.dirname, 'chakra.py'), dir], { encoding: 'utf8' })
  if (python.status !== 0) throw new Error(python.stdout + python.stderr)
  const [theirLines, ...theirs] = JSON.parse(readFileSync(join(dir, 'again.json'), 'utf8')) as unknown[]
  await import(pathToFileURL(join(dir, 'again.js')).href)
  const { again } = globalThis as unknown as { again: (takes: string) => string }
  const [ourLines, ...ours] = JSON.parse(again(takes)) as unknown[]
  if (!isDeepStrictEqual(ourLines, theirLines)) throw new Error('The teammates do not even take the same time to say something.')
  const same = ours.filter((one, i) => isDeepStrictEqual(one, theirs[i])).length
  const sizes = [1, 2, 3, 4, 5].map((people) => entries.filter(({ take }) => take.seats.filter(({ person }) => person).length === people).length)
  console.log(`${entries.length} rounds of simulated squads (${sizes.map((n, i) => `${n} with ${i + 1}`).join(', ')}), played again from the seed and the keys`)
  console.log(`V8 ${String(process.versions.v8).split('-')[0]} against Chakra ${python.stdout.trim()}`)
  console.log(`the same to the millisecond: ${same} of ${entries.length}`)
  const [a, b] = [runInThisContext(loose) as string, readFileSync(join(dir, 'loose.json'), 'utf8')].map((text) => JSON.parse(text) as number[][]) as [number[][], number[][]]
  console.log('\nThe same two engines on 4000 numbers each, compared to the last digit:')
  for (const [k, name] of ['sin', 'cos', 'exp', 'pow', 'tanh'].entries()) console.log(`  Math.${name.padEnd(5)}differs in ${a.filter((row, i) => row[k] !== b[i]?.[k]).length}`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
