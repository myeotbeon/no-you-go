import type { Scope } from '../kernel/scope.ts'
import type { Button } from '../show/booth.ts'
import type { Seat } from '../sim/channel.ts'
import { SEAT_X } from '../stage/stage.ts'
import type { Glass } from './glass.ts'

export interface Hands {
  press(button: Button, at: number): void
  release(id: string, at: number): void
  /** somebody has tried one of the keys that cannot be anybody's */
  dud?(at: number): void
}

/** Keys that Windows or the browser wants for itself. Five times Shift opens a window, and then the booth is closed. */
const NOT_YOURS = /^(Shift|Control|Alt|Meta|OS|F\d|Escape|Tab|CapsLock|NumLock|ScrollLock|PrintScreen|Pause|ContextMenu|Fn|Power|Audio|Media|Browser|Launch|Lang|Convert|NonConvert|KanaMode)/

const ROWS = [
  ['Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'Backspace'],
  ['Tab', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight', 'Backslash'],
  ['CapsLock', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Enter'],
  ['ShiftLeft', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash', 'ShiftRight'],
]
const NAMED: Record<string, string> = { Space: 'SPACE', Enter: 'ENTER', Backspace: 'BACK', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', ArrowUp: 'UP', ArrowDown: 'DOWN', Delete: 'DEL', Insert: 'INS', Home: 'HOME', End: 'END', PageUp: 'PG UP', PageDown: 'PG DN', NumpadEnter: 'ENTER', NumpadAdd: '+', NumpadSubtract: 'MINUS', NumpadMultiply: '*', NumpadDivide: '/', NumpadDecimal: 'DOT' }
/** A dot in the middle of a cap is not something to look for on a keyboard. The o with a stroke, the ae and the sharp s have no simpler letter inside them. */
const SPOKEN: Record<string, string> = { '.': 'DOT', ',': 'COMMA', "'": 'QUOTE', '-': 'MINUS', '\u00f8': 'O', '\u00e6': 'AE', '\u00df': 'SS' }
/** what is printed there on most keyboards, for the ones with another alphabet on them */
const PRINTED: Record<string, string> = { Semicolon: ';', Quote: 'QUOTE', Comma: 'COMMA', Period: 'DOT', Slash: '/', Backslash: '\\', IntlBackslash: '\\', BracketLeft: '[', BracketRight: ']', Backquote: '`', Minus: 'MINUS', Equal: '=' }

/** Where a key lies, 0 left to 1 right, so that people sit the way they stand. */
export function place(code: string): number {
  if (code === 'Space') return 0.3
  for (const row of ROWS) {
    const i = row.indexOf(code)
    if (i >= 0) return (0.66 * (i + 0.5)) / row.length
  }
  return code.startsWith('Numpad') ? 0.92 : 0.77
}

export function label(code: string, key: string): string {
  const small = key.toLowerCase()
  const known = NAMED[code] ?? SPOKEN[small]
  if (known) return known
  // Letters with something on top lose it: they have to fit into the alphabet of the code that people take home.
  const plain = key.length === 1 ? small.normalize('NFD').charAt(0) : ''
  if (/^[!-~]$/.test(plain)) return plain.toUpperCase()
  return PRINTED[code] ?? code.replace(/^(Key|Digit|Numpad)/, '').toUpperCase().slice(0, 6)
}

/** Passes everything on once: no press without a release, no release without a press. */
class Grip implements Hands {
  readonly #hands: Hands
  readonly #held = new Set<string>()
  constructor(hands: Hands) {
    this.#hands = hands
  }
  press(button: Button, at: number): void {
    if (this.#held.has(button.id)) return
    this.#held.add(button.id)
    this.#hands.press(button, at)
  }
  release(id: string, at: number): void {
    if (this.#held.delete(id)) this.#hands.release(id, at)
  }
  letGo(at: number): void {
    for (const id of [...this.#held]) this.release(id, at)
  }
}

const windowIs = (mode: 'browser' | 'fullscreen'): boolean => matchMedia(`(display-mode: ${mode})`).matches

/** Times come from the event itself, not from when we got round to it: a hundredth of a second is the difference between first and sorry. */
export function listenToKeys(scope: Scope, hands: Hands): void {
  const grip = new Grip(hands)
  const letGo = (): void => grip.letGo(performance.now())
  scope.listen<KeyboardEvent>(window, 'keydown', (e) => {
    // The one thing there is to type, behind the curtain.
    if (e.target instanceof HTMLInputElement && e.target.type === 'text') return
    const dud = NOT_YOURS.test(e.code) || e.code === ''
    const tab = windowIs('browser')
    // A tab belongs to the browser as well, and its shortcuts stay what they are. A window of its own is the booth:
    // nothing that a visitor leans on may print it, close it, or take the keys away from the other four.
    const forTab = tab && (dud || e.ctrlKey || e.metaKey || e.altKey)
    // Only the staff can still close their panel, close the game, and make it fill the screen again.
    const forStaff = e.code === 'Escape' || (e.altKey && e.code === 'F4') || (e.metaKey && e.code === 'KeyQ') || (e.code === 'F11' && !windowIs('fullscreen'))
    if (!forStaff && !forTab) e.preventDefault()
    // One hand on Ctrl does not silence the others. Command is different: until it is up, a Mac tells nobody which keys have gone up.
    if (e.repeat || e.metaKey) return
    if (!dud) grip.press({ id: `key:${e.code}`, label: label(e.code, e.key), x: place(e.code) }, e.timeStamp)
    else if (!tab || !/^(F\d|PrintScreen)/.test(e.code)) hands.dud?.(e.timeStamp)
  })
  scope.listen<KeyboardEvent>(window, 'keyup', (e) => grip.release(`key:${e.code}`, e.timeStamp))
  // A key that goes up while another window is in front never tells us.
  scope.listen(window, 'blur', letGo)
  scope.listen(window, 'pagehide', letGo)
  scope.listen(document, 'visibilitychange', () => {
    if (document.hidden) letGo()
  })
}

/** The longest sentence takes 1.7 seconds. Whatever has been on a chair for longer than this is a hand that rests there. */
const RESTS_AFTER = 2000
/** Below this there is no chair any more, only a strip to hold. */
const STRIP = 1000

/**
 * A finger or a mouse on a chair.
 *
 * @param had the chairs that the strip belongs to, if there is one
 * @param sing whether they are all holding on together: then a hand is as good as a finger
 */
export function listenToFingers(scope: Scope, glass: Pick<Glass, 'canvas' | 'under'>, hands: Hands, had: () => readonly Seat[] = () => [], sing = () => false): void {
  const grip = new Grip(hands)
  const fingers = new Map<number, { id: string; at: number }>()
  const touched = (chair: string): boolean => [...fingers.values()].some(({ id }) => id === chair)
  let inFrontAt = -Infinity
  scope.listen(window, 'focus', () => (inFrontAt = performance.now()))
  scope.listen<PointerEvent>(glass.canvas, 'pointerdown', (e) => {
    // The click that brings the window to the front is not somebody who wants to play.
    if (e.pointerType === 'mouse' && (e.button !== 0 || e.timeStamp - inFrontAt < 300)) return
    e.preventDefault()
    const [x, y] = glass.under(e)
    const far = (seat: Seat): number => Math.abs((SEAT_X[seat] as number) - x)
    const theirs = y > STRIP ? had() : []
    const seat = (theirs.length > 0 ? theirs : [...SEAT_X.keys()]).reduce((best, each) => (far(each) < far(best) ? each : best))
    // There is one mouse, and it is one person wherever it clicks. A finger is whoever sits in the chair under it.
    const button: Button = e.pointerType === 'mouse' ? { id: 'mouse', label: 'CLICK', x: seat / 4 } : { id: `touch:${seat}`, label: `P${seat + 1}`, x: seat / 4, seat, y }
    // The finger that comes down next to a hand is the one that means it.
    for (const [pointer, { id, at }] of fingers) if (id === button.id && e.timeStamp - at > RESTS_AFTER && !sing()) fingers.delete(pointer)
    if (!touched(button.id)) grip.release(button.id, e.timeStamp)
    fingers.set(e.pointerId, { id: button.id, at: e.timeStamp })
    grip.press(button, e.timeStamp)
  })
  const lift = (e: PointerEvent): void => {
    const id = fingers.get(e.pointerId)?.id
    if (!id) return
    fingers.delete(e.pointerId)
    // Some people need two fingers for one chair.
    if (!touched(id)) grip.release(id, e.timeStamp)
  }
  scope.listen<PointerEvent>(window, 'pointerup', lift)
  scope.listen<PointerEvent>(window, 'pointercancel', lift)
}

const PAD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT']

/** What is pressed on one pad right now. Every button is somebody: most of the time it is not a pad at all, but a box with five big buttons on a table. */
export const pressed = ({ index, mapping, buttons }: Pick<Gamepad, 'index' | 'mapping' | 'buttons'>): Button[] =>
  buttons.flatMap((b, i) => (b.pressed ? [{ id: `pad:${index}:${i}`, label: (mapping === 'standard' && PAD[i]) || `B${i + 1}`, x: 0.9 + i / 200 }] : []))

/** Pads do not send events; somebody has to look, once a frame. */
export function watchPads(hands: Hands): () => void {
  const grip = new Grip(hands)
  let before: string[] = []
  return () => {
    const now = [...(navigator.getGamepads?.() ?? [])].flatMap((pad) => (pad ? pressed(pad) : []))
    for (const button of now) grip.press(button, performance.now())
    for (const id of before) if (!now.some((button) => button.id === id)) grip.release(id, performance.now())
    before = now.map((button) => button.id)
  }
}
