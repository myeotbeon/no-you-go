import type { Channel } from '../sim/channel.ts'
import { Encore } from '../sim/encore.ts'
import { COUNT } from '../stage/results.ts'
import type { Stage } from '../stage/stage.ts'
import type { Ears } from './booth.ts'

/** the smallest silence that anybody notices, ms */
const AFTER = 110

/** The last chord, the way it looks and sounds: on the stage, on the second screen, and on a telephone at home. */
export class Finale {
  readonly #stage: Stage
  readonly #ears: Ears
  readonly #encore: Encore
  #said = false
  #landed = false

  /** @param from when the ninth cloud was over */
  constructor(stage: Stage, ears: Ears, from: number) {
    this.#stage = stage
    this.#ears = ears
    this.#encore = new Encore(from)
    stage.chorus = stage.chairs.map(() => null)
    stage.tell('Now all together. Hold!', from, 9000)
  }

  get over(): boolean {
    return this.#encore.over
  }

  /** Once a frame, as soon as the channel is there. */
  tick(channel: Channel): void {
    const [stage, ears, { now }] = [this.#stage, this.#ears, channel]
    for (const { seat, at, on } of this.#encore.advance(channel)) {
      stage.sing(seat, on ? at : null)
      if (on) ears.sing(seat, at)
      else ears.rest(seat, at)
    }
    if (this.#encore.sung && !this.#landed) {
      this.#landed = true
      stage.land(now)
      ears.cue('tada', now + AFTER)
    }
    const { apart } = this.#encore
    const here = stage.chairs.filter((chair) => chair?.person && !chair.away).length
    if (this.#said || (here < 2 ? stage.chorus?.includes(null) : apart === null)) return
    this.#said = true
    stage.tell(here < 2 || apart === null ? 'All five at once!' : `${COUNT[here]} of you, ${(apart / 1000).toFixed(2)} s apart!`, now, 2400, 'good')
  }
}
