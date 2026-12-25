/** Fixed-size measurements. A meter that grows with the day would be the leak it is looking for. */
export class Meter {
  readonly #bins: Uint32Array
  readonly #step: number
  #count = 0
  #max = 0
  #sum = 0

  /** @param step bin width, @param bins number of bins; the last bin collects everything above */
  constructor(step: number, bins: number) {
    this.#step = step
    this.#bins = new Uint32Array(bins)
  }

  add(value: number): void {
    const v = Math.max(0, value)
    const i = Math.min(this.#bins.length - 1, Math.floor(v / this.#step))
    this.#bins[i] = (this.#bins[i] ?? 0) + 1
    this.#count++
    this.#sum += v
    if (v > this.#max) this.#max = v
  }

  get count(): number {
    return this.#count
  }

  get max(): number {
    return this.#max
  }

  get mean(): number {
    return this.#count === 0 ? 0 : this.#sum / this.#count
  }

  /** Upper edge of the bin that holds quantile q, capped at the largest value seen. */
  quantile(q: number): number {
    if (this.#count === 0) return 0
    const target = Math.max(1, Math.ceil(q * this.#count))
    let seen = 0
    for (let i = 0; i < this.#bins.length; i++) {
      seen += this.#bins[i] ?? 0
      if (seen >= target) return i === this.#bins.length - 1 ? this.#max : Math.min(this.#max, (i + 1) * this.#step)
    }
    return this.#max
  }

  clear(): void {
    this.#bins.fill(0)
    this.#count = 0
    this.#max = 0
    this.#sum = 0
  }
}
