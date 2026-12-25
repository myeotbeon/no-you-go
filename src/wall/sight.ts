import type { Keepsake } from '../home/keepsake.ts'
import { type OpenChannel, StageLink } from '../kernel/link.ts'
import { rng } from '../kernel/rng.ts'
import type { Scope } from '../kernel/scope.ts'
import type { Name } from '../sim/cast.ts'
import { type Clash, squadName } from '../sim/report.ts'
import type { Press, Take } from '../sim/take.ts'
import { type Book, type Entry, type Table, tableOf } from '../show/book.ts'
import type { Button, Scene } from '../show/booth.ts'
import { BUILD, Result } from '../show/scenes.ts'
import type { Results } from '../stage/results.ts'
import type { Chair } from '../stage/stage.ts'
import type { Session } from './acts.ts'

export const LINK = 'no-you-go'

export interface Row {
  at: number
  name: string
  height: number
  people: number
  /** among tables of the same size */
  rank: number
}

/** A moment worth seeing again. */
export interface Highlight {
  at: number
  name: string
  clash: Clash
  /** both of them let go */
  polite: boolean
  take: Take
}

/** Everything the second screen knows. */
export interface Sight {
  scene: Scene['name']
  /** today, the highest first: alone, two or three, four or five */
  boards: [Row[], Row[], Row[]]
  /** whoever stood up last from each kind of table, and from any of them */
  lasts: [Row | null, Row | null, Row | null]
  newest: Row | null
  squads: number
  people: number
  /** how many things nobody heard today, and the last few of them */
  unheard: number
  lost: { who: Name; line: string }[]
  /** the newest squad's first, then the longest of the day */
  highlights: Highlight[]
  live: (Session & { table: Table }) | null
  /** what the five of them are looking at when it is over */
  results: Results | null
  keepsake: Keepsake | null
  chairs: readonly (Chair | null)[]
}

/** Sent once a frame while somebody plays: the session is known up to here, and these are the keys since the last time. */
export type Beat = readonly [t: number, presses: Press[]]

/** What the second screen has to say. `at` is ms since the epoch: each window has a clock of its own. */
export type Stray =
  /** a key, because it happens to be the window in front */
  | { at: number; press: Button }
  | { at: number; release: string }
  /** it still is, and the keys come from there */
  | { front: true }
  /** it has found its place, and whoever is setting up can close the staff panel */
  | { settled: true }

const highlight = (e: Entry): Highlight[] => {
  const polite = e.politest !== null && e.politest.ms <= 90
  const clash = polite ? e.politest : e.worst
  return clash && e.build === BUILD && (polite || clash.ms > 300) ? [{ at: e.at, name: e.name, clash, polite, take: e.take }] : []
}

/** The day so far, in the order in which somebody across the hall would ask about it. */
export function look(book: Book, scene: Scene, now: number, chairs: readonly (Chair | null)[]): Sight {
  const { today } = book
  const row = (e: Entry): Row => ({ at: e.at, name: e.name, height: e.height, people: e.people, rank: book.rank(e.height, tableOf(e.people)) })
  const lasts = ([0, 1, 2] as const).map((table) => book.last(table))
  const newest = lasts.reduce((a, b) => ((b?.at ?? 0) > (a?.at ?? 0) ? b : a))
  const longest = today.flatMap(highlight).sort((a, b) => Number(b.polite) - Number(a.polite) || b.clash.ms - a.clash.ms)
  const { live } = scene
  return {
    scene: scene.name,
    boards: ([0, 1, 2] as const).map((table) => book.board(table).slice(0, 7).map(row)) as Sight['boards'],
    lasts: lasts.map((e) => (e ? row(e) : null)) as Sight['lasts'],
    newest: newest ? row(newest) : null,
    squads: today.length,
    people: today.reduce((sum, e) => sum + e.people, 0),
    unheard: today.reduce((sum, e) => sum + e.unheard, 0),
    lost: today.slice(-6).flatMap((e) => e.lost).filter(({ line }, i, all) => all.findIndex((other) => other.line === line) === i),
    highlights: [...(newest ? highlight(newest) : []), ...longest.slice(0, 5)],
    live: live && { name: squadName(rng(`${live.take.seed}/name`)), take: live.take, t: Math.floor(now) - live.from, check: live.check, table: tableOf(live.people) },
    results: scene instanceof Result ? scene.results : null,
    keepsake: scene instanceof Result ? scene.keepsake : null,
    chairs,
  }
}

/** Tells the wall what happens on the stage. Not one picture goes over the wire: only which key went down, and when. */
export class Lookout {
  readonly #link: StageLink<Sight, Beat, Stray>
  #scene: Scene
  #sent = 0
  /** what was printed on their keys the last time */
  #keys: string | null = null

  constructor(scope: Scope, book: Book, scene: Scene, chairs: readonly (Chair | null)[], now: () => number, seen?: (stray?: Stray) => void, open?: OpenChannel) {
    this.#scene = scene
    this.#link = new StageLink(scope, LINK, () => {
      this.#sent = this.#scene.live?.take.presses.length ?? 0
      return look(book, this.#scene, now(), chairs)
    }, seen, open)
  }

  /** The board itself has changed. */
  tell(): void {
    this.#link.publish()
  }

  /** Somebody is using this window, and no other. */
  touch(): void {
    this.#link.touch()
  }

  /** Once a frame. */
  watch(scene: Scene, now: number): void {
    if (scene !== this.#scene) {
      this.#scene = scene
      this.#keys = null
      this.#link.publish()
      return
    }
    if (!scene.live) return
    const { take, from } = scene.live
    const keys = take.seats.map(({ key }) => key).join(' ')
    const before = this.#keys
    this.#keys = keys
    // Somebody new has taken over a chair, with a key of their own. That is worth telling the whole story again.
    if (before !== null && before !== keys) return this.#link.publish()
    this.#link.emit([Math.floor(now) - from, take.presses.slice(this.#sent)])
    this.#sent = take.presses.length
  }
}
