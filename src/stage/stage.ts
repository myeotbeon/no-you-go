import type { Call, Channel, Moment, Seat } from '../sim/channel.ts'
import { CAST, type Name } from '../sim/cast.ts'
import type { Verdict } from '../sim/report.ts'
import { textOf } from '../sim/script.ts'
import { type BubbleLook, drawBall, drawBubble, drawImpact, drawWords, FACE, outline, RED, type Span } from './bubble.ts'
import { ART, drawMate, frameOf, type Pose } from './cast-art.ts'
import { Cel, Print } from './cel.ts'
import { boil, brush, circle, curve, fill, INK, PAPER, type Pt, trace, wobble } from './ink.ts'
import { type Checking, prompt } from './prompt.ts'
import { drawSky, skyAt } from './sky.ts'

export type Tone = 'plain' | 'bad' | 'good'

export interface Chair {
  who: Name
  person: boolean
  /** what is printed on the key this person holds */
  key?: string
  /** a person who has not touched anything for a while */
  away?: boolean
  /** ...or whose key has been down all that time */
  leans?: boolean
}

export const W = 1920
export const H = 1080
export const TABLE = 706
const PLANK = 58
export const SEAT_X = [250, 585, 920, 1255, 1590] as const
/** Somebody with this on their desk sign has a finger on the glass, and no key. */
export const onGlass = (key: string | undefined): boolean => /^P\d$/.test(key ?? '')
const LEFT = 78
const RIGHT = 1762
/** The bubbles end here: to the right of it are the nine clouds. */
const EDGE = 1772

/** Something that overshoots a little on the way, like everything drawn by hand. */
class Spring {
  value: number
  v = 0
  readonly #k: number
  readonly #d: number
  constructor(x = 0, k = 420, d = 26) {
    this.value = x
    this.#k = k
    this.#d = d
  }
  to(target: number, dt: number): number {
    // Small steps: a slow frame must not turn a spring into an explosion.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) {
      const h = Math.min(0.008, left)
      this.v += ((target - this.value) * this.#k - this.v * this.#d) * h
      this.value += this.v * h
    }
    return this.value
  }
}

interface Body {
  open: Spring
  swell: Spring
  lean: Spring
  hop: Spring
  lid: Spring
  lookX: Spring
  lookY: Spring
  cheer: Spring
  brow: Spring
  mood: Pose['mouth']
  moodUntil: number
  blinkAt: number
  inhaling: boolean
  /** what they were saying when they let go */
  echo: { call: Call; said: number; at: number } | null
  left: Spring
  right: Spring
  top: Spring
  bottom: Spring
  crushL: Spring
  crushR: Spring
  card: Spring
  /** 0 under the table, 1 in the chair */
  seated: Spring
  /** whose drawing is on the table, and where its voice comes out */
  face: Name | null
  voice: Pt
  /** the shape the bubble had in the last frame, and the point its tail was pointing at */
  shape: string
  aim: Pt
  /** which of the torn edges it had */
  tear: number
  /** when there was one in the picture */
  seen: number
  /** the words that have torn the ones in it */
  noise: string | undefined
  /** when they were last heard in the last chord */
  sang: number
}

interface Strip {
  text: string
  tone: Tone
  at: number
  until: number
  from: number
}

interface Flyer {
  text: string
  from: Span
  slot: number
  bornAt: number
  urgent: boolean
  seed: number
}

interface Ball {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  turn: number
  spin: number
  seed: number
  bornAt: number
}

interface Puff {
  x: number
  y: number
  seed: number
  landed: Spring
  text: string
  urgent: boolean
  /** what somebody said, printed once */
  print: Print
  /** the same thing, further away */
  faded: Print
}

/** A bubble is either pushed against something or it is whole. Nearly whole looks like a printing error. */
const hurt = (x: number): number => (x > 0.35 ? Math.min(1.25, x) : 0)

/** So long does a bubble hang there when its owner has let go, ms, and so long does it take to shrink. Without that, a key that is hammered makes something large and white flash, in front of a whole crowd. */
const LINGERS = 220
const SHRINKS = 140
/** The card is back a little earlier, behind it: there is never a hole between the two. */
const VEILED = 120
/** Nobody can take in a strip that is up for less than this, ms. And one that keeps changing its colour flashes. */
const GLIMPSE = 500
/** How much of it is left. */
const lasts = (at: number, now: number): number => Math.min(1, Math.max(0, 1 - (now - at - LINGERS) / SHRINKS))
const remains = ({ echo }: Body, now: number): number => (echo ? lasts(echo.at, now) : 0)

const to = (x: number, step: number): number => Math.round(x / step) * step

const newBody = (x: number, i: number): Body => ({
  open: new Spring(0, 900, 42), swell: new Spring(0, 160, 20), lean: new Spring(0, 160, 16), hop: new Spring(0, 520, 20), lid: new Spring(0, 900, 60),
  lookX: new Spring(0, 260, 30), lookY: new Spring(0, 260, 30), cheer: new Spring(0, 260, 17), brow: new Spring(0, 260, 28),
  mood: 'flat', moodUntil: 0, blinkAt: 900 + i * 730, inhaling: false, echo: null,
  left: new Spring(x - 120, 520, 34), right: new Spring(x + 120, 520, 34), top: new Spring(200, 520, 40), bottom: new Spring(320, 520, 40),
  crushL: new Spring(0, 700, 30), crushR: new Spring(0, 700, 30), card: new Spring(0, 480, 27),
  seated: new Spring(0, 210, 15),
  face: null, voice: [0, -200], shape: '', aim: [x, 0], tear: 0, seen: -Infinity, noise: undefined, sang: -Infinity,
})

/** The room for a desk sign: the next one is 335 pixels away. */
const SIGN = 318

/** Where the n-th thing that was heard comes to rest: a cloud that grows from the middle. */
const SLOTS: readonly Pt[] = Array.from({ length: 6 }, (_, row) => Array.from({ length: 11 - (row % 2) }, (_, i): [number, number, number] => {
  const x = 920 + (i - (10 - (row % 2)) / 2) * 158 + 22 * wobble(i * 1.9, row + 3)
  const y = TABLE + PLANK + 74 + row * 52 + 10 * wobble(i * 2.7, row + 9)
  return [x, y, Math.hypot((x - 920) / 800, row * 0.27)]
})).flat().sort((a, b) => a[2] - b[2]).map(([x, y]) => [x, y] as const)

/** There is one picture in a window, however many stages take turns in it: on the wall every repeat has a stage of its own. */
const easel = {
  owner: null as Stage | null,
  figures: SEAT_X.map(() => new Cel()),
  bubbles: SEAT_X.map(() => new Cel()),
  invitation: new Cel(),
  altimeter: new Cel(),
  crowd: new Cel(),
}

