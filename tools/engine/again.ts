import { minute } from '../../src/home/minute.ts'
import { rng } from '../../src/kernel/rng.ts'
import { squadName } from '../../src/sim/report.ts'
import type { Take } from '../../src/sim/take.ts'
import { lengths } from '../../src/sound/lines.ts'

/** Everything a telephone works out from a code: who said what when, who was in the last chord, how high they got, and what they are called. */
const again = (takes: string): string =>
  JSON.stringify([lengths(), ...(JSON.parse(takes) as Take[]).map((take) => ({ name: squadName(rng(`${take.seed}/name`)), ...minute(take, lengths()) }))])

Object.assign(globalThis, { again })
