import { rng } from '../../src/kernel/rng.ts'
import type { Name } from '../../src/sim/cast.ts'
import { CAST, NAMES } from '../../src/sim/cast.ts'
import { Channel, type Script, type Seat } from '../../src/sim/channel.ts'
import { lineId, LINES, textOf } from '../../src/sim/script.ts'
import type { Book } from '../../src/show/book.ts'
import type { Button, Ears } from '../../src/show/booth.ts'
import { Show } from '../../src/show/show.ts'
import { drawBubble, drawWords, FACE } from '../../src/stage/bubble.ts'
import { ART, AT_REST, drawMate, type Pose } from '../../src/stage/cast-art.ts'
import { boil, halftone, INK, PAPER, type Sheet, wobble } from '../../src/stage/ink.ts'
import { Stage } from '../../src/stage/stage.ts'
import { look } from '../../src/wall/sight.ts'
import { Wall } from '../../src/wall/wall.ts'
import { Bot, KEYS, type Manner } from '../bot.ts'
import type { Log } from './booth-shot.ts'
import { KEY, lineOf } from './key.ts'
import { type Arm, drawKeyboard, headline, note } from './props.ts'
import { Pupil, type Step } from './pupil.ts'
import type { Cut, Shot } from './reel.ts'

/** What every shot can borrow. */
export interface Desk {
  readonly lengths: Readonly<Record<string, number>>
  /** Somebody who listens. `when` turns the time of whatever goes on in the shot into the time of the film, and `zero` is what it calls the first moment. */
  ears: (when: (own: number) => number, name: string, zero?: number) => Ears
  readonly book: Book
  /** what live.ts has filmed, if it has */
  readonly live: Log | undefined
}

const FRAME = 1000 / 60
const ease = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

// ------------------------------------------------------------------ a real session

export interface GameOptions {
  people: number
  seed: string
  scene?: 'title' | 'join' | 'check' | 'play' | 'result'
  /** seconds into that scene */
  at?: number
  manner?: Partial<Manner>
  /** every visitor is a little slower than the one before, ms */
  spread?: number
  /** the paper strips of the game itself */
  strips?: boolean
  keyboard?: boolean
  /** one visitor who does these things in this order, instead of `people` who do what people do */
  lesson?: readonly Step[]
}

class Watched extends Show {
  readonly held = new Set<string>()
  override press(button: Button, at: number): void {
    this.held.add(button.id)
    super.press(button, at)
  }
  override release(id: string, at: number): void {
    this.held.delete(id)
    super.release(id, at)
  }
}

/** The game, played by visitors made of code. The rules, the pictures and the sounds are those of the booth. */
export class Game implements Shot {
  readonly #show: Watched
  readonly #stage = new Stage()
  readonly #bots: readonly { start(show: Show, now: number): void; act(show: Show, stage: Stage, now: number): void }[]
  readonly #cut: Cut
  readonly #keyboard: boolean
  readonly #down = new Map<string, number>()
  /** what time it was in the session when the shot began */
  readonly #zero: number
  #now = 0
  #film = 0
  #open = false

