import type { Button } from '../../src/show/booth.ts'
import type { Show } from '../../src/show/show.ts'
import type { Stage } from '../../src/stage/stage.ts'
import { KEYS } from '../bot.ts'

/** say: talks when it is quiet. cross: starts while somebody else is talking. yield: lets somebody else finish first. */
export type Step = 'say' | 'cross' | 'yield'

/** A visitor who makes every mistake once, in the order in which the narrator explains them. */
export class Pupil {
  readonly button: Button = KEYS[0] as Button
  readonly #steps: Step[]
  readonly #crossFor: number
  #held = false
  #scene = ''
  #enteredAt = 0
  #quietSince = 0
  #talkSince = 0
  #crossedAt = Infinity
  #others = 0
  #spoke = false
  /** when each step was done, for whoever is looking for a good session */
  readonly done: { step: Step; at: number }[] = []

  constructor(steps: readonly Step[], crossFor = 1250) {
    this.#steps = [...steps]
    this.#crossFor = crossFor
  }

  start(show: Show, now: number): void {
    this.#down(show, now)
  }

  act(show: Show, stage: Stage, now: number): void {
    const { scene } = show
    const { channel } = scene
    if (scene.name !== this.#scene) {
      this.#scene = scene.name
      this.#enteredAt = this.#quietSince = now
    }
    const me = stage.chairs.findIndex((chair) => chair?.key === this.button.label)
    const { talkers } = channel
    const other = talkers.some((seat) => seat !== me)
    if (talkers.length > 0) this.#quietSince = now
    if (!other) this.#talkSince = now
    if (scene.name === 'join') {
      if (this.#held && !channel.talking(me)) this.#up(show, now)
      return
    }
    if (scene.name === 'check') {
      const since = now - this.#enteredAt
      if (!this.#held && since > 300 && since < 2600) this.#down(show, now)
      if (this.#held && since > 2600) this.#up(show, now)
      return
    }
    if (scene.name !== 'play' || me < 0) return void (this.#held && this.#up(show, now))
    const step = this.#steps[0] ?? 'say'
    if (this.#held) {
      if (channel.talking(me)) this.#spoke = true
      if (!channel.talking(me)) {
        this.#up(show, now)
        if (step === 'say' && this.#spoke) this.#next(step, now)
      } else if (talkers.length > 1) {
        this.#crossedAt = Math.min(this.#crossedAt, now)
        if (now - this.#crossedAt > (step === 'cross' ? this.#crossFor : 260)) {
          this.#up(show, now)
          if (step === 'cross') this.#next(step, now)
        }
      }
      return
    }
    this.#crossedAt = Infinity
    const mine = channel.hand(me).length > 0
    if (step === 'yield') {
      if (other) this.#others = 1
      else if (this.#others === 1) {
        this.#others = 0
        this.#next(step, now)
      }
      return
    }
    if (!mine) return
    if (step === 'cross' ? now - this.#talkSince > 330 : now - this.#quietSince > 620) this.#down(show, now)
  }

  #next(step: Step, at: number): void {
    this.done.push({ step, at })
    this.#steps.shift()
  }

  #down(show: Show, now: number): void {
    this.#held = true
    this.#spoke = false
    show.press(this.button, now)
  }

  #up(show: Show, now: number): void {
    this.#held = false
    show.release(this.button.id, now)
  }
}
