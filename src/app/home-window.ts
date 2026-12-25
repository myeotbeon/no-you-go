import { drawLeaf, drawSorry, type Leaf, leafFor, momentAt, within } from '../home/leaf.ts'
import { minuteOf } from '../home/number.ts'
import { Rerun } from '../home/rerun.ts'
import type { Scope } from '../kernel/scope.ts'
import { BUILD } from '../show/scenes.ts'
import { lengths } from '../sound/lines.ts'
import { Speaker } from '../sound/speaker.ts'
import { WALLPAPER } from '../wall/page.ts'
import { Glass } from './glass.ts'

/** What somebody sees who has pointed their telephone at the code. Nothing is loaded for it, and nothing is sent. */
export async function openHome(app: Scope, digits: string): Promise<void> {
  let leaf: Leaf = leafFor(innerWidth, innerHeight)
  const glass = await Glass.open(app, (width, height) => {
    leaf = leafFor(width, height)
    return [leaf.w, leaf.h]
  })
  glass.surround(WALLPAPER, WALLPAPER)
  glass.canvas.style.cursor = 'pointer'
  const play = (): void => {
    history.replaceState(null, '', location.pathname + location.search)
    location.reload()
  }
  const found = minuteOf(BigInt(digits))
  if (!found || found.build !== BUILD.slice(0, 4)) {
    const sorry = found ? 'The rules have changed since you played. Your minute would not come out the same.' : 'Some of the link is missing.'
    app.listen<PointerEvent>(glass.canvas, 'pointerup', (e) => {
      if (within(leaf.play, ...glass.under(e))) play()
    })
    return void app.frame((now) => drawSorry(glass.pen, leaf, sorry, now))
  }

  // Whoever has tapped to hear it wants to hear it, even if their telephone is not supposed to ring.
  const { audioSession } = navigator as { audioSession?: { type: string } }
  if (audioSession) audioSession.type = 'playback'
  const audio = new AudioContext({ latencyHint: 'interactive' })
  /** seconds of audio time at the beginning of the minute */
  let zero = 0
  const speaker = new Speaker(audio, (at) => zero + at / 1000)
  speaker.awake = false
  const rerun = new Rerun(found.take, lengths(), speaker)
  document.title = `${rerun.name}: No, you go.`
  const sync = (): void => void (zero = audio.currentTime + 0.05 - rerun.t / 1000)

  let winding = false
  const wind = (t: number): void => {
    rerun.wind(t)
    sync()
  }
  app.listen<PointerEvent>(glass.canvas, 'pointerdown', (e) => {
    e.preventDefault()
    const [x, y] = glass.under(e)
    if (!within(leaf.chart, x, y)) return
    winding = true
    glass.canvas.setPointerCapture(e.pointerId)
    wind(momentAt(leaf, rerun, x))
  })
  app.listen<PointerEvent>(glass.canvas, 'pointermove', (e) => {
    if (winding) wind(momentAt(leaf, rerun, glass.under(e)[0]))
  })
  app.listen(glass.canvas, 'pointercancel', () => (winding = false))
  app.listen<PointerEvent>(glass.canvas, 'pointerup', (e) => {
    // A browser keeps quiet until somebody has touched the page, and lifting the finger is what counts.
    const first = !speaker.awake
    speaker.awake = true
    void audio.resume().then(sync)
    if (winding) return void (winding = false)
    const [x, y] = glass.under(e)
    if (within(leaf.play, x, y)) return play()
    if (!within(leaf.screen, x, y)) return
    rerun.going = first || rerun.over || !rerun.going
    if (first || rerun.over) wind(0)
    else if (!rerun.going) speaker.silence(rerun.t)
  })
  // Not every browser takes a finger that is lifted for permission. A click is enough for all of them.
  app.listen(glass.canvas, 'click', () => {
    if (audio.state !== 'running') void audio.resume().then(sync)
  })
  // Nobody wants to hear it from inside their pocket.
  app.listen(document, 'visibilitychange', () => {
    if (!document.hidden) return
    rerun.going = false
    speaker.silence(rerun.t)
  })

  let last = 0
  app.frame((now) => {
    const dt = Math.min(100, now - (last || now))
    last = now
    if (!winding) rerun.tick(dt)
    if (Math.abs(audio.currentTime + 0.05 - rerun.t / 1000 - zero) > 0.08) sync()
    drawLeaf(glass.pen, leaf, rerun, digits.length, rerun.over ? 'again' : speaker.awake ? '' : 'hear', now)
    speaker.tend()
  })
}
