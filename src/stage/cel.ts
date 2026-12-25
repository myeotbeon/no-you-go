export type Frame = readonly [left: number, top: number, width: number, height: number]

let age = 0
/** The graphics chip has lost everything that was ever painted. It does when its driver starts again, and nobody tells the sheets. */
export const forget = (): void => void age++

/** A sheet that is painted once and from then on only laid down, until it has to look different or has been forgotten. */
export class Print {
  readonly #size: readonly [number, number]
  readonly #solid: boolean
  #sheet: OffscreenCanvas | undefined
  #key = ''
  #age = 0

  constructor(width: number, height: number, solid = false) {
    this.#size = [width, height]
    this.#solid = solid
  }

  /** Is it there, and does it look like this? */
  is(key: string): boolean {
    return this.#sheet !== undefined && this.#age === age && this.#key === key
  }

  /** @param patience if there is one at all, it may stay as it is for another frame */
  of(key: string, paint: (pen: CanvasRenderingContext2D) => void, patience = false): OffscreenCanvas {
    if (this.is(patience ? this.#key : key)) return this.#sheet as OffscreenCanvas
    this.#key = key
    this.#age = age
    const sheet = (this.#sheet = new OffscreenCanvas(...this.#size))
    paint(sheet.getContext('2d', { alpha: !this.#solid }) as unknown as CanvasRenderingContext2D)
    return sheet
  }
}

/**
 * In a hand-drawn film nobody paints a figure twice that has not moved. It stays on its transparent sheet, the cel,
 * and the camera takes the next frame. The same here: a figure costs 3 ms to paint and a tenth of that to lay down,
 * and there are five of them, on two screens.
 */
export class Cel {
  #sheet: OffscreenCanvas | undefined
  #pen: CanvasRenderingContext2D | undefined
  #key: string | undefined
  #scale = 0
  #age = 0
  readonly #solid: boolean

  /** @param solid nothing behind it will ever show through */
  constructor(solid = false) {
    this.#solid = solid
  }

  /** The next time it has to be painted again, whatever anybody says. */
  wipe(): void {
    this.#key = undefined
  }

  /**
   * Lays the cel down. If the key says that it should look different by now, it is painted first,
   * unless somebody asks for a little patience: then it may stay as it is for another frame.
   */
  lay(ctx: CanvasRenderingContext2D, key: string, [left, top, width, height]: Frame, paint: (pen: CanvasRenderingContext2D) => void, patience = false): void {
    const { a: scale, e, f } = ctx.getTransform()
    const [w, h] = [Math.ceil(width * scale), Math.ceil(height * scale)]
    if (this.#age !== age) {
      this.#age = age
      this.#sheet = this.#key = undefined
    }
    if (this.#key === undefined || this.#scale !== scale || (key !== this.#key && !patience)) {
      this.#key = key
      this.#scale = scale
      let sheet = this.#sheet
      if (!sheet || sheet.width < w || sheet.height < h) {
        sheet = this.#sheet = new OffscreenCanvas(Math.max(w, sheet?.width ?? 0), Math.max(h, sheet?.height ?? 0))
        this.#pen = sheet.getContext('2d', { alpha: !this.#solid }) as unknown as CanvasRenderingContext2D
      }
      const pen = this.#pen as CanvasRenderingContext2D
      pen.setTransform(1, 0, 0, 1, 0, 0)
      pen.clearRect(0, 0, sheet.width, sheet.height)
      pen.setTransform(scale, 0, 0, scale, -left * scale, -top * scale)
      pen.save()
      paint(pen)
      pen.restore()
    }
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    // On whole pixels: half a pixel to the side and every line is soft.
    ctx.drawImage(this.#sheet as OffscreenCanvas, 0, 0, w, h, Math.round(e + left * scale), Math.round(f + top * scale), w, h)
    ctx.restore()
  }
}
