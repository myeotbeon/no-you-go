import type { WallHandlers } from '../kernel/link.ts'
import type { Rng } from '../kernel/rng.ts'
import { type Book, type Table, tableOf } from '../show/book.ts'
import { Print } from '../stage/cel.ts'
import { boil } from '../stage/ink.ts'
import { drawAside } from '../stage/results.ts'
import { type Act, IdleAct, type Lengths, LiveAct, PHOTO_FOR, ReplayAct, ResultAct } from './acts.ts'
import { caption, drawFrame, drawPage, RULES, SCREEN, type Souvenir } from './page.ts'
import type { Beat, Highlight, Sight } from './sight.ts'

const NOTHING: Sight = { scene: 'title', boards: [[], [], []], lasts: [null, null, null], newest: null, squads: 0, people: 0, unheard: 0, lost: [], highlights: [], live: null, results: null, keepsake: null, chairs: [] }
const PAPERS_FOR = 7000
const BOARD_FOR = 9000
const IDLE_FOR = 9000
/** First everybody wants to know where they are on the board. */
const SOUVENIR_AFTER = 6000

/**
 * The second screen: for everybody who cannot see past the backs of the five who are playing.
 * It decides for itself what is worth looking at, and it never waits for the stage.
 */
export class Wall implements WallHandlers<Sight, Beat> {
  readonly #lengths: Lengths
  readonly #book: Book
  readonly #rng: Rng
  #sight = NOTHING
  #act: Act
  /** what is happening at the table while the wall is still busy with what has just happened there */
  #waiting: LiveAct | null = null
  /** the last squad, and the table they were sitting at */
  #table: ResultAct['table'] | null = null
  /** What the last squad can take home. With a queue behind them the stage has forgotten them in no time, so it hangs here. */
  #souvenir: (Souvenir & { from: number; until: number }) | null = null
  /** squads whose moment has been shown to them */
  #shown = 0
  #turn = 0
  /** which of the things nobody heard are lying on top */
  #papers = 0
  #papersAt = 0
  /** whose board is up: people alone, twos and threes, or fours and fives */
  #board: Table = 0
  #boardAt = 0
  #now = 0
  #stage = false
  /** the page, three times, because the ink never holds still */
  readonly #sheets = [0, 1, 2].map(() => new Print(1920, 1080, true))

  /** @param book an empty one, for the show that nobody plays */
  constructor(lengths: Lengths, book: Book, r: Rng) {
    this.#lengths = lengths
    this.#book = book
    this.#rng = r
    this.#act = this.#idle()
  }

  get act(): Act {
    return this.#act
  }

  // ---------------------------------------------------------------- what the stage says

