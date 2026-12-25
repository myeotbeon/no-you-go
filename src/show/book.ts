import type { Ledger, Stamped } from '../kernel/ledger.ts'
import type { Name } from '../sim/cast.ts'
import type { Clash } from '../sim/report.ts'
import type { Take } from '../sim/take.ts'

/** One finished session. */
export interface Entry extends Stamped {
  build: string
  name: string
  height: number
  people: number
  /** the height the same minute reaches with a box in every seat that had a person in it */
  box: number
  clashes: number
  /** how many things nobody heard */
  unheard: number
  worst: Clash | null
  politest: Clash | null
  /** some of them */
  lost: { who: Name; line: string }[]
  take: Take
}

export const isEntry = (value: unknown): value is Entry => {
  const e = value as Partial<Entry> | null
  return typeof e === 'object' && e !== null && typeof e.at === 'number' && typeof e.height === 'number' && typeof e.name === 'string' && Array.isArray(e.lost) && typeof e.take === 'object' && e.take !== null && Array.isArray(e.take.presses)
}

/** Alone, two or three, four or five. Five strangers have a harder time than one person among computers, so everybody is compared with their own kind. */
export type Table = 0 | 1 | 2
export const tableOf = (people: number): Table => (people < 2 ? 0 : people < 4 ? 1 : 2)

/** What is on the board is what counts. 8.3 and 8.3 are the same height, whatever comes after that. */
export const printed = (height: number): number => Number(height.toFixed(1))

/** Something that remembers one number, even if the window is closed. */
export interface Slip {
  read(): number
  write(at: number): void
}

const inMemory = (): Slip => {
  let at = 0
  return { read: () => at, write: (when) => void (at = when) }
}

/** A night is five hours without a squad. The clock of this computer may still be on the time of another continent. */
const NIGHT = 5 * 3_600_000

/** The day at the booth: every squad so far, and how the newest one compares. */
export class Book {
  readonly #ledger: Ledger<Entry>
  readonly #clock: () => number
  /** when somebody last started a new board; nothing is deleted */
  readonly #wiped: Slip

  constructor(ledger: Ledger<Entry>, clock: () => number = Date.now, wiped: Slip = inMemory()) {
    this.#ledger = ledger
    this.#clock = clock
    this.#wiped = wiped
  }

  /** The last day on which anybody played, even if it is over. */
  get lastDay(): readonly Entry[] {
    const all = this.#ledger.since(0)
    let first = all.length - 1
    while (first > 0 && (all[first] as Entry).at - (all[first - 1] as Entry).at < NIGHT) first--
    return all.slice(Math.max(0, first))
  }

  /** Everybody who has played since this morning. */
  get today(): readonly Entry[] {
    const day = this.lastDay
    return this.#clock() - (day.at(-1)?.at ?? 0) < NIGHT ? day : []
  }

  /** The squads that count for the board: today's, since it was last started again. */
  #running(table: Table): Entry[] {
    const since = this.#wiped.read()
    return this.today.filter((e) => e.at >= since && tableOf(e.people) === table)
  }

  /** The board for tables like this one, the highest first. Whoever got there first stays above. */
  board(table: Table): Entry[] {
    return this.#running(table).sort((a, b) => printed(b.height) - printed(a.height) || a.at - b.at)
  }

  /** The squad to beat first: whoever has just stood up from a table like this one. */
  last(table: Table): Entry | undefined {
    return this.#running(table).at(-1)
  }

  /** 1 for the best so far. Two squads at the same height share the place. */
  rank(height: number, table: Table): number {
    return 1 + this.board(table).filter((e) => printed(e.height) > printed(height)).length
  }

  add(entry: Omit<Entry, 'at'>): Entry {
    const full = { ...entry, at: this.#clock() }
    void this.#ledger.append(full)
    return full
  }

  wipe(): void {
    this.#wiped.write(this.#clock() + 1)
  }

  get ledger(): Ledger<Entry> {
    return this.#ledger
  }
}
