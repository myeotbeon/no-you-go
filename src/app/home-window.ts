import { drawLeaf, drawSorry, type Leaf, leafFor, momentAt, within } from '../home/leaf.ts'
import { DIGITS, minuteOf } from '../home/number.ts'
import { Rerun } from '../home/rerun.ts'
import type { Scope } from '../kernel/scope.ts'
import { printed } from '../show/book.ts'
import { BUILD } from '../show/scenes.ts'
import { lengths } from '../sound/lines.ts'
import { Speaker } from '../sound/speaker.ts'
import { WALLPAPER } from '../wall/page.ts'
import { openAudio } from './audio.ts'
import { Glass } from './glass.ts'

/** Keeps the screen on, and lets go of it as soon as there is nothing left to see: it is somebody else's battery. */
function lamp(): (on: boolean) => void {
  let lock: Promise<WakeLockSentinel | null> | null = null
  return (on) => {
    if (on === (lock !== null)) return
    void lock?.then((held) => held?.release())
    lock = on ? (navigator.wakeLock?.request('screen').catch(() => null) ?? Promise.resolve(null)) : null
  }
}

/** What somebody sees who has pointed their phone at the code. Nothing is loaded for it, and nothing is sent. */
export async function openHome(app: Scope, digits: string): Promise<void> {
  let leaf: Leaf = leafFor(innerWidth, innerHeight)
  const glass = await Glass.open(app, (width, height) => {
    leaf = leafFor(width, height)
    return [leaf.w, leaf.h]
  })
  glass.surround(WALLPAPER, WALLPAPER)
  glass.canvas.style.cursor = 'pointer'
  // Another address, so that the way back leads to their minute again.
  const play = (): void => void (location.hash = '')
  const found = digits.length > DIGITS ? null : minuteOf(BigInt(digits))
  if (!found || found.build !== BUILD.slice(0, 4)) {
    const sorry = found ? 'The rules have changed since you played. Your minute would not come out the same.' : 'Part of the link is missing.'
    app.listen<PointerEvent>(glass.canvas, 'pointerup', (e) => {
      if (within(leaf.play, ...glass.under(e))) play()
    })
    glass.aloud(sorry)
    return void app.frame((now) => drawSorry(glass.pen, leaf, sorry, now))
  }

  const audio = openAudio()
  /** seconds of audio time at the beginning of the minute */
  let zero = 0
  const speaker = new Speaker(audio, (at) => zero + at / 1000)
  speaker.awake = false
  const rerun = new Rerun(found.take, lengths(), speaker)
  document.title = `${rerun.name}: No, you go.`
  glass.aloud(`${rerun.name}: ${printed(rerun.minute.height)} of nine clouds. Tap the picture, and their minute is played again.`)
  const sync = (): void => void (zero = audio.currentTime + 0.05 - rerun.t / 1000)

  /** Is there a finger on the chart, and which moment has it asked for? However often it reports, one look per picture is enough. */
  let winding = false
  let wanted: number | null = null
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
    wanted = momentAt(leaf, rerun, x)
  })
  app.listen<PointerEvent>(glass.canvas, 'pointermove', (e) => {
    if (winding) wanted = momentAt(leaf, rerun, glass.under(e)[0])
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

  const light = lamp()
  let last = 0
  app.frame((now) => {
    const dt = Math.min(100, now - (last || now))
    last = now
    if (wanted !== null) wind(wanted)
    wanted = null
    if (!winding) rerun.tick(dt)
    if (Math.abs(audio.currentTime + 0.05 - rerun.t / 1000 - zero) > 0.08) sync()
    light(speaker.awake && rerun.going && !rerun.over)
    drawLeaf(glass.pen, leaf, rerun, digits.length, rerun.over ? 'again' : !speaker.awake ? 'hear' : rerun.going ? '' : 'go', now)
    speaker.tend()
  })
}