export class Stage {
  /** who sits where; an empty chair is the invitation */
  readonly chairs: (Chair | null)[] = [null, null, null, null, null]
  /** the two halves of the title take the whole width */
  title = false
  /** show what everybody has on the tip of their tongue */
  cards = true
  /** how far the table has moved down to make room above it, in pixels */
  room = 0
  /** calls nobody heard, in the order they were lost */
  readonly lost: Call[] = []
  heard = 0
  /** hold the sky at this height, whatever the channel says */
  height: number | null = null
  altimeter = true
  /** the height a squad has to beat today, and the one that the last squad got */
  record = 0
  last = 0
  /** a mic check */
  checking: Checking = null
  /** there are no keys here, only the glass */
  touch = false
  /** the last chord: since when each of them has been in it. There is none before the ninth cloud is over */
  chorus: (number | null)[] | null = null
  /** what the desk signs say when it is over, and the one everybody has turned to */
  readonly verdicts: (Verdict | null)[] = [null, null, null, null, null]
  stare: Seat | null = null
  readonly #bodies: Body[]
  readonly #x: readonly number[]
  #flyers: Flyer[] = []
  #balls: Ball[] = []
  #pile: Puff[] = []
  #height = new Spring(0, 22, 9)
  #table = new Spring(0, 260, 13)
  #room = new Spring(0, 60, 14)
  #banner: Strip | null = null
  /** the one that has to wait until somebody can have seen the one that is up */
  #next: Strip | null = null
  #shake = 0
  #punch: { x: number; at: number } | null = null
  /** over: when it ended, if that was before its time */
  #wave: { index: number; from: number; endsAt: number; over?: number } = { index: 0, from: 0, endsAt: 0 }
  #speaker: Seat | null = null
  #said: { text: string; at: number; tone: 'good' | 'bad' } | null = null
  #cheerUntil = 0
  /** the one bubble that all of them share, and since when it has been there */
  readonly #shout = { left: new Spring(0, 200, 19), right: new Spring(0, 200, 19), bottom: new Spring(0, 200, 24), from: 0 }
  /** when the last chord was over */
  #landedAt = -Infinity
  #frame = 0

  constructor() {
    this.#x = SEAT_X
    this.#bodies = SEAT_X.map((x, i) => newBody(x, i))
  }

  /** Puts somebody in a chair, or nobody. New faces come up from under the table. */
  sit(seat: Seat, chair: Chair | null): void {
    if (this.chairs[seat]?.who !== chair?.who) {
      const b = this.#body(seat)
      b.seated.value = b.seated.v = 0
      b.face = b.echo = null
      b.seen = -Infinity
    }
    this.chairs[seat] = chair
  }

  /** Back to the ground, with nothing said yet. */
  clear(): void {
    this.lost.length = 0
    this.heard = 0
    this.#flyers = []
    this.#pile = []
    this.#balls = []
    this.#said = null
    this.#speaker = null
    this.#cheerUntil = 0
    this.#wave = { index: 0, from: 0, endsAt: 0 }
    this.verdicts.fill(null)
    this.stare = this.chorus = null
    for (const b of this.#bodies) {
      b.echo = null
      b.sang = -Infinity
    }
  }

  /** Somebody comes in on the last chord, or drops out of it. */
  sing(seat: Seat, since: number | null): void {
    if (!this.chorus) return
    if (since !== null) {
      if (this.#choir(since).length === 0) {
        const x = this.#x[seat] as number
        const { left, right, bottom } = this.#shout
        left.value = x - 120
        right.value = x + 120
        bottom.value = this.#headY(seat) - 12
        this.#shout.from = since
      }
      // Whoever only taps has never quite stopped, and the table does not jump again.
      if (lasts(this.#body(seat).sang, since) === 0) {
        this.#body(seat).hop.v += 420
        this.#table.v -= 230
      }
      this.#body(seat).sang = since
    }
    this.chorus[seat] = since
  }

  /** ...and that was it. */
  land(now: number): void {
    this.#landedAt = now
    this.#table.v += 420
    this.#shake = 0.5
    for (const seat of this.chairs.keys()) this.#feel(seat, 'smile', now + 1500)
  }

  /** Everybody who is in the last chord, or was a moment ago. */
  #choir(now: number): Seat[] {
    return this.#bodies.flatMap(({ sang }, seat) => (lasts(sang, now) > 0 ? [seat] : []))
  }

  /** A strip of paper across the bottom, for the one thing somebody needs to know right now. */
  tell(text: string, now: number, ms = 2600, tone: Tone = 'plain'): void {
    const old = this.telling(now) ? this.#banner : null
    this.#next = null
    if (old?.text === text) {
      old.until = now + ms
      return
    }
    // One that takes the place of another is only given a nudge. Otherwise a table full of drummers makes the strip blink.
    const strip = { text, tone, at: now, until: now + ms, from: old ? 0.94 : 0.55 }
    if (old && now < old.at + GLIMPSE) this.#next = strip
    else this.#banner = strip
  }

  hush(): void {
    this.#banner = this.#next = null
  }

  telling(now: number): boolean {
    return this.#banner !== null && now < this.#banner.until
  }

  /** What it said last. */
  get told(): string {
    return this.#banner?.text ?? ''
  }

  /** The bar along the edge of the table runs from `from` to `until`. */
  clock(from: number, until: number): void {
    this.#wave = { index: 0, from, endsAt: until }
  }

  cheer(until: number): void {
    this.#cheerUntil = until
  }

  handle(m: Moment, channel: Channel): void {
    switch (m.kind) {
      case 'wave':
        this.#wave = { index: m.wave, from: m.at, endsAt: m.endsAt }
        return
      case 'deal':
        this.#body(m.call.seat).hop.v += 260
        return
      case 'inhale':
        this.#body(m.seat).inhaling = true
        return
      case 'swallow':
        this.#body(m.seat).inhaling = false
        this.#feel(m.seat, 'wavy', m.at + 700)
        return
      case 'talk': {
        const b = this.#body(m.seat)
        b.inhaling = false
        b.moodUntil = 0
        this.#speaker = m.seat
        b.echo = null
        // It has not gone yet, so they are still talking. A new scene does not blow it up again, either.
        if (m.at - b.seen < 100) return
        b.hop.v += 420
        const span = this.#spanOf(m.seat, channel)
        const x = this.#x[m.seat] as number
        // It grows where its tail is going to be, not across the eyes.
        b.left.value = b.right.value = Math.max(span.left, x - 168)
        b.top.value = b.bottom.value = span.bottom
        return
      }
      case 'cross': {
        const sorted = [...m.seats].sort((p, q) => p - q)
        const last = m.seats.at(-1) as Seat
        const i = sorted.indexOf(last)
        const other = sorted[i > 0 ? i - 1 : i + 1] as Seat
        // One blow is enough for a table that keeps hammering.
        if (m.at - (this.#punch?.at ?? -Infinity) > 400) this.#shake = 1
        this.#punch = { x: ((this.#x[last] as number) + (this.#x[other] as number)) / 2, at: m.at }
        for (const seat of m.seats) {
          this.#body(seat).crushL.v += 9
          this.#body(seat).crushR.v += 9
        }
        return
      }
      case 'clear':
        this.#speaker = m.seat
        return
      case 'stop':
        this.#body(m.seat).echo = m
        this.#feel(m.seat, m.over ? 'wavy' : 'flat', m.at + 900)
        return
      case 'afterYou':
        for (const seat of m.seats) this.#feel(seat, 'grit', m.at + 1300)
        return
      case 'heard': {
        const b = this.#body(m.seat)
        this.#feel(m.seat, 'smile', m.at + 800)
        this.heard++
        this.#flyers.push({ text: textOf(m.call.line), from: { left: b.left.value, right: b.right.value, top: b.top.value, bottom: b.bottom.value }, slot: this.#pile.length + this.#flyers.length, bornAt: m.at, urgent: m.call.urgent, seed: m.call.id })
        return
      }
      case 'lost': {
        this.lost.push(m.call)
        this.#body(m.seat).echo = null
        const x = this.#x[m.seat] as number
        this.#balls.push({ x, y: this.#cardY(m.seat), vx: 90 * wobble(m.call.id * 1.7, 3), vy: -420, r: m.call.urgent ? 50 : 38, turn: 0, spin: 5 * wobble(m.call.id * 2.3, 5), seed: m.call.id, bornAt: m.at })
        this.#feel(m.seat, 'grit', m.at + 900)
        if (m.call.urgent) {
          this.#table.v += 260
          this.#shake = Math.max(this.#shake, 0.7)
        }
        return
      }
      case 'muted':
        this.#feel(m.seat, 'grit', m.until)
        return
      case 'waveEnd':
        this.#speaker = null
        this.#wave.over = m.at
        if (m.lift > 0.999) {
          this.#said = { text: 'All heard!', at: m.at, tone: 'good' }
          this.#cheerUntil = m.at + 850
        } else {
          const n = m.of - m.heard
          this.#said = { text: n === 1 ? 'One lost.' : `${n} lost.`, at: m.at, tone: 'bad' }
        }
        return
      case 'end':
        this.#wave = { index: 0, from: 0, endsAt: 0 }
        if (m.height > 8.999) this.#cheerUntil = m.at + 8000
        return
      default:
        return m satisfies never
    }
  }

  #body(seat: Seat): Body {
    return this.#bodies[seat] as Body
  }

  #feel(seat: Seat, mood: Pose['mouth'], until: number): void {
    const b = this.#body(seat)
    b.mood = mood
    b.moodUntil = until
  }

