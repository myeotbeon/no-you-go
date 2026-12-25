import type { Seat } from '../sim/channel.ts'
import { Reporter, type Verdict, verdicts } from '../sim/report.ts'
import { newScript } from '../sim/script.ts'
import { Replay, type Take, type Taken } from '../sim/take.ts'
import { NINE } from '../sim/waves.ts'

/** ms since the start of the session */
export interface Span {
  from: number
  to: number
}

/** A session the way the channel has heard it: who was talking, and when it was more than one. */
export interface Minute {
  ms: number
  height: number
  seats: readonly Taken[]
  voices: (Span & { seat: Seat })[]
  /** more than one voice: nobody could hear any of them */
  noise: Span[]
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
  const clouds: number[] = []
  const open = new Map<number, number>()
  let ms = 0
  for (let to = 0; !replay.channel.done; to += 10_000) {
    for (const m of replay.advance(to)) {
      reporter.note(m)
      if (m.kind === 'wave') clouds.push(m.at)
      else if (m.kind === 'talk') open.set(m.call.id, m.at)
      else if (m.kind === 'stop' || m.kind === 'heard' || m.kind === 'lost') {
        const from = open.get(m.call.id)
        if (from !== undefined) voices.push({ seat: m.seat, from, to: m.at })
        open.delete(m.call.id)
      } else if (m.kind === 'end') ms = m.at
    }
  }
  const { height } = replay.channel
  return { ms, height, seats: take.seats, voices, noise: together(voices), clouds, verdicts: verdicts(reporter.close(height), take.seats) }
}

/** How long nobody heard anybody, ms. */
export const lostIn = ({ noise }: Minute): number => noise.reduce((sum, { from, to }) => sum + to - from, 0)
