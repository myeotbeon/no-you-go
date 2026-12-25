/** The few pieces every sound in here is made of. No recordings, no libraries, the same samples every time. */

/** A two-pole resonance, the smallest thing that rings. */
export class Ring {
  protected a = 1
  protected b = 0
  protected c = 0
  readonly #rate: number
  #y1 = 0
  #y2 = 0

  constructor(rate: number, hz = 1000, width = 100) {
    this.#rate = rate
    this.tune(hz, width)
  }

  tune(hz: number, width: number): void {
    const f = Math.min(hz, this.#rate * 0.47)
    this.c = -Math.exp((-2 * Math.PI * width) / this.#rate)
    this.b = 2 * Math.exp((-Math.PI * width) / this.#rate) * Math.cos((2 * Math.PI * f) / this.#rate)
    this.a = 1 - this.b - this.c
  }

  next(x: number): number {
    const y = this.a * x + this.b * this.#y1 + this.c * this.#y2
    this.#y2 = this.#y1
    this.#y1 = y
    return y
  }
}

/** The opposite: takes one frequency away. */
export class Notch extends Ring {
  #x1 = 0
  #x2 = 0

  override next(x: number): number {
    const y = (x - this.b * this.#x1 - this.c * this.#x2) / this.a
    this.#x2 = this.#x1
    this.#x1 = x
    return y
  }
}

/** White noise that is the same white noise every time. */
export function hissing(seed = 22_222): () => number {
  let s = seed
  return () => {
    s = (Math.imul(s, 1_103_515_245) + 12_345) | 0
    return s / 2_147_483_648
  }
}

export type Samples = Float32Array<ArrayBuffer>

/** Fills `ms` milliseconds from a function of seconds, and closes the ends so that nothing ever pops. */
export function sample(rate: number, ms: number, f: (t: number, i: number) => number): Samples {
  const out = new Float32Array(Math.round((rate * ms) / 1000))
  const fade = Math.round(rate * 0.003)
  for (let i = 0; i < out.length; i++) out[i] = f(i / rate, i) * Math.min(1, (out.length - 1 - i) / fade)
  return out
}