  constructor(desk: Desk, cut: Cut, { people, seed, scene = 'play', at = 0, manner = {}, spread = 90, strips = false, keyboard = false, lesson }: GameOptions) {
    const seeds = rng(seed)
    let ears: Ears | undefined
    if (!strips) this.#stage.tell = () => {}
    this.#show = new Watched({
      stage: this.#stage, book: desk.book, lengths: desk.lengths, seed: () => String(seeds.next()),
      ears: {
        hear: (m, channel, who) => this.#open && ears?.hear(m, channel, who),
        cue: (cue, t, height) => this.#open && ears?.cue(cue, t, height),
        silence: (t) => this.#open && ears?.silence(t),
        volume: () => {},
      },
    }, 0)
    this.#cut = cut
    this.#keyboard = keyboard
    this.#bots = lesson ? [new Pupil(lesson)] : KEYS.slice(0, people).map((key, i) => new Bot(key, { lag: 260, ...manner, ...(manner.lag === undefined ? {} : { lag: manner.lag + i * spread }) }, seed))
    let since = 0
    let name = ''
    while (this.#now < 200_000) {
      if (name === scene && this.#now - since >= at * 1000 - 0.01) break
      this.#step()
      if (this.#show.scene.name !== name) {
        name = this.#show.scene.name
        since = this.#now
      }
    }
    this.#zero = this.#now
    ears = desk.ears((own) => cut.outside(own - this.#zero), seed, this.#zero)
    this.#open = true
  }

  #step(): void {
    this.#now += FRAME
    if (this.#now >= 2000 && this.#now < 2000 + FRAME) this.#bots[0]?.start(this.#show, this.#now)
    if (this.#now >= 2000) for (const bot of this.#bots) bot.act(this.#show, this.#stage, this.#now)
    this.#show.tick(this.#now)
    for (const { id } of KEYS) {
      const before = this.#down.get(id) ?? 0
      this.#down.set(id, Math.min(1, Math.max(0, before + (this.#show.held.has(id) ? 0.34 : -0.22))))
    }
  }

  get stage(): Stage {
    return this.#stage
  }

  tick(now: number): void {
    this.#film = now
    while (this.#now - this.#zero + FRAME <= this.#cut.inside(now) + 0.01) this.#step()
  }

  draw(ctx: CanvasRenderingContext2D): void {
    // Standing still is not the same as being a photograph: the ink goes on breathing.
    const still = this.#cut.stops.some(({ at, ms }) => this.#film >= at && this.#film < at + ms)
    const now = this.#now + (still ? (Math.floor(this.#film / 142.857) % 3) * 142.857 : 0)
    this.#show.draw(ctx, now)
    if (!this.#keyboard) return
    const arms = this.#stage.chairs.flatMap((chair, seat): Arm[] => {
      if (!chair?.person) return []
      const key = KEYS.find((k) => k.label === chair.key) ?? (KEYS[0] as Button)
      return [{ id: key.id, label: key.label, colour: ART[chair.who].colour, down: this.#down.get(key.id) ?? 0, here: 1, from: [(seat - 2) * 3, 6.4] }]
    })
    drawKeyboard(ctx, 1292, 812, 36, arms, boil(this.#film))
  }
}

// ------------------------------------------------------------------ the narrator among the others

/** seat by seat, what they are going to say, one line after the other */
export type Says = Readonly<Record<Seat, readonly string[]>>

export interface Act {
  at: number
  do: (studio: Studio, now: number) => void
}

/** The stage of the game with an open microphone, and the button itself in the middle chair. */
export class Studio implements Shot {
  readonly stage = new Stage()
  channel: Channel
  readonly #desk: Desk
  readonly #table: readonly Name[]
  readonly #ears: Ears
  readonly #offset: number
  readonly #acts: Act[]
  /** the small print at the very bottom, and when it comes */
  readonly #credit: { text: string; at: number } | undefined
  #now = 0

  constructor(desk: Desk, cut: Cut, others: readonly [Name, Name, Name, Name], says: Says, acts: readonly Act[], { height = 0, credit }: { height?: number; credit?: { text: string; at: number } } = {}) {
    this.#credit = credit
    this.#desk = desk
    this.#offset = cut.from
    this.#ears = desk.ears((own) => own + cut.from, `studio ${cut.from}`)
    this.#acts = acts.map((a) => ({ ...a, at: a.at - cut.from })).sort((a, b) => a.at - b.at)
    this.#table = [others[0], others[1], KEY, others[2], others[3]]
    this.#table.forEach((who, seat) => this.stage.sit(seat, { who, person: false }))
    this.stage.cards = this.stage.altimeter = false
    this.stage.height = height
    this.channel = this.#open(says)
    for (let i = 0; i < 30; i++) this.stage.step(0.1, 0, this.channel)
  }

  #open(says: Says): Channel {
    const queue = new Map(Object.entries(says).map(([seat, lines]) => [Number(seat), [...lines]]))
    const lines: Script = (who) => {
      const line = queue.get(this.#table.indexOf(who))?.shift() ?? `${who}-hello`
      return { line, ms: this.#desk.lengths[line] ?? 1000 }
    }
    return new Channel(this.#table.map((who) => ({ who, person: true })), [], lines, 'studio', this.#now)
  }

  /** Everybody has something else on their mind now. */
  next(says: Says): void {
    this.channel = this.#open(says)
  }

  tick(now: number): void {
    while (this.#now + this.#offset < now - 0.01) {
      const before = this.#now
      this.#now += FRAME
      for (let act = this.#acts[0]; act && act.at <= this.#now; act = this.#acts[0]) {
        act.do(this, act.at)
        this.#acts.shift()
      }
      for (const m of this.channel.advance(this.#now)) {
        this.stage.handle(m, this.channel)
        this.#ears.hear(m, this.channel, (seat) => this.stage.chairs[seat]?.who)
      }
      this.stage.step((this.#now - before) / 1000, this.#now, this.channel)
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.stage.draw(ctx, this.#now, this.channel)
    if (this.#credit && this.#now >= this.#credit.at) note(ctx, this.#credit.text, 960, 1052)
  }
}

// ------------------------------------------------------------------ eight portraits

export const DIM: Partial<Record<Name, string>> = { dash: '#2257f0', also: '#f2465a', um: '#5a4be0', sorry: '#1f3bb8', lag: '#ffcf0f', tank: '#d63fa6', hush: '#ff9d0a', essay: '#19c0a2' }
const sheets = new Map<string, Sheet>()
const dots = (colour: string): Sheet => {
  let s = sheets.get(colour)
  if (!s) sheets.set(colour, (s = halftone(1100, 30, colour, 1.02)))
  return s
}

interface Portrait {
  who: Name
  at: number
  line: string
  ms: number
}

/** One after the other, as large as the screen, each with one line and one habit. */
export class Portraits implements Shot {
  readonly #each: Portrait[]
  #now = 0
  readonly #from: number

  constructor(desk: Desk, cut: Cut, order: readonly (readonly [Name, number])[], beat: number) {
    this.#from = cut.from
    const ears = desk.ears((own) => own + cut.from, 'portraits')
    this.#each = order.map(([who, i], n) => {
      const line = lineId(who, false, i)
      return { who, at: n * beat, line, ms: desk.lengths[line] ?? 900 }
    })
    const channel = new Channel([{ who: 'um', person: true }, { who: 'um', person: true }], [], () => ({ line: 'um-hello', ms: 1 }), 'x', 0)
    for (const { who, at, line, ms } of this.#each) {
      const call = { id: 0, seat: 2, wave: 0, urgent: false, line, ms, dealtAt: 0, dueAt: 0 }
      ears.hear({ kind: 'talk', at: at + 130, seat: 2, call }, channel, (seat) => (seat === 2 ? who : undefined))
    }
  }

  tick(now: number): void {
    this.#now = now - this.#from
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const t = this.#now
    const one = this.#each.findLast((e) => t >= e.at) ?? (this.#each[0] as Portrait)
    const since = t - one.at
    const take = boil(t)
    const ground = DIM[one.who] as string
    ctx.fillStyle = ground
    ctx.fillRect(0, 0, 1920, 1080)
    ctx.save()
    ctx.globalAlpha = 0.5
    ctx.drawImage(dots(INK).canvas, 0, 60, 1200, 1020)
    ctx.restore()
    const inn = ease(since / 150)
    const speaking = since > 130 && since < 130 + one.ms
    const pose: Pose = { ...AT_REST, open: speaking ? 0.45 + 0.5 * Math.abs(wobble(t / 74, 3)) : 0, look: [-0.5, -0.1], mouth: 'smile', lid: speaking ? -0.8 : 0, hop: 18 * Math.max(0, 1 - since / 260), swell: Math.max(0, 1 - since / 200) }
    const art = ART[one.who]
    const size = Math.min(2.15, 690 / ((art.height + 60) * art.scale))
    ctx.save()
    ctx.translate(1330 + 260 * (1 - inn), 1080)
    const [mx, my] = drawMate(ctx, one.who, pose, 7, take, size)
    ctx.restore()
    if (speaking) {
      const text = textOf(one.line)
      const said = Math.min(1, (since - 130) / one.ms)
      const box = { left: 420, right: 1060, top: 560, bottom: 830 }
      drawBubble(ctx, { ...box, tail: [1330 + mx - 70, 1080 + my], tailOut: 300, weight: 13 }, 5, take)
      drawWords(ctx, { text, said, max: 104 }, (box.left + box.right) / 2, (box.top + box.bottom) / 2, 520, 180, 3, take)
    }
    headline(ctx, one.who.toUpperCase(), 110 - 300 * (1 - inn), 190, 250, { align: 'left', tilt: -0.02 })
    ctx.font = `92px ${FACE}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 26
    ctx.strokeStyle = INK
    ctx.strokeText(CAST[one.who].sign, 124, 392)
    ctx.fillStyle = PAPER
    ctx.fillText(CAST[one.who].sign, 124, 392)
  }
}

export const EIGHT = NAMES
export const linesOf = (who: Name): readonly string[] => LINES[who].plain

// ------------------------------------------------------------------ five hands

/** The keyboard as large as the screen, and one hand after the other. */
export class Hands implements Shot {
  readonly #from: number
  readonly #at: number[]
  readonly #who: readonly Name[]
  #now = 0

  constructor(desk: Desk, cut: Cut, who: readonly Name[], at: readonly number[]) {
    this.#from = cut.from
    this.#who = who
    this.#at = [...at]
    const ears = desk.ears((own) => own + cut.from, 'hands')
    for (const t of at) ears.cue('sit', t + 90)
  }

  tick(now: number): void {
    this.#now = now - this.#from
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const take = boil(this.#now)
    ctx.fillStyle = '#2257f0'
    ctx.fillRect(0, 0, 1920, 1080)
    ctx.save()
    ctx.globalAlpha = 0.9
    ctx.drawImage(dots('#1a35a8').canvas, 0, 0, 1920, 1080)
    ctx.restore()
    const order = ['key:KeyQ', 'key:KeyA', 'key:Space', 'key:KeyP', 'key:Enter']
    const shake = Math.max(0, ...this.#at.map((t) => (this.#now > t + 90 ? 1 - (this.#now - t - 90) / 160 : 0)))
    const arms = order.map((id, i): Arm => {
      const t = this.#now - (this.#at[i] ?? 0)
      const key = KEYS.find((k) => k.id === id) as Button
      return { id, label: key.label, colour: ART[this.#who[i] as Name].colour, here: ease(t / 110), down: t > 90 ? 1 : 0, from: [(i - 2) * 4.4, 7.2] }
    })
    ctx.save()
    ctx.translate(960, 500)
    ctx.rotate(-0.02)
    ctx.translate(-960 + 9 * shake * wobble(this.#now / 17, 1), -500 + 12 * shake * wobble(this.#now / 19, 2))
    drawKeyboard(ctx, 225, 205, 98, arms, take)
    ctx.restore()
  }
}

// ------------------------------------------------------------------ the second screen

/** The wall, fed by a session the way the booth feeds it: with key presses. */
export class Behind implements Shot {
  readonly #wall: Wall
  readonly #show: Show
  readonly #stage = new Stage()
  readonly #bots: Bot[]
  readonly #book: Book
  readonly #offset: number
  #scene
  #sent = 0
  #now = 0

  constructor(desk: Desk, cut: Cut, empty: Book, { people, seed, after, at }: { people: number; seed: string; after?: number; at?: number }) {
    const r = rng(seed)
    this.#book = desk.book
    this.#wall = new Wall(desk.lengths, empty, r)
    this.#show = new Show({ stage: this.#stage, book: desk.book, lengths: desk.lengths, seed: () => String(r.next()), ears: { hear() {}, cue() {}, silence() {}, volume() {} } }, 0)
    this.#scene = this.#show.scene
    this.#wall.live(true)
    this.#wall.state(look(desk.book, this.#scene, 0, this.#stage.chairs))
    this.#bots = KEYS.slice(0, people).map((key, i) => new Bot(key, { lag: 260 + i * 110, rude: 0.35, stubborn: [300, 1500] }))
    const want = after === undefined ? 'play' : 'result'
    while (this.#scene.name !== want) this.#step()
    for (const from = this.#now; this.#now < from + 1000 * (after ?? at ?? 0);) this.#step()
    this.#offset = cut.from - this.#now
  }

  #step(): void {
    this.#now += FRAME
    if (this.#now >= 2000 && this.#now < 2000 + FRAME) this.#bots[0]?.start(this.#show, this.#now)
    if (this.#now >= 2000) for (const bot of this.#bots) bot.act(this.#show, this.#stage, this.#now)
    this.#show.tick(this.#now)
    if (this.#show.scene !== this.#scene) {
      this.#scene = this.#show.scene
      this.#sent = 0
      this.#wall.state(structuredClone(look(this.#book, this.#scene, this.#now, this.#stage.chairs)))
    } else if (this.#scene.live) {
      const { from, take } = this.#scene.live
      this.#wall.event([Math.round(this.#now) - from, take.presses.slice(this.#sent)])
      this.#sent = take.presses.length
    }
    this.#wall.tick(this.#now)
  }

  tick(now: number): void {
    while (this.#now + this.#offset < now - 0.01) this.#step()
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.#wall.draw(ctx)
  }
}

export { lineOf }