  state(sight: Sight): void {
    // The first look at a day that is already going on: nobody is waiting for their moment.
    if (this.#sight === NOTHING && sight.newest) this.#shown = sight.newest.at
    const before = this.#sight
    this.#sight = sight
    const board = sight.live?.table ?? (sight.newest && sight.newest.at !== before.newest?.at ? tableOf(sight.newest.people) : undefined)
    if (board !== undefined) {
      this.#board = board
      this.#boardAt = this.#now
    }
    const code = sight.keepsake?.code
    if (code && sight.newest && sight.newest.at !== before.newest?.at) {
      const from = this.#now + SOUVENIR_AFTER
      this.#souvenir = { name: sight.newest.name, code, from, until: from + PHOTO_FOR }
    }
    this.#waiting = null
    if (sight.live) {
      const { table } = sight.live
      const live = new LiveAct(sight.live, sight.chairs, { record: sight.boards[table][0]?.height ?? 0, last: sight.lasts[table]?.height ?? 0 }, this.#lengths)
      if (this.#act.told) this.#act = live
      else this.#waiting = live
    } else if (this.#act instanceof LiveAct) {
      if (sight.results) this.#act.finish(sight.chairs)
      else this.#act = this.#idle()
    } else if (this.#act instanceof IdleAct || (this.#act instanceof ResultAct && this.#act.photo && (sight.scene === 'join' || sight.scene === 'check'))) this.#act = this.#idle(this.#act)
  }

  event([t, presses]: Beat): void {
    const live = this.#waiting ?? this.#act
    if (live instanceof LiveAct) live.hear(t, presses)
  }

  live(live: boolean): void {
    this.#stage = live
    if (live) return
    this.#waiting = null
    if (this.#act instanceof LiveAct) this.#act = this.#idle()
  }

  // ---------------------------------------------------------------- what comes next

  /** @param now what is on; if it is the right thing already, it stays */
  #idle(now?: Act): IdleAct {
    const title = this.#sight.scene === 'join' ? 'Room for more. One key each!' : this.#sight.scene === 'check' ? 'Somebody has sat down' : 'The table is free'
    return now instanceof IdleAct && now.title === title ? now : new IdleAct(title, this.#book, () => String(this.#rng.next()), this.#lengths, IDLE_FOR)
  }

  /** First how high they got, then how it sounded, slowly, and then once more how high they got. */
  #next(): Act {
    const { highlights, keepsake, newest, results, scene } = this.#sight
    if (this.#act instanceof LiveAct && results) {
      this.#table = this.#act.table
      return new ResultAct(results, this.#table)
    }
    const mine = highlights.find((h) => h.at === newest?.at)
    if (mine && this.#shown < mine.at) {
      this.#shown = mine.at
      return new ReplayAct(mine, true, this.#lengths)
    }
    const { live } = this.#sight
    if (this.#waiting && live) {
      const act = this.#waiting
      this.#waiting = null
      return act
    }
    if (results && this.#table && !(this.#act instanceof ResultAct && this.#act.photo)) return new ResultAct(results, this.#table, keepsake)
    const busy = scene === 'join' || scene === 'check'
    if (busy || highlights.length === 0 || !(this.#act instanceof IdleAct)) return this.#idle()
    return new ReplayAct(highlights[this.#turn++ % highlights.length] as Highlight, false, this.#lengths)
  }

  tick(now: number): void {
    const dt = Math.min(100, Math.max(0, now - this.#now))
    this.#now = now
    if (this.#act.over || (this.#waiting && this.#act.told)) this.#act = this.#next()
    this.#act.tick(dt)
    if (now - this.#papersAt > PAPERS_FOR) {
      this.#papersAt = now
      this.#papers += 3
    }
    // As long as it is about somebody who is standing here, the board they are on stays up.
    if (!(this.#act instanceof IdleAct)) this.#boardAt = now
    if (now - this.#boardAt > BOARD_FOR) {
      this.#boardAt = now
      const { boards } = this.#sight
      this.#board = ([1, 2, 3].map((i) => ((this.#board + i) % 3) as Table).find((table) => boards[table].length > 0) ?? 0)
    }
  }

  // ---------------------------------------------------------------- and what it looks like

  draw(ctx: CanvasRenderingContext2D): void {
    const take = boil(this.#now)
    ctx.drawImage(this.#sheet(take), 0, 0)
    ctx.save()
    ctx.beginPath()
    ctx.rect(SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h)
    ctx.clip()
    ctx.translate(SCREEN.x, SCREEN.y)
    ctx.scale(SCREEN.w / 1920, SCREEN.h / 1080)
    this.#act.draw(ctx)
    ctx.restore()
    drawFrame(ctx, SCREEN, 630, take)
    caption(ctx, this.#act.title, SCREEN.x - 12, SCREEN.y - 12, 'left', 38, take)
    // Lower down when it is over: what the signs on the desk say about everybody has to be in the picture.
    caption(ctx, this.#act.note, SCREEN.x + SCREEN.w + 12, SCREEN.y + SCREEN.h - (this.#act instanceof ResultAct ? 30 : 60), 'right', 44, take)
    if (!this.#stage) drawAside(ctx, 'waiting for the stage window', '#75674c')
  }

  /** As long as they may still be standing here, looking for their telephone. */
  get leaving(): Souvenir | null {
    const s = this.#souvenir
    return s && this.#now > s.from && (this.#now < s.until || (this.#act instanceof ResultAct && this.#act.photo !== null)) ? s : null
  }

  /** The page is only printed again when something on it has changed. */
  #sheet(take: number): OffscreenCanvas {
    const { lost, unheard } = this.#sight
    const live = this.#act instanceof LiveAct && this.#sight.live !== null ? this.#act : null
    // Once it is over, the stage has added them up itself.
    const count = unheard + (live?.lost ?? 0)
    // Up to the very last moment that is the rule.
    const { leaving } = this
    const rule = live?.together ? 'All of them at once. On purpose!' : live || leaving ? RULES[2] : ''
    const last = this.#sight.lasts[this.#board]
    // Hardly anybody beats the best of the day. Every other squad beats the one before it.
    const chase = this.#act instanceof IdleAct && this.#now - this.#boardAt > BOARD_FOR / 2 && last !== null && last.at !== this.#sight.boards[this.#board][0]?.at
    const from = lost.length > 0 ? this.#papers % lost.length : 0
    const papers = lost.length > 0 ? Array.from({ length: Math.min(3, lost.length) }, (_, i) => lost[(from + i) % lost.length] as Sight['lost'][number]) : []
    const print = `${this.#sight.newest?.at} ${this.#sight.boards.map((rows) => rows[0]?.at)} ${this.#board} ${chase} ${rule} ${count} ${from} ${leaving?.name}`
    return (this.#sheets[take] as Print).of(print, (pen) => drawPage(pen, this.#sight, this.#board, chase, { count, papers: papers.map(({ who, line }) => ({ text: line, sign: who.toUpperCase() })), rule }, leaving, take))
  }
}
