import { Encore } from '../sim/encore.ts'
import type { Take } from '../sim/take.ts'
import { COUNT } from '../stage/results.ts'
import type { Stage } from '../stage/stage.ts'
import type { Ears } from './booth.ts'

/** the smallest silence that anybody notices, ms */
const AFTER = 110

/** The last chord, the way it looks and sounds: on the stage, on the second screen, and on a telephone at home. */
export class Finale {
  readonly #stage: Stage
  readonly #encore: Encore
  #said = false
  #landed = false

  /**
   * @param from when the ninth cloud was over
   * @param zero when the take began, on the same clock
   */
  constructor(stage: Stage, from: number, take: Take, zero = 0) {
    this.#stage = stage
    this.#encore = new Encore(from, take, zero)
    stage.chorus = stage.chairs.map(() => null)
    stage.tell('Now all together. Hold!', from, 9000)
  }

  get over(): boolean {
    return this.#encore.over
  }

  /** Once a frame. */
  tick(now: number, ears: Ears): void {
    const [stage, encore] = [this.#stage, this.#encore]
    for (const { seat, at, on } of encore.advance(now)) {
      stage.sing(seat, on ? at : null)
      if (on) ears.sing(seat, at)
      else ears.rest(seat, at)
    }
    const { landed, people, apart, whole } = encore
    if (landed !== null && !this.#landed) {
      this.#landed = true
      stage.land(landed)
      ears.cue('tada', landed + AFTER)
    }
    if (this.#said || (people < 2 ? !whole : apart === null)) return
    this.#said = true
    stage.tell(people < 2 || apart === null ? 'All five at once!' : `${COUNT[people]} of you, ${(apart / 1000).toFixed(2)} s apart!`, now, 2400, 'good')
  }
}
