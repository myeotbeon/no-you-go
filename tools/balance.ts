import { type PersonName, playSession } from './people.ts'

/** Plays hundreds of sessions with simulated visitors and prints what they would have experienced. */
const RUNS = Number(process.argv[2] ?? 200)
const only = process.argv[3]
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)
const quantile = (xs: number[], q: number): number => xs.toSorted((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))] ?? 0
const f = (x: number, d = 1, w = 5): string => x.toFixed(d).padStart(w)

const tables: [string, PersonName[]][] = [
  ['the four, one mute', ['absent']],
  ['alone: first try', ['first']],
  ['alone: has learnt', ['learnt']],
  ['alone: shy', ['shy']],
  ['alone: bulldozer', ['bulldozer']],
  ['alone: always first', ['firstAlways']],
  ['alone: doormat', ['doormat']],
  ['alone: hammering', ['hammer']],
  ['alone: slow tapping', ['slowHammer']],
  ['two strangers', ['first', 'first']],
  ['three strangers', ['first', 'first', 'first']],
  ['five strangers', ['first', 'first', 'first', 'first', 'first']],
  ['five who agreed', ['agreed', 'agreed', 'agreed', 'agreed', 'agreed']],
  ['five, only a plan', ['planned', 'planned', 'planned', 'planned', 'planned']],
  ['five, only listening', ['listening', 'listening', 'listening', 'listening', 'listening']],
  ['two who agreed', ['agreed', 'agreed']],
  ['five, one hammers', ['first', 'first', 'first', 'first', 'hammer']],
  ['five, one taps slowly', ['first', 'first', 'first', 'first', 'slowHammer']],
  ['five bulldozers', ['bulldozer', 'bulldozer', 'bulldozer', 'bulldozer', 'bulldozer']],
]
console.log(`Simulated squads, not people. ${RUNS} sessions each.`)
console.log('table'.padEnd(20), 'cloud (10-90%)  9.0  | own heard/dealt | presses, idle s | crossed afterYou mutes | clear/crossed/quiet % | sec (max) | lift per wave')
for (const [name, players] of tables) {
  if (only && !name.includes(only)) continue
  const runs = Array.from({ length: RUNS }, (_, i) => playSession(players, `${i}`))
  const h = runs.map((r) => r.height)
  const air = [0, 1, 2].map((k) => (100 * mean(runs.map((r) => r.air[k as 0]))) / mean(runs.map((r) => r.air[0] + r.air[1] + r.air[2])))
  const last = 4
  const lifts = Array.from({ length: 9 }, (_, w) => mean(runs.map((r) => r.lifts[w] ?? 0)).toFixed(2).replace(/^0/, '').replace('1.00', ' 1 ')).join(' ')
  console.log(
    name.padEnd(20), f(mean(h), 2), `(${quantile(h, 0.1).toFixed(1)}-${quantile(h, 0.9).toFixed(1)})`, f(100 * mean(runs.map((r) => (r.height > 8.999 ? 1 : 0))), 0, 3) + '%',
    '|', f(mean(runs.map((r) => r.heardBySeat[last] ?? 0))), '/', f(mean(runs.map((r) => r.dealtBySeat[last] ?? 0)), 1, 4),
    '|', f(mean(runs.map((r) => r.presses.at(-1) ?? 0))), f(mean(runs.flatMap((r) => r.idle))), '|', f(mean(runs.map((r) => r.crossings))), f(mean(runs.map((r) => r.afterYou))), f(mean(runs.map((r) => r.mutes))),
    '|', air.map((a) => f(a, 0, 3)).join(' '), '|', f(mean(runs.map((r) => r.seconds)), 0, 3), f(Math.max(...runs.map((r) => r.seconds)), 0, 3), '|', lifts,
  )
}