  #headY(seat: Seat): number {
    const chair = this.chairs[seat]
    if (!chair) return TABLE - 300
    const art = ART[chair.who]
    return TABLE - (art.rise * 0.9 - art.band * 1.04) * art.scale
  }

  #cardY(seat: Seat): number {
    return Math.max(84, this.#headY(seat) - 58)
  }

  /** The room a voice takes: its own corner of the sky, or everything up to the next voice. */
  #spanOf(seat: Seat, channel: Channel): Span & { crushL: boolean; crushR: boolean } {
    const x = this.#x[seat] as number
    const text = textOf(channel.hand(seat)[0]?.line ?? '')
    const half = Math.min(228, 150 + text.length * 7)
    const talkers = channel.talkers
    const bottom = Math.min(430, Math.max(262, this.#headY(seat) - 12))
    if (this.title) return seat < 2 ? { left: 40, right: 838, top: 34, bottom: 352, crushL: false, crushR: true } : { left: 838, right: EDGE, top: 34, bottom: 352, crushL: true, crushR: false }
    if (talkers.length < 2 || !talkers.includes(seat)) {
      const cx = Math.max(half + 34, Math.min(EDGE - half, x))
      return { left: cx - half, right: cx + half, top: bottom - 212, bottom, crushL: false, crushR: false }
    }
    const i = talkers.indexOf(seat)
    const before = talkers[i - 1]
    const after = talkers[i + 1]
    const mid = (a: Seat, b: Seat): number => ((this.#x[a] as number) + (this.#x[b] as number)) / 2
    const left = before === undefined ? Math.max(24, x - Math.max(half, 235)) : mid(before, seat)
    const right = after === undefined ? Math.min(EDGE, x + Math.max(half, 235)) : mid(seat, after)
    return { left, right, top: 44, bottom: 300, crushL: before !== undefined, crushR: after !== undefined }
  }

  step(dt: number, now: number, channel: Channel): void {
    if (this.#next && this.#banner && now >= this.#banner.at + GLIMPSE) {
      // Its time begins when it can be seen.
      this.#banner = { ...this.#next, at: now, until: now + this.#next.until - this.#next.at }
      this.#next = null
    }
    const talkers = channel.talkers
    this.chairs.forEach((chair, seat) => {
      const b = this.#body(seat)
      const x = this.#x[seat] as number
      b.seated.to(chair ? 1 : 0, dt)
      const talking = channel.talking(seat)
      const crossed = talking && talkers.length > 1
      const singing = this.chorus?.[seat] != null
      if (singing) b.sang = now
      const flap = singing ? 0.88 + 0.1 * wobble(now / 130, seat * 7 + 1) : talking ? 0.42 + 0.5 * Math.abs(wobble(now / 74, seat * 7 + 1)) + (crossed ? 0.12 : 0) : b.echo && now < b.echo.at + LINGERS ? 0.08 : 0
      b.open.to(flap, dt)
      b.swell.to(b.inhaling ? 1 : 0, dt)
      b.hop.to(0, dt)
      if (b.echo && remains(b, now) === 0) b.echo = null
      const veiled = b.echo !== null && now < b.echo.at + VEILED
      b.card.to(this.cards && chair && channel.hand(seat).length > 0 && !talking && !veiled ? 1 : 0, dt)
      const span = this.#spanOf(seat, channel)
      if (talking) {
        b.left.to(span.left, dt)
        b.right.to(span.right, dt)
        b.top.to(span.top, dt)
        b.bottom.to(span.bottom, dt)
      }
      if (!b.echo) {
        b.crushL.to(talking && span.crushL ? 1 : 0, dt)
        b.crushR.to(talking && span.crushR ? 1 : 0, dt)
      }
      // Everybody looks at whoever is talking. If two are talking, at anything else.
      const target = talkers.length === 1 ? talkers[0] : undefined
      const breath = this.#bodies.findIndex((o, i) => i !== seat && o.inhaling)
      let gx = 0.55 * wobble(now / 1400, seat * 3 + 2)
      let gy = 0.25 * wobble(now / 1700, seat * 5 + 4)
      if (target !== undefined && target !== seat) {
        gx = Math.max(-1, Math.min(1, ((this.#x[target] as number) - x) / 420))
        gy = -0.15
      } else if (talkers.length > 1 && !talking) {
        gx = seat % 2 ? 0.95 : -0.95
        gy = -0.75
      } else if (this.stare !== null) {
        gx = seat === this.stare ? 0 : Math.sign(this.stare - seat) * 0.95
        gy = seat === this.stare ? -0.6 : 0.1
      } else if (talkers.length === 0 && breath >= 0) gx = Math.sign((this.#x[breath] as number) - x) * 0.8
      b.lookX.to(gx, dt)
      b.lookY.to(gy, dt)
      if (now > b.blinkAt + 130) b.blinkAt = now + 1500 + 2600 * Math.abs(wobble(now / 333, seat * 11))
      // You sing with your eyes shut.
      b.lid.to(singing || now > b.blinkAt ? 1 : talking ? -0.9 : 0, dt)
      b.lean.to(crossed ? (span.crushR ? 14 : -14) : 0, dt)
      b.brow.to(crossed ? 1.1 : 0, dt)
      b.cheer.to(singing || now < this.#cheerUntil ? 1 : 0, dt)
      if (now > b.moodUntil) b.mood = now < this.#cheerUntil ? 'smile' : 'flat'
    })
    const singers = this.#choir(now)
    if (singers.length > 0) {
      const { left, right, bottom } = this.#shout
      left.to(Math.max(30, Math.min(...singers.map((seat) => this.#x[seat] as number)) - 260), dt)
      right.to(Math.min(EDGE, Math.max(...singers.map((seat) => this.#x[seat] as number)) + 260), dt)
      bottom.to(Math.min(400, Math.max(262, Math.min(...singers.map((seat) => this.#headY(seat))) - 12)), dt)
    }
    this.#height.to(this.height ?? channel.height, dt)
    this.#room.to(this.room, dt)
    this.#table.to(0, dt)
    this.#shake = Math.max(0, this.#shake - dt * 3.2)

    for (const f of this.#flyers.filter((f) => now - f.bornAt >= 430)) {
      this.#flyers.splice(this.#flyers.indexOf(f), 1)
      this.#pile.push(puff(f))
      this.#table.v -= f.urgent ? 330 : 220
    }
    for (const p of this.#pile) p.landed.to(1, dt)
    for (const ball of this.#balls) {
      ball.vy += 1500 * dt
      ball.x += ball.vx * dt
      ball.y += ball.vy * dt
      ball.turn += ball.spin * dt
    }
    if (this.#balls.some((b) => b.y > H + 90)) this.#balls = this.#balls.filter((b) => b.y <= H + 90)
  }

  /** How the picture goes on above and below, on a screen that is taller than it. */
  get around(): readonly [above: string, below: string] {
    const height = this.#height.value
    const { base } = skyAt(height)
    // As long as they stand on the ground, there is a crowd down there.
    return [base, height < 0.15 ? INK : base]
  }

  draw(ctx: CanvasRenderingContext2D, now: number, channel: Channel, take = boil(now)): void {
    this.#frame++
    if (easel.owner !== this) {
      easel.owner = this
      for (const b of this.#bodies) b.face = null
      for (const cel of [...easel.bubbles, easel.altimeter]) cel.wipe()
    }
    const height = this.#height.value
    // Behind the one bubble that is everybody's there is nothing that looks like another one.
    drawSky(ctx, height, now, take, this.room === 0 && !this.chorus)
    ctx.save()
    ctx.translate(0, this.#room.value)
    // By less than the outlines are wide. Any more, and all of them flash.
    if (this.#shake > 0.01) ctx.translate(5 * this.#shake * wobble(now / 40, 1), 5 * this.#shake * wobble(now / 33, 2))
    this.#drawGround(ctx, height, take)
    const lift = this.#table.value
    // What has been said lies still, and the table comes down on it. That much small print going past would flash as well.
    ctx.save()
    ctx.beginPath()
    ctx.rect(-100, TABLE + PLANK / 2 + lift, W + 200, H)
    ctx.clip()
    ctx.translate(0, -this.#room.value)
    this.#drawPile(ctx, height, now)
    ctx.restore()
    ctx.save()
    ctx.translate(0, lift)
    this.#drawTable(ctx, now, take, channel)
    const mouths = this.chairs.map((chair, seat): Pt => {
      const b = this.#body(seat)
      const x = this.#x[seat] as number
      if (!chair) {
        ctx.save()
        ctx.translate(x, TABLE)
        this.#drawInvitation(ctx, now, take)
        ctx.restore()
        return [x, TABLE - 200]
      }
      const under = (1 - b.seated.value) * 420
      ctx.save()
      if (under > 1) {
        ctx.beginPath()
        ctx.rect(x - 400, -400, 800, TABLE + 402)
        ctx.clip()
      }
      ctx.translate(x, TABLE + Math.max(-30, under))
      this.#drawFigure(ctx, chair.who, seat, now, take, channel)
      ctx.restore()
      // Whoever is still on their way up from under the table is heard from behind its edge.
      return [x + b.voice[0], Math.min(TABLE - 12, TABLE + b.voice[1] + under)]
    })
    ctx.restore()

    this.chairs.forEach((chair, seat) => {
      if (chair) this.#drawCard(ctx, chair, seat, now, take, channel)
    })
    const lifted = mouths.map(([x, y]): Pt => [x, y + lift])
    this.#drawVoices(ctx, now, take, channel, lifted)
    this.#drawShout(ctx, now, take, lifted)
    this.#drawFlyers(ctx, now, take)
    for (const ball of this.#balls) drawBall(ctx, ball.x, ball.y, ball.r * Math.min(1, 0.4 + (now - ball.bornAt) / 160), ball.turn, ball.seed, take)
    ctx.restore()
    this.#drawBanner(ctx, now, take)
    if (this.altimeter) easel.altimeter.lay(ctx, `${take} ${height.toFixed(2)} ${this.record} ${this.last}`, [1660, 20, 260, 690], (pen) => this.#drawAltimeter(pen, height, take), this.#frame % 3 !== 0)
    this.#drawSaid(ctx, now, take)
  }

  /** Everything that has been heard is what they are standing on. The last few still shine, until all of them sing; the rest takes on the colour of the sky. */
  #drawPile(ctx: CanvasRenderingContext2D, height: number, now: number): void {
    const { base } = skyAt(height)
    const whole = (p: Puff): OffscreenCanvas => p.print.of('', (pen) => printPuff(pen, p))
    const lay = (p: Puff, sheet: OffscreenCanvas): void => {
      const s = 0.7 + 0.3 * p.landed.value
      ctx.save()
      ctx.translate(p.x, p.y + 3 * wobble(now / 900, p.seed))
      ctx.scale(s, s)
      ctx.drawImage(sheet, -PUFF_W / 2 - 30, -PUFF_H / 2 - 24)
      ctx.restore()
    }
    const shining = Math.max(0, this.#pile.length - (this.chorus ? 0 : 5))
    const old = this.#pile.slice(0, shining)
    // The sky changes for all of them at once, and that is more than one frame can print.
    let ink = 3
    for (const p of old.reverse()) lay(p, p.faded.of(base, (pen) => fade(pen, whole(p), base), !p.faded.is(base) && ink-- <= 0))
    for (const p of this.#pile.slice(shining)) lay(p, whole(p))
  }

  #drawFigure(ctx: CanvasRenderingContext2D, who: Name, seat: Seat, now: number, take: number, channel: Channel): void {
    const b = this.#body(seat)
    const pose: Pose = {
      open: to(Math.max(0, b.open.value), 0.06), mouth: b.mood, look: [to(b.lookX.value, 0.08), to(b.lookY.value, 0.08)], lid: to(Math.min(1, b.lid.value), 0.1), swell: to(b.swell.value, 0.04), lean: to(b.lean.value, 1),
      hop: to(Math.max(-4, b.hop.value), 1), brow: to(b.brow.value, 0.1), cheer: to(Math.max(0, b.cheer.value), 0.04), stretch: to(0.012 * wobble(now / 700, seat * 9), 0.003),
    }
    // Whoever is doing something is drawn on threes, everybody else on eights, and hardly ever two in the same frame.
    const busy = channel.talking(seat) || this.chorus?.[seat] != null || b.inhaling || pose.open > 0 || pose.cheer > 0 || pose.lid > 0 || Math.abs(b.hop.v) > 20
    const patience = b.face === who && (this.#frame + seat * 5) % (busy ? 3 : 8) !== 0
    b.face = who
    ;(easel.figures[seat] as Cel).lay(ctx, `${who} ${take} ${Object.values(pose).join(' ')}`, frameOf(who), (pen) => {
      b.voice = drawMate(pen, who, pose, seat * 50 + 7, take)
    }, patience)
  }

  /** The fifth teammate is a key with a headset on. All the empty chairs share one. */
  #drawInvitation(ctx: CanvasRenderingContext2D, now: number, take: number): void {
    const beat = (now % 1500) / 1500
    const press = beat < 0.1 ? beat * 10 : beat < 0.42 ? 1 : beat < 0.52 ? 1 - (beat - 0.42) * 10 : 0
    const down = Math.round(34 * press)
    easel.invitation.lay(ctx, `${take} ${down} ${this.touch}`, [-190, -330, 380, 340], (pen) => drawInvitation(pen, down, take, this.touch ? ['hold', 'right', 'here'] : ['hold', 'any', 'key']))
  }

  #drawVoices(ctx: CanvasRenderingContext2D, now: number, take: number, channel: Channel, mouths: readonly Pt[]): void {
    const talkers = channel.talkers
    const echoes = this.#bodies.flatMap(({ echo }, seat) => (echo ? [seat] : []))
    for (const seat of [...echoes, ...talkers]) {
      const b = this.#body(seat)
      const call = b.echo?.call ?? channel.hand(seat)[0]
      if (!call) continue
      b.seen = now
      const [mx, my] = mouths[seat] as Pt
      // The mouth never stops moving. The tail only follows when it has to.
      if (Math.hypot(mx - b.aim[0], my - b.aim[1]) > 14) b.aim = [Math.round(mx), Math.round(my)]
      const crossed = talkers.length > 1 && !b.echo
      const buzz = crossed ? 5 * wobble(now / 31, seat) : 0
      const span = { left: b.left.value, right: Math.max(b.left.value + 60, b.right.value), top: b.top.value, bottom: Math.max(b.top.value + 40, b.bottom.value) }
      const i = b.echo ? b.tear : talkers.indexOf(seat)
      b.tear = i
      const look: BubbleLook = { ...span, tail: [b.aim[0] - 40, b.aim[1] + 2], tailOut: 128, crushL: hurt(b.crushL.value), crushR: hurt(b.crushR.value), tearL: i, tearR: i + 1, urgent: call.urgent }
      const shape = [span.left, span.right, span.top, span.bottom, ...b.aim, 40 * hurt(b.crushL.value), 40 * hurt(b.crushR.value), i, call.id].map(Math.round).join(' ')
      ctx.save()
      ctx.translate(0, buzz)
      if (b.echo) {
        // It shrinks where it is. On its way back into the mouth it would light up the face as well.
        const [x, y, left] = [(span.left + span.right) / 2, (span.top + span.bottom) / 2, remains(b, now)]
        ctx.translate(x, y)
        ctx.scale(left, left)
        ctx.translate(-x, -y)
      }
      // As long as it is still being blown up, a cel is not worth it.
      if (shape === b.shape) (easel.bubbles[seat] as Cel).lay(ctx, `${shape} ${take}`, [span.left - 70, span.top - 50, span.right - span.left + 140, Math.max(span.bottom, b.aim[1]) - span.top + 90], (pen) => drawBubble(pen, look, seat * 9 + 3, take))
      else drawBubble(ctx, look, seat * 9 + 3, take)
      b.shape = shape
      const inset = call.urgent ? 0.66 : 0.74
      const l = span.left + 70 * hurt(b.crushL.value)
      const r = span.right - 70 * hurt(b.crushR.value)
      const others = talkers.filter((s) => s !== seat).map((s) => textOf(channel.hand(s)[0]?.line ?? '')).join(' ')
      const plain = this.title
      // Letting go does not mend a torn sentence.
      if (!b.echo) b.noise = crossed && !plain ? others : undefined
      // Torn letters jump about half as often as the lines do. Any faster, and a full table flickers.
      drawWords(ctx, { text: textOf(call.line), said: plain ? undefined : (b.echo?.said ?? channel.said(seat)), noise: b.noise, colour: call.urgent ? RED : INK, max: plain ? 230 : 88 },
        (l + r) / 2, (span.top + span.bottom) / 2, (r - l) * inset, (span.bottom - span.top) * 0.62, seat * 5 + call.id, boil(now / 2))
      const chair = this.chairs[seat]
      if (chair?.person && !chair.away && !plain && !b.echo) this.#drawMine(ctx, chair.key ?? '?', (l + r) / 2 + (crossed ? 0 : 46), span.bottom - 6, r - l - 20, crossed, seat, take)
      ctx.restore()
    }
    for (let i = 0; i + 1 < talkers.length; i++) {
      const a = this.#body(talkers[i] as Seat)
      const c = this.#body(talkers[i + 1] as Seat)
      const x = (a.right.value + c.left.value) / 2
      const punch = this.#punch ? Math.max(0, 1 - (now - this.#punch.at) / 260) : 0
      drawImpact(ctx, x, Math.max(a.top.value, c.top.value) + 24, Math.min(a.bottom.value, c.bottom.value) - 24, punch, i + 3, take)
    }
  }

  /** Five voices, and for once there is room for all of them. */
  #drawShout(ctx: CanvasRenderingContext2D, now: number, take: number, mouths: readonly Pt[]): void {
    // It is the largest thing in the picture, and it stays for a moment, like all the others.
    const choir = this.#choir(now)
    if (choir.length === 0) return
    const size = Math.max(...choir.map((seat) => lasts(this.#body(seat).sang, now)))
    const [west, east, bottom] = [this.#shout.left.value, this.#shout.right.value, this.#shout.bottom.value]
    const span = { left: west, right: east, top: 40, bottom }
    // The tails end beside the mouths, not in them.
    const chorus = choir.map((seat): Pt => [Math.round((mouths[seat] as Pt)[0]) - 40, Math.round((mouths[seat] as Pt)[1]) + 2])
    const shape = [west, east, bottom, ...chorus.flat()].map(Math.round).join(' ')
    const from = Math.min(west, ...chorus.map(([x]) => x)) - 70
    const to = Math.max(east, ...chorus.map(([x]) => x)) + 70
    const [x, y] = [(west + east) / 2, (span.top + bottom) / 2]
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size, size)
    ctx.translate(-x, -y)
    ;(easel.bubbles[0] as Cel).lay(ctx, `${shape} ${take}`, [from, -20, to - from, Math.max(...chorus.map(([, y]) => y)) + 60], (pen) => drawBubble(pen, { ...span, chorus, tailOut: 88, weight: 13 }, 5, take))
    const text = `Let’s g${'o'.repeat(1 + Math.max(0, Math.min(8, Math.floor((now - this.#shout.from) / 270))))}!`
    drawWords(ctx, { text, max: 230 }, x, y, (east - west) * 0.84, (bottom - span.top) * 0.86, 3, take)
    ctx.restore()
  }

  /** Whose bubble it is, and the way out: where the eyes are, not on the desk sign. */
  #drawMine(ctx: CanvasRenderingContext2D, key: string, x: number, y: number, room: number, crossed: boolean, seat: Seat, take: number): void {
    const words = crossed ? (this.checking ? 'louder!' : 'let go!') : ''
    ctx.font = `40px ${FACE}`
    const kw = Math.max(62, ctx.measureText(key).width + 34)
    ctx.font = `46px ${FACE}`
    const w = kw + (words ? 14 + ctx.measureText(words).width : 0)
    const s = Math.max(0.65, Math.min(1, room / w))
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(s, s)
    drawKey(ctx, kw / 2 - w / 2, 0, kw, 62, key, true, seat + 20, take, 40)
    if (words) {
      ctx.font = `46px ${FACE}`
      ctx.textBaseline = 'middle'
      ctx.lineJoin = 'round'
      ctx.lineWidth = 16
      ctx.strokeStyle = PAPER
      ctx.strokeText(words, kw + 14 - w / 2, 4)
      ctx.fillStyle = RED
      ctx.fillText(words, kw + 14 - w / 2, 4)
    }
    ctx.restore()
  }

  /** What is on the tip of the tongue. */
  #drawCard(ctx: CanvasRenderingContext2D, chair: Chair, seat: Seat, now: number, take: number, channel: Channel): void {
    const b = this.#body(seat)
    const hand = channel.hand(seat)
    const call = hand[0]
    if (!call || b.card.value < 0.05) return
    const text = textOf(call.line)
    const size = chair.person ? 1.22 : 1
    const w = Math.min(268, 96 + text.length * 11.5) * size
    const h = (text.length > 13 ? 92 : 66) * size
    const left = Math.max(0, call.dueAt - now)
    const panic = Math.max(0, 1 - left / 1500)
    const shiver = call.urgent ? 4 + 5 * panic : 5 * panic
    const x = Math.max(w / 2 + 30, Math.min(EDGE - 22 - w / 2, this.#x[seat] as number)) + shiver * wobble(now / 28, seat)
    const y = this.#cardY(seat) - (chair.person ? 6 : 0) - 10 * b.swell.value
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(b.card.value, b.card.value)
    ctx.rotate(0.02 * wobble(now / 800, seat * 3) + (call.urgent ? 0.03 * wobble(now / 40, seat) : 0))
    for (let i = Math.min(2, hand.length - 1); i >= 0; i--) {
      const red = (hand[i] as Call).urgent
      // A burning call has teeth: at sunset red alone is not enough, and not everybody sees red.
      const card = red ? outline({ left: -w / 2 - 20, right: w / 2 + 20, top: -h / 2 - 20, bottom: h / 2 + 20, urgent: true }, seat * 4 + i, take) : curve([[-w / 2, -h / 2 + 12], [-w / 2 + 14, -h / 2], [w / 2 - 14, -h / 2], [w / 2, -h / 2 + 12], [w / 2, h / 2 - 12], [w / 2 - 14, h / 2], [-w / 2 + 14, h / 2], [-w / 2, h / 2 - 12]], true, 12)
      ctx.save()
      ctx.translate(i * 9, -i * 9)
      ctx.lineJoin = 'round'
      trace(ctx, card)
      // Paper outside the yellow: high up, the sky is yellow as well.
      for (const [wide, colour] of red ? ([[42, PAPER], [28, '#ffcf0f']] as const) : ([[17, PAPER]] as const)) {
        ctx.lineWidth = wide
        ctx.strokeStyle = colour
        ctx.stroke()
      }
      fill(ctx, card, red ? RED : PAPER)
      // The fuse: the colour runs out of the card from the top. A plain one only starts to burn when the time is nearly up.
      const burnt = 1 - left / (red ? Math.max(1, call.dueAt - call.dealtAt) : 2500)
      if (i === 0 && burnt > 0) {
        ctx.save()
        trace(ctx, card)
        ctx.clip()
        ctx.fillStyle = red ? '#7d1209' : '#cdbd97'
        ctx.fillRect(-w / 2 - 40, -h / 2 - 28, w + 80, (h + 56) * burnt)
        ctx.restore()
      }
      brush(ctx, card, 7, seat * 4 + i, take)
      ctx.restore()
    }
    drawWords(ctx, { text, colour: call.urgent ? PAPER : INK, max: chair.person ? 48 : 36 }, 0, 0, w - 34, h - 16, seat, take)
    if (chair.person && !chair.away) {
      const key = chair.key ?? '?'
      ctx.font = `28px ${FACE}`
      const kw = Math.max(46, ctx.measureText(key).width + 26)
      drawKey(ctx, -w / 2 + kw / 2 - 26, -h / 2 - 16, kw, 44, key, channel.holding(seat) > 0, seat + 10, take, 28)
    }
    // breathing in: the words are already on their way out
    if (b.swell.value > 0.06) {
      for (let k = 0; k < 3; k++) {
        const up = Math.min(1, Math.max(0, b.swell.value * 3.4 - k))
        if (up <= 0) continue
        const dot = circle((k - 1) * 30, h / 2 + 26, 9.5 * up)
        ctx.lineWidth = 11
        ctx.strokeStyle = PAPER
        trace(ctx, dot)
        ctx.stroke()
        fill(ctx, dot, INK)
      }
    }
    ctx.restore()
  }

  #drawFlyers(ctx: CanvasRenderingContext2D, now: number, take: number): void {
    for (const f of this.#flyers) {
      const t = Math.min(1, (now - f.bornAt) / 430)
      const e = t * t * (3 - 2 * t)
      const [sx, sy] = SLOTS[f.slot % SLOTS.length] as Pt
      const cx = (f.from.left + f.from.right) / 2
      const cy = (f.from.top + f.from.bottom) / 2
      const x = cx + (sx - cx) * e
      const y = cy + (sy - cy) * e - 170 * Math.sin(Math.PI * t) * (1 - t * 0.4)
      const w = f.from.right - f.from.left + (205 - (f.from.right - f.from.left)) * e
      const h = f.from.bottom - f.from.top + (88 - (f.from.bottom - f.from.top)) * e
      drawBubble(ctx, { left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2, tail: [x - 20, y + h / 2 + 24], weight: 11 - 3 * e }, f.seed, take)
      // The words are as small as they are going to be from the start, so that nothing has to be laid out on the way.
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(w / PUFF_W, w / PUFF_W)
      drawWords(ctx, { text: f.text, colour: f.urgent ? RED : INK, max: 30 }, 0, 0, PUFF_W * 0.74, PUFF_H * 0.62, f.seed, take)
      ctx.restore()
    }
  }

  #drawTable(ctx: CanvasRenderingContext2D, now: number, take: number, channel: Channel): void {
    const y = TABLE
    ctx.lineJoin = 'round'
    ctx.strokeStyle = PAPER
    ctx.lineWidth = 24
    ctx.strokeRect(LEFT, y, RIGHT - LEFT, PLANK)
    ctx.fillStyle = '#f4e7c8'
    ctx.fillRect(LEFT, y, RIGHT - LEFT, PLANK)
    // how long the cloud still lasts: a bar under the edge of the table, burning from both ends
    const span = Math.max(1, this.#wave.endsAt - this.#wave.from)
    const left = Math.max(0, Math.min(1, (this.#wave.endsAt - Math.min(now, this.#wave.over ?? now)) / span))
    if (left > 0) {
      const half = ((RIGHT - LEFT) / 2 - 2) * left
      ctx.fillStyle = PAPER
      ctx.fillRect(LEFT - 12, y + PLANK, RIGHT - LEFT + 24, 38)
      ctx.fillStyle = INK
      ctx.fillRect(LEFT - 4, y + PLANK, RIGHT - LEFT + 8, 28)
      ctx.fillStyle = left < 0.25 ? RED : '#ffcf0f'
      ctx.fillRect(920 - half, y + PLANK + 5, half * 2, 17)
    }
    const edge = curve([[LEFT, y, 1], [920, y], [RIGHT, y, 1], [RIGHT, y + PLANK, 1], [920, y + PLANK], [LEFT, y + PLANK, 1]], true, 22)
    brush(ctx, edge, 9, 90, take)
    this.chairs.forEach((chair, seat) => {
      if (chair) this.#drawPlate(ctx, chair, seat, take, channel)
      else this.#drawFree(ctx, seat)
    })
  }

  #drawFree(ctx: CanvasRenderingContext2D, seat: Seat): void {
    ctx.font = `31px ${FACE}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = RED
    ctx.fillText('this seat is free', this.#x[seat] as number, TABLE + PLANK / 2 - 3)
    ctx.textAlign = 'left'
  }

  #drawPlate(ctx: CanvasRenderingContext2D, chair: Chair, seat: Seat, take: number, channel: Channel): void {
    const x = this.#x[seat] as number
    const y = TABLE + PLANK / 2 - 3
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    if (chair.person) {
      const label = chair.key ?? '?'
      const verdict = this.verdicts[seat]
      const held = channel.holding(seat)
      const [words, alarm] = this.room > 0 ? (chair.away ? ['left early'] : [verdict?.text ?? 'was you', verdict?.worst]) : chair.away && !this.chorus ? [chair.leans ? 'let go, then hold' : 'still here? hold'] : this.#prompt(seat, channel)
      ctx.font = `30px ${FACE}`
      const ww = ctx.measureText(words).width
      ctx.font = `26px ${FACE}`
      const kw = Math.max(44, ctx.measureText(label).width + 26)
      const s = Math.min(1, SIGN / (kw + 12 + ww))
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(s, s)
      const x0 = -(kw + 12 + ww) / 2
      drawKey(ctx, x0 + kw / 2, -2, kw, 42, label, held > 0, seat, take)
      ctx.font = `30px ${FACE}`
      ctx.fillStyle = alarm ? RED : INK
      ctx.fillText(words, x0 + kw + 12, 0)
      ctx.restore()
      return
    }
    const name = chair.who.toUpperCase()
    ctx.font = `31px ${FACE}`
    const nw = ctx.measureText(name).width
    ctx.font = `26px ${FACE}`
    const sign = this.verdicts[seat]?.text ?? CAST[chair.who].sign
    const sw = ctx.measureText(sign).width
    const s = Math.min(1, SIGN / (nw + 10 + sw))
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(s, s)
    const x0 = -(nw + 10 + sw) / 2
    ctx.fillStyle = INK
    ctx.font = `31px ${FACE}`
    ctx.fillText(name, x0, 0)
    ctx.font = `26px ${FACE}`
    ctx.fillStyle = '#4d4230'
    ctx.fillText(sign, x0 + nw + 10, 1)
    ctx.restore()
  }

  #prompt(seat: Seat, channel: Channel): [words: string, alarm: boolean] {
    if (!this.chorus) return prompt(channel, seat, this.checking)
    const since = channel.now - this.#landedAt
    if (since >= 0 && since < 1000) return ['heard!', false]
    return this.chorus[seat] != null || channel.holding(seat) > 0 ? ['keep holding', false] : ['hold!', true]
  }

  /** The hall they started from. It is under them for exactly one cloud. */
  #drawGround(ctx: CanvasRenderingContext2D, height: number, take: number): void {
    const y = 985 + height * 420
    if (y > H + 120) return
    ctx.fillStyle = INK
    ctx.fillRect(210, TABLE + 20, 16, y - TABLE)
    ctx.fillRect(1614, TABLE + 20, 16, y - TABLE)
    ctx.save()
    ctx.translate(0, y)
    easel.crowd.lay(ctx, String(take), [-20, -60, W + 40, 170], (pen) => {
      pen.fillStyle = INK
      for (let i = 0; i < 46; i++) {
        const r = 34 + 13 * wobble(i * 1.7, 4)
        const bob = 5 * wobble(i * 0.9 + take * 0.8, 8)
        pen.beginPath()
        pen.ellipse(i * 43 - 10, 22 + bob + 16 * wobble(i * 2.9, 6), r, r * 1.12, 0, 0, 7)
        pen.fill()
      }
      pen.fillRect(-20, 34, W + 40, H)
    })
    ctx.restore()
  }

  #drawBanner(ctx: CanvasRenderingContext2D, now: number, take: number): void {
    const b = this.#banner
    if (!b || now > b.until + 160) return
    const inn = Math.min(1, (now - b.at) / 170)
    const out = Math.min(1, Math.max(0, (b.until + 160 - now) / 160))
    const pop = b.from + ((1 - b.from) * (4 * inn - inn * inn)) / 3
    ctx.save()
    ctx.translate(920, 905 + this.#room.value)
    ctx.rotate(-0.018)
    ctx.scale(pop, pop * out)
    let size = 76
    ctx.font = `${size}px ${FACE}`
    let w = ctx.measureText(b.text).width
    if (w > 1520) {
      size *= 1520 / w
      w = 1520
      ctx.font = `${size}px ${FACE}`
    }
    const half = w / 2 + 54
    const h = 58
    const strip = curve([[-half, -h + 6, 1], [-half * 0.3, -h - 3], [half * 0.4, -h + 3], [half + 4, -h - 4, 1], [half - 10, 0, 1], [half + 6, h - 3, 1], [half * 0.2, h + 4], [-half * 0.5, h - 2], [-half - 5, h + 3, 1], [-half + 10, 2, 1]], true, 24)
    ctx.lineJoin = 'round'
    ctx.lineWidth = 26
    ctx.strokeStyle = PAPER
    trace(ctx, strip)
    ctx.stroke()
    fill(ctx, strip, b.tone === 'bad' ? RED : '#ffcf0f')
    brush(ctx, strip, 9, 410, take)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = b.tone === 'bad' ? PAPER : INK
    ctx.fillText(b.text, 0, 4)
    ctx.restore()
  }

  #drawAltimeter(ctx: CanvasRenderingContext2D, height: number, take: number): void {
    const { dots } = skyAt(height)
    for (let i = 0; i < 9; i++) {
      const goal = i === 8
      const x = goal ? 1842 : 1852
      const y = 640 - i * 70
      const share = Math.max(0, Math.min(1, height - i))
      const s = goal ? 1.4 : 1
      const shape = curve([[-44, 12], [-40, -4], [-26, -8], [-20, -22, 1], [-4, -29], [14, -24], [22, -13, 1], [36, -12], [44, 2], [43, 14], [20, 19], [-24, 19]], true, 6).map(([px, py]): Pt => [x + px * s, y + py * s])
      ctx.save()
      if (goal) {
        trace(ctx, shape)
        ctx.lineJoin = 'round'
        ctx.lineWidth = 20
        ctx.strokeStyle = '#ffcf0f'
        ctx.stroke()
      }
      // Not see-through: a cloud drifting past behind an empty one must not look like a point.
      trace(ctx, shape)
      ctx.fillStyle = dots
      ctx.fill()
      ctx.clip()
      ctx.fillStyle = goal ? '#ffcf0f' : PAPER
      const level = y + 24 * s - 56 * s * share
      ctx.fillRect(x - 60, level, 120, 80)
      ctx.restore()
      brush(ctx, shape, 6.5, 200 + i, take)
      ctx.font = `${goal ? 42 : 30}px ${FACE}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      // Dark as far as the cloud is full, light above that. The one that is filling up is the one everybody looks at.
      for (const [colour, top, high] of [[goal ? '#ffcf0f' : PAPER, level - 120, 120], [INK, level, 120]] as const) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(x - 60, top, 120, high)
        ctx.clip()
        ctx.fillStyle = colour
        ctx.fillText(String(i + 1), x, y - 2)
        ctx.restore()
      }
    }
    // Two flags that nearly touch are one flag.
    if (this.last > 0 && Math.abs(this.last - this.record) > 0.45) drawFlag(ctx, this.last, 'last', '#ffcf0f', INK)
    if (this.record > 0) drawFlag(ctx, this.record, 'best', RED, PAPER)
  }

  #drawSaid(ctx: CanvasRenderingContext2D, now: number, take: number): void {
    const said = this.#said
    if (!said) return
    const t = (now - said.at) / 900
    if (t > 1.05) return
    const s = t < 0.12 ? 0.6 + 3.6 * t : t > 0.86 ? Math.max(0, 1 - (t - 0.86) * 5) : 1.03 - 0.03 * Math.min(1, (t - 0.12) * 6)
    ctx.save()
    ctx.translate(920, 230)
    ctx.scale(s, s)
    ctx.rotate(-0.035)
    ctx.font = `118px ${FACE}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 34
    ctx.strokeStyle = INK
    ctx.strokeText(said.text, 0, 0)
    ctx.fillStyle = RED
    ctx.fillText(said.text, 5, 5 + take * 0.4)
    ctx.fillStyle = said.tone === 'good' ? '#ffcf0f' : PAPER
    ctx.fillText(said.text, 0, 0)
    ctx.restore()
  }
}

function drawFlag(ctx: CanvasRenderingContext2D, height: number, word: string, colour: string, ink: string): void {
  const x = height > 8.2 ? 1766 : 1796
  const y = 640 + 22 - height * 70
  const flag: Pt[] = [[x, y], [x - 16, y - 16], [x - 82, y - 16], [x - 82, y + 16], [x - 16, y + 16]]
  ctx.lineJoin = 'round'
  trace(ctx, flag)
  ctx.lineWidth = 14
  ctx.strokeStyle = PAPER
  ctx.stroke()
  ctx.lineWidth = 6
  ctx.strokeStyle = INK
  ctx.stroke()
  fill(ctx, flag, colour)
  ctx.font = `25px ${FACE}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = ink
  ctx.fillText(word, x - 47, y + 1)
}

export function drawKey(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, label: string, pressed: boolean, seed: number, take: number, size = 26): void {
  const d = pressed ? 5 : 0
  const cap = curve([[x - w / 2, y - h / 2 + 7 + d], [x - w / 2 + 8, y - h / 2 + d], [x + w / 2 - 8, y - h / 2 + d], [x + w / 2, y - h / 2 + 7 + d], [x + w / 2, y + h / 2 - 7 + d], [x + w / 2 - 8, y + h / 2 + d], [x - w / 2 + 8, y + h / 2 + d], [x - w / 2, y + h / 2 - 7 + d]], true, 8)
  if (!pressed) fill(ctx, cap.map(([px, py]) => [px, py + 6]), INK)
  fill(ctx, cap, pressed ? '#ffcf0f' : PAPER)
  brush(ctx, cap, 5, 300 + seed, take)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = INK
  ctx.font = `${size}px ${FACE}`
  ctx.fillText(label, x, y + 1 + d)
  ctx.textAlign = 'left'
}

const PUFF_W = 205
const PUFF_H = 88

type Prints = Pick<Puff, 'print' | 'faded'>

/** Whoever pulls a finger over their minute at home sees the same papers land again and again. Nobody has to print them again for that. */
const printed = new Map<string, Prints>()

function printsOf(paper: string): Prints {
  const known = printed.get(paper)
  if (known) return known
  // More than any round has in it
  if (printed.size >= 96) printed.clear()
  const blank = { print: new Print(PUFF_W + 60, PUFF_H + 82), faded: new Print(PUFF_W + 60, PUFF_H + 82) }
  printed.set(paper, blank)
  return blank
}

function puff({ slot, seed: any, text, urgent }: Flyer): Puff {
  const [x, y] = SLOTS[slot % SLOTS.length] as Pt
  const seed = any % 97
  return { x, y, seed, landed: new Spring(0.4, 300, 14), text, urgent, ...printsOf(`${seed} ${urgent} ${text}`) }
}

/** A sentence that has been heard, as small as it is going to stay. */
function printPuff(ctx: CanvasRenderingContext2D, { text, seed, urgent }: Puff): void {
  const w = PUFF_W + 26 * wobble(seed * 1.1, 2)
  const h = PUFF_H + 10 * wobble(seed * 1.7, 3)
  const cx = PUFF_W / 2 + 30
  const cy = PUFF_H / 2 + 24
  drawBubble(ctx, { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2, tail: [cx + (seed % 2 ? 34 : -34), cy + h / 2 + 26], weight: 7.5 }, seed, 0)
  drawWords(ctx, { text, colour: urgent ? RED : '#6f685c', max: 30 }, cx, cy, w * 0.74, h * 0.62, seed, 0)
}

function fade(ctx: CanvasRenderingContext2D, print: OffscreenCanvas, colour: string): void {
  ctx.drawImage(print, 0, 0)
  ctx.globalCompositeOperation = 'source-atop'
  ctx.globalAlpha = 0.5
  ctx.fillStyle = colour
  ctx.fillRect(0, 0, print.width, print.height)
}

/** @param down how far it is pressed, in pixels */
function drawInvitation(ctx: CanvasRenderingContext2D, down: number, take: number, [first, second, third]: readonly [string, string, string]): void {
  const w = 134
  const side = curve([[-w - 8, -36], [-w - 2, -8], [-w + 24, 0, 1], [w - 24, 0, 1], [w + 2, -8], [w + 8, -36], [w - 4, -190 + down, 1], [-w + 4, -190 + down, 1]], true, 14)
  const cap = curve([[-w + 6, -196 + down], [-w + 20, -216 + down], [0, -221 + down], [w - 20, -216 + down], [w - 6, -196 + down], [w + 2, -70 + down], [w - 12, -50 + down], [0, -45 + down], [-w + 12, -50 + down], [-w - 2, -70 + down]], true, 12)
  const band = curve([[-w - 2, -150 + down], [-w * 0.72, -262 + down], [0, -300 + down], [w * 0.72, -262 + down], [w + 2, -150 + down]], false)
  ctx.save()
  ctx.beginPath()
  ctx.rect(-400, -600, 800, 600)
  ctx.clip()
  ctx.lineJoin = 'round'
  ctx.strokeStyle = PAPER
  ctx.lineWidth = 30
  for (const part of [side, cap]) {
    trace(ctx, part)
    ctx.stroke()
  }
  trace(ctx, band, false)
  ctx.lineWidth = 32
  ctx.stroke()
  brush(ctx, band, 19, 503, take, false)
  fill(ctx, side, '#c9a400')
  brush(ctx, side, 11, 504, take)
  fill(ctx, cap, '#ffcf0f')
  brush(ctx, cap, 11, 505, take)
  ctx.restore()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = INK
  ctx.font = `38px ${FACE}`
  ctx.fillText(first, 0, -174 + down)
  ctx.font = `64px ${FACE}`
  ctx.fillText(second, 0, -128 + down)
  ctx.font = `46px ${FACE}`
  ctx.fillText(third, 0, -80 + down)
  ctx.textAlign = 'left'
  for (const side of [-1, 1] as const) {
    const cup = circle(side * (w + 4), -124 + down, 24, 48)
    ctx.lineWidth = 16
    ctx.strokeStyle = PAPER
    trace(ctx, cup)
    ctx.stroke()
    fill(ctx, cup, INK)
    brush(ctx, cup, 6, 507 + side, take)
  }
}
