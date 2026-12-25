import type { Booth, Button, Scene } from './booth.ts'
import { Title } from './scenes.ts'

const NAP = 3000

/** Runs the scenes, one after the other, all day. It has no clock of its own. */
export class Show {
  readonly #booth: Booth
  #scene: Scene
  #last: number
  #said = ''

  constructor(booth: Booth, now: number) {
    this.#booth = booth
    this.#last = now
    this.#scene = new Title(booth, now)
  }

  get scene(): Scene {
    return this.#scene
  }

  /** What is going on, for somebody who cannot see it. As long as nothing new is said, the last thing still holds. */
  get words(): string {
    const { name, words } = this.#scene
    return (this.#said = name === 'title' || name === 'demo' ? '' : words || this.#said)
  }

  press(button: Button, at: number): void {
    // The key that wakes the laptop is a key as well.
    this.#wake(at)
    this.#scene.press(button, at)
    this.#follow()
  }

  release(id: string, at: number): void {
    this.#scene.release(id, at)
    this.#follow()
  }

  /** One of the keys that a computer wants for itself. Whoever has just been told to hold any key deserves an answer. */
  dud(at: number): void {
    const { name } = this.#scene
    if (name === 'title' || name === 'demo' || name === 'join') this.#booth.stage.tell('Not that key. Any letter will do.', at, 1800, 'bad')
  }

  /** A laptop that was asleep must not play an hour in one frame. Whoever was playing has gone home. */
  #wake(now: number): void {
    if (now - this.#last <= NAP) return
    this.#last = now
    if (this.#scene.name === 'title') return
    this.#booth.ears.silence(now)
    this.#scene.abandon(now)
    this.#scene = new Title(this.#booth, now)
  }

  tick(now: number): void {
    this.#wake(now)
    const dt = Math.min(0.1, Math.max(0, now - this.#last) / 1000)
    this.#last = now
    this.#scene.tick(now)
    this.#follow()
    this.#booth.stage.step(dt, now, this.#scene.channel)
  }

  /** @param take which of its three drawings the ink is on, if the clock should not decide */
  draw(ctx: CanvasRenderingContext2D, now: number, take?: number): void {
    this.#booth.stage.draw(ctx, now, this.#scene.channel, take)
    this.#scene.draw(ctx, now)
  }

  #follow(): void {
    for (let next = this.#scene.next; next; next = this.#scene.next) this.#scene = next
  }
}
