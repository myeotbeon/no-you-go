import { rng, type Rng } from '../src/kernel/rng.ts'
import type { Button } from '../src/show/booth.ts'
import type { Show } from '../src/show/show.ts'
import type { Stage } from '../src/stage/stage.ts'

export interface Manner {
  /** reaction time, ms */
  lag: number
  /** how often it starts although somebody else is talking, 0 to 1 */
  rude: number
  /** how long it keeps talking over somebody, ms */
  stubborn: [number, number]
}

/** A visitor made of code, for films and for the soak test. It only uses the key it was given, and it only sees the stage. */
export class Bot {
  readonly button: Button
  readonly #manner: Manner
  readonly #r: Rng
  #held = false
  #goAt = Infinity
  #letGoAt = Infinity
  #scene = ''
  #quietSince = 0
  #sat = false
  #call = -1
  #seenAt = 0
  #rush = false
  #sung = false

  constructor(button: Button, manner: Partial<Manner> = {}, seed = '') {
    this.button = button
    this.#manner = { lag: 260, rude: 0, stubborn: [180, 420], ...manner }
    this.#r = rng(`${button.id}${seed}`)
  }

  act(show: Show, stage: Stage, now: number): void {
    const { scene } = show
    const { lag, rude, stubborn } = this.#manner
    if (scene.name !== this.#scene) {
      this.#scene = scene.name
      this.#goAt = scene.name === 'title' || scene.name === 'demo' || scene.name === 'result' ? Infinity : now + lag
      if (scene.name === 'title') this.#sat = false
      this.#letGoAt = Infinity
      this.#quietSince = now
    }
    const seat = stage.chairs.findIndex((chair) => chair?.key === this.button.label)
    const { channel } = scene
    if (channel.talkers.length > 0) this.#quietSince = now
    if (stage.chorus && scene.name === 'play') {
      if (!this.#sung) this.#goAt = now + lag + this.#r.between(60, 160)
      else if (now >= this.#goAt) this.#down(show, now)
      this.#sung = true
      return
    }
    this.#sung = false
    if (this.#held && (now >= this.#letGoAt || (seat >= 0 && scene.name !== 'check' && !channel.talking(seat)))) this.#up(show, now)
    if (this.#held) {
      if (scene.name === 'play' && channel.talkers.length > 1 && this.#letGoAt === Infinity) this.#letGoAt = now + lag + this.#r.between(...stubborn)
      if (channel.talkers.length === 1) this.#letGoAt = Infinity
      return
    }
    if (scene.name === 'join' && !this.#sat && now >= this.#goAt) this.#down(show, now)
    if (scene.name === 'check' && now >= this.#goAt) this.#down(show, now)
    const call = scene.name === 'play' && seat >= 0 ? channel.hand(seat)[0] : undefined
    if (!call) return
    if (call.id !== this.#call) {
      this.#call = call.id
      this.#seenAt = now
      this.#rush = this.#r.next() < rude
    }
    if (now - this.#quietSince > lag * (call.urgent ? 0.4 : 1.2) || (this.#rush && now - this.#seenAt > lag * 1.5)) {
      this.#rush = false
      this.#down(show, now)
    }
  }

  start(show: Show, now: number): void {
    this.#down(show, now)
  }

  #down(show: Show, now: number): void {
    this.#held = true
    this.#sat = true
    this.#goAt = this.#letGoAt = Infinity
    show.press(this.button, now)
  }

  #up(show: Show, now: number): void {
    this.#held = false
    this.#letGoAt = Infinity
    show.release(this.button.id, now)
  }
}

/** One frame of a show with robots at its keys. The first of them sits down after two seconds. */
export function frame(show: Show, stage: Stage, bots: readonly Pick<Bot, 'start' | 'act'>[], now: number, ms: number): void {
  if (now >= 2000 && now < 2000 + ms) bots[0]?.start(show, now)
  if (now >= 2000) for (const bot of bots) bot.act(show, stage, now)
  show.tick(now)
}

export const KEYS: readonly Button[] = [
  { id: 'key:Space', label: 'SPACE', x: 0.3 },
  { id: 'key:KeyQ', label: 'Q', x: 0.05 },
  { id: 'key:KeyP', label: 'P', x: 0.5 },
  { id: 'key:Enter', label: 'ENTER', x: 0.64 },
  { id: 'key:KeyA', label: 'A', x: 0.07 },
]
