import type { Scope } from '../kernel/scope.ts'
import type { Meter } from '../kernel/meter.ts'
import type { Book } from '../show/book.ts'
import type { Button } from '../show/booth.ts'
import { csv, summary } from '../show/daybook.ts'
import { addressOf } from '../home/address.ts'
import { numberOf } from '../home/number.ts'
import { type Modules, qr } from '../home/qr.ts'
import { BUILD } from '../show/scenes.ts'
import { NAMES } from '../sim/cast.ts'
import { fullScreen } from './glass.ts'
import './staff.css'

export interface Backstage {
  readonly book: Book
  readonly frames: Meter
  /** running, or still waiting for the first touch */
  readonly sound: () => string
  volume: number
  /** where this file can be opened on the web, or nothing */
  home: string
  /** is the second screen there? */
  readonly wall: () => boolean
  /** things that went wrong and were put right again without anybody noticing */
  readonly troubles: readonly string[]
  /** the board starts again, or records have been added */
  changed(): void
  beep(): void
}

/** A minute in which nobody touches a key. That is all it takes to see whether an address is right. */
const TRIAL = numberOf({ seed: '00000000c0de', seats: NAMES.slice(0, 5).map((who, seat) => ({ who, person: seat === 2, key: 'YOU' })), presses: [] }, BUILD)

/** Without a hand on the mouse for this long, the panel closes by itself, ms. */
const LEFT_OPEN = 120_000

