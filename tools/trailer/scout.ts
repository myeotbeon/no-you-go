import { Ledger } from '../../src/kernel/ledger.ts'
import { rng } from '../../src/kernel/rng.ts'
import { DEAF } from '../../src/show/booth.ts'
import { Book, isEntry } from '../../src/show/book.ts'
import { Show } from '../../src/show/show.ts'
import type { Moment } from '../../src/sim/channel.ts'
import { textOf } from '../../src/sim/script.ts'
import { lengths } from '../../src/sound/lines.ts'
import { Stage } from '../../src/stage/stage.ts'
import { Bot, KEYS, type Manner } from '../bot.ts'
import { Pupil, type Step } from './pupil.ts'

/**
 * node tools/trailer/scout.ts rule|red|crowd|calm [how many] — looks for the piece of a session that shows best what the narrator
 * is talking about. rule: every mistake once, as soon as possible. red: a teammate's red call gets through while somebody waits.
 * crowd: five people who do not listen. calm: five who do.
 */
type Visitor = { start(show: Show, now: number): void; act(show: Show, stage: Stage, now: number): void }
interface Session { moments: { t: number; m: Moment; text: string }[]; stage: Stage; from: number }

const [what = 'rule', many = '200'] = process.argv.slice(2)
const voices = lengths()
const FRAME = 1000 / 60
const STEPS: readonly Step[] = ['say', 'cross', 'yield', 'say']

async function watch(seed: string, visitors: Visitor[], enough: (now: number, from: number) => boolean): Promise<Session> {
  const seeds = rng(seed)
  const stage = new Stage()
  const moments: Session['moments'] = []
  let from = 0
  let now = 0
  const name = (seat: number): string => (stage.chairs[seat]?.person ? `[${stage.chairs[seat]?.key} ${stage.chairs[seat]?.who}]` : `${stage.chairs[seat]?.who}`)
  const show: Show = new Show({
    stage, book: new Book(await Ledger.open('scout', isEntry, undefined)), lengths: voices, seed: () => String(seeds.next()),
    ears: { ...DEAF, hear: (m) => {
      if (show.scene.name !== 'play') return
      const who = 'seat' in m && m.seat !== null ? name(m.seat) : 'seats' in m ? m.seats.map(name).join('+') : 'call' in m ? name(m.call.seat) : ''
      moments.push({ t: (m.at - from) / 1000, m, text: `${m.kind} ${who}${'call' in m ? ` “${textOf(m.call.line)}”${m.call.urgent ? ' RED' : ''}` : ''}${m.kind === 'waveEnd' ? `${m.heard}/${m.of}` : ''}` })
    } },
  }, 0)
  while (now < 130_000 && !enough(now, from)) {
    now += FRAME
    if (now >= 2000 && now < 2000 + FRAME) visitors[0]?.start(show, now)
    if (now >= 2000) for (const v of visitors) v.act(show, stage, now)
    show.tick(now)
    if (show.scene.name === 'play' && from === 0) from = now
    if (show.scene.name === 'result') break
  }
  return { moments, stage, from }
}

const found: { score: number; title: string; log: string[] }[] = []
const lines = (s: Session, a: number, b: number): string[] => s.moments.filter(({ t, m }) => t >= a && t <= b && !['clear', 'swallow', 'inhale'].includes(m.kind)).map(({ t, text }) => `${t.toFixed(2).padStart(6)} ${text}`)
const table = (manner: Partial<Manner>, seed: string, spread = 90): Bot[] => KEYS.map((key, i) => new Bot(key, { lag: 260, ...manner, ...(manner.lag === undefined ? {} : { lag: manner.lag + i * spread }) }, seed))

for (let n = 0; n < Number(many); n++) {
  if (what === 'rule') {
    const pupil = new Pupil(STEPS)
    const s = await watch(`rule ${n}`, [pupil], () => pupil.done.length === STEPS.length)
    if (pupil.done.length < STEPS.length) continue
    const took = (pupil.done.at(-1) as { at: number }).at - s.from
    found.push({ score: -took / 1000, title: `rule ${n}: ${s.stage.chairs.map((c) => (c?.person ? `(${c.who})` : c?.who)).join(' ')}`, log: lines(s, -1, 9) })
  } else if (what === 'red') {
    const seed = `red ${n}`
    const s = await watch(seed, [new Bot(KEYS[0]!, { lag: 260, rude: 0 }, seed)], (now, from) => from > 0 && now - from > 42_000)
    const me = s.stage.chairs.findIndex((c) => c?.person)
    for (const { t, m } of s.moments) {
      if (m.kind !== 'deal' || !m.call.urgent || m.call.seat === me) continue
      const heard = s.moments.find((x) => x.m.kind === 'heard' && x.m.call.id === m.call.id)
      const after = heard && s.moments.find((x) => x.t > heard.t && x.m.kind === 'heard' && x.m.seat === me)
      if (!heard || !after || after.t - t > 6 || heard.t - t < 1.6) continue
      const inside = s.moments.filter((x) => x.t > t - 0.6 && x.t <= after.t + 0.2)
      if (inside.some((x) => x.m.kind === 'cross' || x.m.kind === 'wave' || x.m.kind === 'lost')) continue
      // Somebody had started on something else, and lets go for the red one: that is the picture.
      const others = inside.filter((x) => x.m.kind === 'talk').length
      found.push({ score: -(after.t - t) - others * 0.2 + (after.m.kind === 'heard' && after.m.call.dealtAt < m.at ? 2 : 0), title: `${seed} at ${t.toFixed(1)}`, log: lines(s, t - 1, after.t + 0.3) })
    }
  } else {
    const seed = `${what} ${n}`
    const s = await watch(seed, table(what === 'crowd' ? { rude: 1, stubborn: [900, 1700] } : { rude: 0 }, seed), (now, from) => from > 0 && now - from > 60_000)
    for (let at = 8; at < 50; at += 0.5) {
      const inside = s.moments.filter((x) => x.t >= at && x.t < at + (what === 'crowd' ? 7 : 8))
      const count = (kind: Moment['kind']): number => inside.filter((x) => x.m.kind === kind).length
      const most = Math.max(0, ...inside.map((x) => (x.m.kind === 'cross' ? x.m.seats.length : 0)))
      const reds = inside.filter((x) => x.m.kind === 'heard' && x.m.call.urgent).length
      const score = what === 'crowd' ? most * 2 + count('cross') + count('lost') * 0.5 - count('wave') * 0.5 : count('heard') + reds - count('cross') * 4 - count('lost') * 3 - Math.abs(count('waveEnd') - 1)
      found.push({ score, title: `${seed} at ${at}: ${s.stage.chairs.map((c) => c?.who).join(' ')}`, log: lines(s, at, at + 8) })
    }
  }
}
found.sort((a, b) => b.score - a.score)
const seen = new Set<string>()
for (const f of found) {
  const seed = f.title.split(' at ')[0] as string
  if (seen.has(seed)) continue
  seen.add(seed)
  console.log(`\n${f.score.toFixed(1)}  ${f.title}\n${f.log.join('\n')}`)
  if (seen.size === 4) break
}
