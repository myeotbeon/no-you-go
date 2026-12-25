import type { Seat } from '../sim/channel.ts'
import { Encore } from '../sim/encore.ts'
import { Reporter, type Verdict, verdicts } from '../sim/report.ts'
import { newScript } from '../sim/script.ts'
import { LONGER_THAN_ANY_SESSION, Replay, type Take, type Taken } from '../sim/take.ts'
import { NINE } from '../sim/waves.ts'

/** ms since the start of the session */
export interface Span {
  from: number
  to: number
}

/** A session the way the channel has heard it: who was talking, and when it was more than one. */
export interface Minute {
  /** when it was quiet again after the last chord */
  ms: number
  /** when the ninth cloud was over */
  end: number
  height: number
  seats: readonly Taken[]
  voices: (Span & { seat: Seat })[]
  /** more than one voice: nobody could hear any of them */
  noise: Span[]
  /** the last chord: all of them at once, and everybody can hear it */
  chord: (Span & { seat: Seat })[]
  /** when each cloud came up */
  clouds: number[]
  /** what it says on their desks afterwards */
  verdicts: Verdict[]
}

function together(voices: readonly Span[]): Span[] {
  const edges = voices.flatMap(({ from, to }) => [{ at: from, more: 1 }, { at: to, more: -1 }]).sort((a, b) => a.at - b.at || a.more - b.more)
  const noise: Span[] = []
  let talking = 0
  for (const { at, more } of edges) {
    if (talking === 1 && more > 0) noise.push({ from: at, to: at })
    if (talking === 2 && more < 0) (noise.at(-1) as Span).to = at
    talking += more
  }
  return noise.filter(({ from, to }) => to > from)
}

/** Plays it all again, and only listens. */
export function minute(take: Take, lengths: Readonly<Record<string, number>>): Minute {
  const replay = new Replay(take, NINE, newScript(lengths))
  const reporter = new Reporter(take.seats)
  const voices: Minute['voices'] = []
  const chord: Minute['chord'] = []
  const clouds: number[] = []
  const open = new Map<number, number>()
  let end = 0
  for (const m of replay.advance(LONGER_THAN_ANY_SESSION)) {
    reporter.note(m)
    if (m.kind === 'wave') clouds.push(m.at)
    else if (m.kind === 'talk') open.set(m.call.id, m.at)
    else if (m.kind === 'stop' || m.kind === 'heard' || m.kind === 'lost') {
      const from = open.get(m.call.id)
      if (from !== undefined) voices.push({ seat: m.seat, from, to: m.at })
      open.delete(m.call.id)
    } else if (m.kind === 'end') end = m.at
  }
  const encore = new Encore(end, take)
  for (const { seat, at, on } of encore.advance(LONGER_THAN_ANY_SESSION)) {
    if (on) chord.push({ seat, from: at, to: at })
    else (chord.findLast((span) => span.seat === seat) as Span).to = at
  }
  const { height } = replay.channel
  return { ms: encore.landed ?? end, end, height, seats: take.seats, voices, chord, noise: together(voices), clouds, verdicts: verdicts(reporter.close(height), take.seats) }
}

/**
 * The same minute without the presses that nobody has heard. Whoever hammers makes a hundred of them,
 * while there is nothing to say, or while the plug is pulled.
 *
 * @param all what it has to sound like in the end; if it does not, every press stays
 */
export function essential(take: Take, all: Minute, lengths: Readonly<Record<string, number>>): Take {
  const { presses } = take
  const spare = new Set<number>()
  const down = new Map<Seat, number>()
  const away = new Set<Seat>()
  for (const [i, [at, seat, what]] of presses.entries()) {
    const since = down.get(seat)
    down.delete(seat)
    if (what === -1) away.add(seat)
    // Somebody has come back. That changes something, even if they do not say a word.
    else if (what === 1 && !away.delete(seat)) down.set(seat, i)
    if (what !== 0 || since === undefined || at > all.end) continue
    const [from] = presses[since] as Take['presses'][number]
    if (!all.voices.some((voice) => voice.seat === seat && voice.from >= from && voice.from <= at)) spare.add(since).add(i)
  }
  const short = { ...take, presses: presses.filter((_, i) => !spare.has(i)) }
  return JSON.stringify(minute(short, lengths)) === JSON.stringify(all) ? short : take
}

/** How long nobody heard anybody, ms. */
export const lostIn = ({ noise }: Minute): number => noise.reduce((sum, { from, to }) => sum + to - from, 0)
