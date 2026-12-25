import { setFace } from '../../src/stage/bubble.ts'
import face from '../../src/stage/caprasimo.woff2?inline'

/** What the address of the page asks for */
export const q = new URLSearchParams(location.search)
export const num = (key: string, or: number): number => Number(q.get(key) ?? or)

/** An empty sheet, and the right letters to print on it */
export async function paper(): Promise<CanvasRenderingContext2D> {
  document.fonts.add(await new FontFace('Caprasimo', `url(${face})`).load())
  setFace('Caprasimo')
  return (document.getElementById('c') as HTMLCanvasElement).getContext('2d', { alpha: false, willReadFrequently: false }) as CanvasRenderingContext2D
}
