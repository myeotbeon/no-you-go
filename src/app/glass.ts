import type { Scope } from '../kernel/scope.ts'
import { setFace } from '../stage/bubble.ts'
import { forget } from '../stage/cel.ts'
import face from '../stage/caprasimo.woff2?inline'
import { H, W } from '../stage/stage.ts'

/** How big the picture is that fills a window of this size. */
export type Shape = (width: number, height: number) => readonly [number, number]

/** What everything is drawn on: at a booth always 1920 by 1080, however big the screen behind it is. */
export class Glass {
  readonly canvas: HTMLCanvasElement
  readonly #ctx: CanvasRenderingContext2D
  readonly #shape: Shape
  #size: readonly [number, number] = [W, H]
  #scale = 1
  #around = ''
  readonly #page = document.querySelector('.aloud') as HTMLElement
  /** what the page says while nobody is playing */
  readonly #rules = this.#page.textContent
  #said = ''

  private constructor(scope: Scope, canvas: HTMLCanvasElement, shape: Shape) {
    this.canvas = canvas
    this.#shape = shape
    this.#ctx = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D
    this.#fit()
    scope.listen(window, 'resize', () => this.#fit())
    // The canvas on the page comes back by itself. Everything that was painted beforehand does not.
    scope.listen(canvas, 'contextrestored', forget)
  }

  static async open(scope: Scope, shape: Shape = () => [W, H]): Promise<Glass> {
    document.fonts.add(await new FontFace('Caprasimo', `url(${face})`).load())
    setFace('Caprasimo')
    return new Glass(scope, document.querySelector('canvas') as HTMLCanvasElement, shape)
  }

  /** The pen, back at the top left corner. */
  get pen(): CanvasRenderingContext2D {
    this.#ctx.setTransform(this.#scale, 0, 0, this.#scale, 0, 0)
    return this.#ctx
  }

  get size(): readonly [number, number] {
    return this.#size
  }

  /** Where on the picture a finger is. */
  under({ clientX, clientY }: { clientX: number; clientY: number }): readonly [number, number] {
    const [w, h] = this.#size
    const { left, top, width, height } = this.canvas.getBoundingClientRect()
    const scale = Math.min(width / w, height / h)
    return [(clientX - left - (width - w * scale) / 2) / scale, (clientY - top - (height - h * scale) / 2) / scale]
  }

  /** Not every screen is 16 by 9. The picture goes on as far as the glass does. */
  surround(above: string, below: string): void {
    // Beside the picture the ground is where it is in the picture. Above and below it, half and half is enough.
    const edge = innerWidth / innerHeight > W / H ? 91.5 : 50
    const paint = `linear-gradient(${above} ${edge}%,${below} ${edge}%)`
    if (paint !== this.#around) document.documentElement.style.background = this.#around = paint
  }

  /** All of this is one picture. Whoever cannot see it has the same thing in words, and a screen reader reads them out. */
  aloud(words: string): void {
    if (words !== this.#said) this.#page.textContent = (this.#said = words) || this.#rules
  }

  #fit(): void {
    // Sharper than the picture was drawn is only slower.
    const [w, h] = (this.#size = this.#shape(innerWidth, innerHeight))
    this.#scale = Math.min(1.25, Math.min(innerWidth / w, innerHeight / h) * devicePixelRatio)
    // Down, and not up: the last column of dots would only be painted halfway. The hundredth is for 1919.999.
    this.canvas.width = Math.floor(w * this.#scale + 0.01)
    this.canvas.height = Math.floor(h * this.#scale + 0.01)
  }
}

/** A phone that is held upright shows a picture as high as a thumb. */
export function askToTurn(): void {
  ;(document.querySelector('.turn') as HTMLElement).hidden = false
}

/** A screen that switches itself off at a booth is worse than a crash. */
export function stayAwake(scope: Scope): void {
  const ask = (): void => void navigator.wakeLock?.request('screen').catch(() => {})
  ask()
  scope.listen(document, 'visibilitychange', () => {
    if (!document.hidden) ask()
  })
}

export function fullScreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen().then(keepEscape).catch(() => {})
}

/** Whoever leans on Escape for long enough gets out of the full screen, and no page can stop that. The next key puts it back. */
export function staysFull(scope: Scope): () => void {
  const full = matchMedia('(display-mode: fullscreen)')
  let was = full.matches
  scope.listen(full, 'change', () => (was ||= full.matches))
  return () => {
    // A tab that somebody has made small again is supposed to be small.
    if (was && !full.matches && !document.fullscreenElement && !matchMedia('(display-mode: browser)').matches) fullScreen()
  }
}

/** Otherwise one visitor with a finger on Escape makes everything small again. Holding it down for two seconds still works. */
function keepEscape(): Promise<void> | undefined {
  return (navigator as { keyboard?: { lock(keys: string[]): Promise<void> } }).keyboard?.lock(['Escape'])
}
