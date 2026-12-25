import { createHash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vitest/config'
import { viteSingleFile } from 'vite-plugin-singlefile'

const here = import.meta.dirname
const named = (...after: string[]): string => {
  const files = globSync(after, { cwd: here }).map((file) => file.replaceAll('\\', '/')).sort()
  if (files.length === 0) throw new Error(`There is no ${after.join(' or ')} to name the build after.`)
  const all = createHash('sha256')
  for (const file of files) all.update(readFileSync(join(here, file), 'utf8').replaceAll('\r\n', '\n'))
  return all.digest('hex').slice(0, 8)
}

/** A take can only be played again by the rules it was played with, and a number only be read the way it was written. So a build is named after both. */
export const BUILD = named('src/sim/*.ts', 'src/sound/{lines,mouth,phones,words}.ts', 'src/kernel/rng.ts', 'src/home/number.ts')

/** The rules seldom change, and the rest often does. This is how you see whether the file on the memory stick is still this game. */
export const SOURCE = named('index.html', 'src/**/*.*')

/** One file, no server, no network: the whole booth fits on a memory stick. */
export default defineConfig({
  base: './',
  define: {
    __BUILD__: JSON.stringify(BUILD),
    // A file on a memory stick does not know where else it can be opened. NO_YOU_GO_HOME=https://... tells it.
    __HOME__: JSON.stringify(process.env.NO_YOU_GO_HOME ?? ''),
  },
  plugins: [{ name: 'source', transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'source', content: SOURCE } }] }, viteSingleFile()],
  // The booth runs in Chrome or Edge. What somebody takes home is opened by whatever is on their phone.
  // The polyfill would only bring a fetch() into a file that has nothing to fetch.
  build: { target: ['chrome130', 'safari17', 'firefox128'], chunkSizeWarningLimit: 2000, modulePreload: { polyfill: false } },
  // Some of the tests play whole evenings. A slow laptop may take its time.
  test: { testTimeout: 60_000, coverage: { include: ['src/**/*.ts'] } },
})
