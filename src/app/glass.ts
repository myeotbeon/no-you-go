import type { Scope } from '../kernel/scope.ts'
import { setFace } from '../stage/bubble.ts'
import { forget } from '../stage/cel.ts'
import face from '../stage/caprasimo.woff2?inline'
import { H, W } from '../stage/stage.ts'

/** What everything is drawn on: always 1920 by 1080, however big the screen behind it is. */
export class Glass {
  readonly canvas: HTMLCanvasElement
  readonly #ctx: CanvasRenderingContext2D
  #scale = 1
  #around = ''

  private constructor(scope: Scope, canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.#ctx = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D
    this.#fit()
    scope.listen(window, 'resize', () => this.#fit())
    // The canvas on the page comes back by itself. Everything that was painted beforehand does not.
    scope.listen(canvas, 'contextrestored', forget)
  }

  static async open(scope: Scope): Promise<Glass> {
    document.fonts.add(await new FontFace('Caprasimo', `url(${face})`).load())
    setFace('Caprasimo')
    return new Glass(scope, document.querySelector('canvas') as HTMLCanvasElement)
  }

  /** The pen, back at the top left corner. */
  get pen(): CanvasRenderingContext2D {
    this.#ctx.setTransform(this.#scale, 0, 0, this.#scale, 0, 0)
    return this.#ctx
  }

  /** Not every screen is 16 by 9. The picture goes on as far as the glass does. */
  surround(above: string, below: string): void {
    const paint = innerWidth / innerHeight > W / H ? above : `linear-gradient(${above} 50%,${below} 50%)`
    if (paint !== this.#around) document.documentElement.style.background = this.#around = paint
  }

  #fit(): void {
    // Sharper than the picture was drawn is only slower.
    this.#scale = Math.min(1.25, Math.min(innerWidth / W, innerHeight / H) * devicePixelRatio)
    this.canvas.width = Math.round(W * this.#scale)
    this.canvas.height = Math.round(H * this.#scale)
  }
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
