import { boil } from '../../src/stage/ink.ts'
import { film, follow, type Plan, screen, seek } from './booth-shot.ts'
import { backdrop } from './props.ts'
import type { Cut, Shot } from './reel.ts'

/** The whole window, without the line at the very bottom. */
const ALL = { x: 0, y: 0, w: 1920, h: 1042 }
const FRAME = { x: 44, y: 40, w: 1832, h: 994 }

/** WebStorm, filmed while it was used. At `at` the camera goes to the part of the window that this is about. */
export class Ide implements Shot {
  readonly #from: number
  readonly #name: string
  readonly #plan: Plan
  readonly #part: { x: number; y: number; w: number }
  readonly #at: number
  #video: HTMLVideoElement | undefined
  #now = 0

  constructor(cut: Cut, name: string, plan: Plan, part: { x: number; y: number; w: number }, at: number) {
    this.#from = cut.from
    this.#name = name
    this.#plan = plan
    this.#part = part
    this.#at = at
  }

  tick(now: number): void {
    this.#now = now - this.#from
  }

  async ready(): Promise<void> {
    this.#video ??= await film(this.#name)
    await seek(this.#video, follow(this.#plan, this.#now) / 1000)
  }

  draw(ctx: CanvasRenderingContext2D, now: number): void {
    const x = Math.min(1, Math.max(0, (this.#now - this.#at) / 700))
    const k = x * x * (3 - 2 * x)
    const { x: left, y: top, w } = this.#part
    const part = { x: ALL.x + (left - ALL.x) * k, y: ALL.y + (top - ALL.y) * k, w: ALL.w + (w - ALL.w) * k, h: ALL.h + ((w * ALL.h) / ALL.w - ALL.h) * k }
    backdrop(ctx)
    if (this.#video) screen(ctx, this.#video, FRAME, 5, boil(now), part)
  }
}
