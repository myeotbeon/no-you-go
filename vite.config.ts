import { createHash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import { viteSingleFile } from 'vite-plugin-singlefile'

/** A take can only be played again by the rules it was played with, and a number only be read the way it was written. So a build is named after both. */
const rules = createHash('sha256')
for (const file of globSync(['src/sim/*.ts', 'src/sound/{lines,mouth,phones,words}.ts', 'src/kernel/rng.ts', 'src/home/number.ts']).sort()) rules.update(readFileSync(file, 'utf8').replaceAll('\r\n', '\n'))

export const BUILD = rules.digest('hex').slice(0, 8)

/** One file, no server, no network: the whole booth fits on a memory stick. */
export default defineConfig({
  base: './',
  define: {
    __BUILD__: JSON.stringify(BUILD),
    // A file on a memory stick does not know where else it can be opened. NO_YOU_GO_HOME=https://... tells it.
    __HOME__: JSON.stringify(process.env.NO_YOU_GO_HOME ?? ''),
  },
  plugins: [viteSingleFile()],
  // The booth runs in Chrome or Edge. What somebody takes home is opened by whatever is on their telephone.
  // The polyfill would only bring a fetch() into a file that has nothing to fetch.
  build: { target: ['chrome130', 'safari17', 'firefox128'], chunkSizeWarningLimit: 2000, modulePreload: { polyfill: false } },
  // Some of the tests play whole evenings. A slow laptop may take its time.
  test: { testTimeout: 60_000, coverage: { include: ['src/**/*.ts'] } },
})
