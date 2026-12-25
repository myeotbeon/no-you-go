/**
 * Everything a round opens, it opens through a Scope. Closing the scope is the reset.
 *
 * A booth game is not judged by its first round but by its five-hundredth. The usual way to lose
 * the five-hundredth is a listener, timer or sound that a finished round forgot to put back.
 */
export type Release = () => void

interface Held {
  what: string
  release: Release
}

export class ScopeClosedError extends Error {
  constructor(scope: string, what: string) {
    super(`scope "${scope}" is closed; refused to open "${what}"`)
    this.name = 'ScopeClosedError'
  }
}

export class Scope {
  readonly name: string
  #held = new Set<Held>()
  #closed = false
  /** takes this scope off the list of the one it was opened from */
  #strike: Release = () => {}

  constructor(name: string) {
    this.name = name
  }

  get size(): number {
    return this.#held.size
  }

  get closed(): boolean {
    return this.#closed
  }

  /** Names of everything still open. Empty after a clean reset. */
  audit(): string[] {
    return [...this.#held].map((h) => `${this.name}/${h.what}`)
  }

  /** Takes responsibility for something that must be put back. Returns an early release. */
  hold(what: string, release: Release): Release {
    if (this.#closed) {
      release()
      throw new ScopeClosedError(this.name, what)
    }
    const held: Held = { what, release }
    this.#held.add(held)
    return () => {
      if (this.#held.delete(held)) release()
    }
  }

  listen<T extends Event = Event>(
    target: EventTarget,
    type: string,
    fn: (event: T) => void,
    options?: AddEventListenerOptions,
  ): Release {
    const handler = fn as EventListener
    target.addEventListener(type, handler, options)
    return this.hold(`listen:${type}`, () => target.removeEventListener(type, handler, options))
  }

  after(ms: number, fn: () => void): Release {
    const id = setTimeout(() => {
      done()
      fn()
    }, ms)
    const done = this.hold(`after:${ms}`, () => clearTimeout(id))
    return done
  }

  every(ms: number, fn: () => void): Release {
    const id = setInterval(fn, ms)
    return this.hold(`every:${ms}`, () => clearInterval(id))
  }

  frame(fn: (now: number) => void): Release {
    let id = 0
    const loop = (now: number): void => {
      id = requestAnimationFrame(loop)
      fn(now)
    }
    id = requestAnimationFrame(loop)
    return this.hold('frame', () => cancelAnimationFrame(id))
  }

  /** Resolves after ms, or never if the scope closes first. */
  wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.after(ms, resolve))
  }

  child(name: string): Scope {
    const scope = new Scope(`${this.name}/${name}`)
    // Whichever of the two closes it, it is off the list.
    scope.#strike = this.hold(`scope:${name}`, () => scope.close())
    return scope
  }

  /** Puts everything back, newest first. One failing release never blocks the others. */
  close(): void {
    if (this.#closed) return
    this.#closed = true
    this.#strike()
    const errors: unknown[] = []
    for (const held of [...this.#held].reverse()) {
      this.#held.delete(held)
      try {
        held.release()
      } catch (error) {
        errors.push(error)
      }
    }
    if (errors.length > 0) throw new AggregateError(errors, `scope "${this.name}" closed with errors`)
  }
}
