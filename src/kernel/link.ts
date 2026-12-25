import type { Scope } from './scope'

/**
 * Stage and wall are two windows of the same file on the same computer. The stage owns the truth;
 * the wall only shows it. The wall can be closed, reloaded or plugged in at noon: it asks for the
 * whole picture and gets it, so no message is ever important enough to be missed.
 *
 * Somebody may have the game open twice. Then only the window that was touched last talks to the wall,
 * and listens to it. The other one holds its tongue until it is touched, or until the first one is gone.
 *
 * S is the whole picture, E something that happened, W the one thing the wall may say back.
 */
type Wire<S, E, W> =
  | { kind: 'hello' }
  /** the wall is still there */
  | { kind: 'here' }
  | { kind: 'word'; word: W }
  | ((
    | { kind: 'state'; seq: number; state: S }
    | { kind: 'event'; seq: number; event: E }
    | { kind: 'beat'; seq: number }
  ) & { touched: number })

export interface Channel {
  postMessage(message: unknown): void
  close(): void
  onmessage: ((event: MessageEvent) => void) | null
}

export type OpenChannel = (name: string) => Channel

/** Where a page may not talk to other windows, there is no second screen. Everything else goes on. */
const browserChannel: OpenChannel = (name) => {
  try {
    return new BroadcastChannel(name)
  } catch {
    return { postMessage() {}, close() {}, onmessage: null }
  }
}

export const BEAT_MS = 1000
/** Three missed beats and the wall admits it has lost the stage. */
export const LOST_MS = 3500

export class StageLink<S, E, W = never> {
  readonly #channel: Channel
  readonly #look: () => S
  #seq = 0
  /** when somebody last touched this window, or when it was opened, ms since the epoch. A browser that opens two at once gets no tie out of it. */
  #touched = Date.now() + Math.random()
  /** the latest touch that another window has told us about */
  #latest = 0
  /** when a window that was touched later than this one was last heard, by a clock that nobody can put back */
  #outranked = -Infinity

  /**
   * @param look the whole picture, as it is at the moment somebody asks for it
   * @param seen called whenever there is a sign of life from a wall, with whatever it had to say
   */
  constructor(scope: Scope, name: string, look: () => S, seen: (word?: W) => void = () => {}, open: OpenChannel = browserChannel) {
    this.#look = look
    this.#channel = open(name)
    scope.hold('link', () => this.#channel.close())
    this.#channel.onmessage = (message) => {
      const wire = message.data as Wire<S, E, W>
      if ('touched' in wire) {
        // That was not a wall. It was the same game in another window.
        this.#latest = Math.max(this.#latest, wire.touched)
        if (wire.touched > this.#touched) this.#outranked = performance.now()
        return
      }
      if (this.#silent) return
      if (wire.kind === 'word') seen(wire.word)
      else seen()
      if (wire.kind === 'hello') this.#send({ kind: 'state', seq: this.#seq, state: look() })
    }
    scope.every(BEAT_MS, () => this.#send({ kind: 'beat', seq: this.#seq }))
    this.publish()
  }

  get #silent(): boolean {
    return performance.now() - this.#outranked < LOST_MS
  }

  /** Somebody has touched this window. If the wall was showing another one, it shows this one now. */
  touch(): void {
    this.#touched = Math.max(Date.now(), this.#touched, this.#latest + 1)
    if (!this.#silent) return
    this.#outranked = -Infinity
    this.publish()
  }

  /** Everything has changed: show it again. */
  publish(): void {
    this.#send({ kind: 'state', seq: ++this.#seq, state: this.#look() })
  }

  emit(event: E): void {
    this.#send({ kind: 'event', seq: ++this.#seq, event })
  }

  #send(message: { kind: 'state'; seq: number; state: S } | { kind: 'event'; seq: number; event: E } | { kind: 'beat'; seq: number }): void {
    if (!this.#silent) this.#channel.postMessage({ ...message, touched: this.#touched } satisfies Wire<S, E, W>)
  }
}

export interface WallHandlers<S, E> {
  state(state: S): void
  event(event: E): void
  /** false when the stage has gone quiet, true when it is back */
  live(live: boolean): void
}

export class WallLink<S, E, W = never> {
  readonly #channel: Channel
  #seq = -1
  #heardAt: number
  #live = false

  constructor(
    scope: Scope,
    name: string,
    handlers: WallHandlers<S, E>,
    now: () => number,
    open: OpenChannel = browserChannel,
  ) {
    const channel = (this.#channel = open(name))
    scope.hold('link', () => channel.close())
    this.#heardAt = now()
    const hello = (): void => channel.postMessage({ kind: 'hello' } satisfies Wire<S, E, W>)
    channel.onmessage = (message) => {
      const wire = message.data as Wire<S, E, W>
      if (wire.kind === 'hello' || wire.kind === 'here' || wire.kind === 'word') return
      this.#heardAt = now()
      if (!this.#live) {
        this.#live = true
        handlers.live(true)
      }
      if (wire.kind === 'state') {
        this.#seq = wire.seq
        handlers.state(wire.state)
        return
      }
      const expected = wire.kind === 'event' ? this.#seq + 1 : this.#seq
      if (wire.seq !== expected) {
        hello()
        return
      }
      this.#seq = wire.seq
      if (wire.kind === 'event') handlers.event(wire.event)
    }
    scope.every(BEAT_MS, () => {
      channel.postMessage({ kind: 'here' } satisfies Wire<S, E, W>)
      if (now() - this.#heardAt < LOST_MS) return
      if (this.#live) {
        this.#live = false
        handlers.live(false)
      }
      hello()
    })
    hello()
  }

  say(word: W): void {
    this.#channel.postMessage({ kind: 'word', word } satisfies Wire<S, E, W>)
  }
}
