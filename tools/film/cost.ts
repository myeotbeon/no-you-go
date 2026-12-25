/**
 * What one frame costs, painting included. Reading one pixel back makes the browser finish everything first,
 * so the clock also counts what the graphics chip does. Then again without the strokes, without the text and so on.
 */
export function cost(ctx: CanvasRenderingContext2D, frame: () => void, frames = 40): string {
  const nothing = (): void => {}
  const time = (without?: 'fill' | 'stroke' | 'fillText' | 'strokeText' | 'drawImage' | 'clip'): number => {
    const own = ctx as unknown as Record<string, unknown>
    if (without) own[without] = nothing
    const laps: number[] = []
    for (let i = 0; i < frames; i++) {
      const began = performance.now()
      frame()
      ctx.getImageData(0, 0, 1, 1)
      laps.push(performance.now() - began)
    }
    if (without) delete own[without]
    return laps.sort((a, b) => a - b)[frames >> 1] as number
  }
  time()
  const all = time()
  const parts = (['fill', 'stroke', 'fillText', 'strokeText', 'drawImage', 'clip'] as const).map((part) => `${part} ${(all - time(part)).toFixed(1)}`)
  return `${all.toFixed(1)} ms a frame; of that ${parts.join(', ')}`
}