/** Only grows the elements it is asked for. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}

/** One squad, two squads. */
const some = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`

function save(scope: Scope, name: string, type: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  scope.hold(name, () => URL.revokeObjectURL(url))
  el('a', { href: url, download: name }).click()
}

/** So many dots for every module, and the white edge that a camera needs. */
const DOTS = 5
function print(canvas: HTMLCanvasElement, code: Modules): void {
  canvas.width = canvas.height = (code.length + 8) * DOTS
  const pen = canvas.getContext('2d') as CanvasRenderingContext2D
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.fillStyle = '#17120f'
  code.forEach((row, y) => row.forEach((dark, x) => dark && pen.fillRect((x + 4) * DOTS, (y + 4) * DOTS, DOTS, DOTS)))
}

/** Behind the curtain. A right click opens it, or Ctrl, Alt and S together: visitors have no mouse, and three hands are never that lucky. */
export class Staff {
  readonly #dialog = el('dialog', { className: 'staff', ariaLabel: 'Behind the curtain' })
  readonly #backstage: Backstage
  readonly #scope: Scope
  readonly #down = new Map<string, string>()
  #most = 0
  #inside: Scope | null = null

  constructor(scope: Scope, backstage: Backstage) {
    this.#scope = scope
    this.#backstage = backstage
    document.body.append(this.#dialog)
    scope.hold('staff panel', () => this.#dialog.remove())
    scope.listen<KeyboardEvent>(window, 'keydown', (e) => {
      if (e.code !== 'KeyS' || !e.ctrlKey || !e.altKey) return
      e.preventDefault()
      this.show()
    })
    scope.listen<PointerEvent>(window, 'contextmenu', (e) => {
      e.preventDefault()
      // A finger that rests on the glass asks for the menu as well, and here every finger does.
      if (e.pointerType === 'mouse') this.show()
    })
    scope.listen(this.#dialog, 'close', () => {
      this.#inside?.close()
      this.#inside = null
      this.#down.clear()
    })
  }

  get open(): boolean {
    return this.#dialog.open
  }

  /** While the panel is open, every key only counts for the keyboard test. */
  press({ id, label }: Button): void {
    this.#down.set(id, label)
    this.#most = Math.max(this.#most, this.#down.size)
  }

  release(id: string): void {
    this.#down.delete(id)
  }

  show(): void {
    if (this.open) return
    this.#most = 0
    this.#inside = this.#scope.child('staff')
    this.#dialog.replaceChildren(...this.#page(this.#inside))
    this.#dialog.showModal()
  }

  close(): void {
    this.#dialog.close()
  }

  #page(scope: Scope): Node[] {
    const { book, frames, volume } = this.#backstage
    const day = new Date().toLocaleDateString('sv')
    const button = (text: string, onclick: () => void, className = ''): HTMLButtonElement => el('button', { type: 'button', textContent: text, onclick, className })
    const line = (name: string, ...what: (Node | string)[]): [HTMLElement, HTMLElement] => [el('dt', { textContent: name }), el('dd', {}, ...what)]

    const sound = el('span')
    const slider = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(volume), ariaLabel: 'Loudness' })
    slider.oninput = () => (this.#backstage.volume = Number(slider.value))
    const picture = el('dd')
    const wall = el('dd')
    const disk = el('dd')
    const keys = el('dd')
    const troubles = el('dd')
    const home = el('input', { type: 'text', inputMode: 'url', value: this.#backstage.home, placeholder: 'https://', ariaLabel: 'Address of this game on the web', spellcheck: false })
    const code = el('span')
    const trial = el('canvas')
    const sayCode = (): void => {
      const { home: address } = this.#backstage
      const modules = address ? qr(`${address}#`, String(TRIAL)) : null
      trial.hidden = modules === null
      if (modules) print(trial, modules)
      code.className = ''
      code.textContent = modules ? ' Every result has a QR code that opens this page on a phone. Try it with this one: it should start to play.' : ' Results have no QR code yet. Put no-you-go.html on the web, and type its address here.'
    }
    sayCode()
    home.onchange = () => {
      const address = addressOf(home.value)
      if (address === null) {
        code.className = 'bad'
        code.textContent = ' That is not an address with https.'
        return
      }
      this.#backstage.home = address
      home.value = this.#backstage.home
      sayCode()
      // Otherwise it goes on listening, and the next five keys end up in the address.
      home.blur()
    }
    const tell = (): void => {
      sound.textContent = `${this.#backstage.sound()} `
      picture.textContent = frames.count < 60 ? 'measuring' : `${(1000 / frames.quantile(0.5)).toFixed(0)} frames a second; one in a hundred took longer than ${frames.quantile(0.99).toFixed(0)} ms`
      wall.textContent = this.#backstage.wall() ? 'connected' : 'not open'
      const onDisk = book.ledger.health === 'disk'
      disk.className = onDisk ? '' : 'bad'
      disk.textContent = onDisk ? `${some(book.today.length, 'squad')} today, ${book.ledger.size} in all, saved on this computer` : 'NOT SAVED. This is a private window, or the disk is full. The game keeps trying. Press Save everything before you close it.'
      keys.textContent = this.#down.size > 0 ? `${[...this.#down.values()].join(', ')}. Most at once: ${this.#most}` : `Hold down five keys at the same time. Most at once: ${this.#most}`
      troubles.textContent = this.#backstage.troubles.length === 0 ? 'none' : `restarted itself ${some(this.#backstage.troubles.length, 'time')}, last because of: ${this.#backstage.troubles.at(-1)}`
    }
    tell()
    scope.every(200, tell)
    // Somebody has walked away and left it open, and the next squad is standing in front of it.
    let touched = performance.now()
    scope.listen(window, 'pointermove', () => (touched = performance.now()))
    scope.every(1000, () => performance.now() - touched > LEFT_OPEN && this.close())

    const file = el('input', { type: 'file', accept: '.json', hidden: true })
    const added = el('span')
    file.onchange = async () => {
      const [first] = file.files ?? []
      if (!first) return
      added.textContent = await first.text().then((text) => book.ledger.merge(text)).then((n) => `${some(n, 'squad')} added.`, () => 'That is not a day from this game.')
      this.#backstage.changed()
    }

    const fresh = button('Start a new board', () => {
      if (fresh.textContent === 'Start a new board') {
        fresh.textContent = 'Everybody starts from zero? Press again'
        scope.after(4000, () => (fresh.textContent = 'Start a new board'))
        return
      }
      fresh.textContent = 'The board is empty'
      book.wipe()
      this.#backstage.changed()
      tell()
    }, 'plain')

    return [
      el('h1', { textContent: 'Behind the curtain' }),
      el('p', { textContent: 'For the staff. Escape closes it. A right click opens it again, and so do Ctrl, Alt and S together.' }),
      el('dl', {},
        ...line('Sound', sound, slider, ' ', button('Try it', () => this.#backstage.beep(), 'plain')),
        ...line('Keyboard').map((node, i) => (i === 1 ? keys : node)),
        ...line('Picture').map((node, i) => (i === 1 ? picture : node)),
        ...line('Second screen').map((node, i) => (i === 1 ? wall : node)),
        ...line('Take it home', home, code, trial),
        ...line('Memory').map((node, i) => (i === 1 ? disk : node)),
        ...line('Trouble').map((node, i) => (i === 1 ? troubles : node)),
      ),
      el('h2', { textContent: 'Set up' }),
      el('div', { className: 'row' },
        // Without an opener the browser gives it a process of its own, and nothing the wall does can hold up a key on the stage.
        button('Open the second screen', () => void window.open(`${location.href.split('#')[0]}#wall`, '_blank', 'popup,noopener,width=1280,height=720')),
        button('Full screen', fullScreen),
        fresh,
        button('Done', () => this.close()),
      ),
      el('h2', { textContent: 'The day' }),
      ...this.#day(),
      el('div', { className: 'row' },
        button('Save for a spreadsheet', () => save(scope, `no-you-go ${day}.csv`, 'text/csv', csv(book.ledger.since(0)))),
        button('Save everything', () => save(scope, `no-you-go ${day}.json`, 'application/json', book.ledger.toFile())),
        button('Add the day of another computer', () => file.click(), 'plain'), file, added,
      ),
    ]
  }

  #day(): Node[] {
    const s = summary(this.#backstage.book.lastDay)
    if (s.squads === 0) return [el('p', { textContent: 'Nobody has played yet.' })]
    const most = Math.max(...s.hours.map((h) => h.squads))
    return [
      el('p', { textContent: `${some(s.squads, 'squad')}, ${some(s.people, 'person', 'people')}. Half of them got above ${s.middle.toFixed(1)}, the best ${s.best.toFixed(1)}. ${Math.round(100 * s.beatTheBox)}% did better than a cardboard box. ${some(s.unheard, 'thing was', 'things were')} never heard.` }),
      el('div', { className: 'hours', title: 'squads in every hour' }, ...s.hours.map(({ hour, squads }) => {
        const bar = el('i')
        bar.style.height = `${Math.round((78 * squads) / most)}px`
        return el('div', {}, String(squads), bar, `${hour}:00`)
      })),
      el('p'),
    ]
  }
}
