import { Ledger } from '../kernel/ledger.ts'
import { Meter } from '../kernel/meter.ts'
import { dice } from '../kernel/rng.ts'
import type { Scope } from '../kernel/scope.ts'
import type { Booth } from '../show/booth.ts'
import { Book, isEntry } from '../show/book.ts'
import { Show } from '../show/show.ts'
import type { Seat } from '../sim/channel.ts'
import { lengths } from '../sound/lines.ts'
import { Speaker } from '../sound/speaker.ts'
import { drawAside, drawInvite } from '../stage/results.ts'
import { Stage } from '../stage/stage.ts'
import { Lookout } from '../wall/sight.ts'
import { openAudio } from './audio.ts'
import { type Hands, listenToFingers, listenToKeys, watchPads } from './buttons.ts'
import { recall, remember } from './drawer.ts'
import { askToTurn, Glass, stayAwake, staysFull } from './glass.ts'
import { Staff } from './staff.ts'

declare const __HOME__: string
const VOLUME = 'no-you-go volume'
const WIPED = 'no-you-go new board'
const HOME = 'no-you-go home'
/** Where a visitor can open this same file later: where the staff say, where it came from, or where it was built for. */
const homeNow = (): string => recall(HOME) || (location.protocol === 'https:' ? location.href.split('#')[0] as string : __HOME__)

/** The window people play in. */
export async function openStage(app: Scope): Promise<void> {
  const glass = await Glass.open(app)
  const audio = openAudio()
  /** The sound card has its own clock, and the two drift apart. Seconds of audio time at millisecond zero of the page. */
  let zero = audio.currentTime - performance.now() / 1000
  const speaker = new Speaker(audio, (at) => zero + at / 1000)
  speaker.master = Number(recall(VOLUME) || 1)
  // A browser keeps a page quiet until somebody touches it, and a sound card can go to sleep in the middle of the day.
  // The next key wakes it up. Nothing is saved up in the meantime: nobody wants to hear all of that at once.
  speaker.awake = audio.state === 'running'
  let askedAt = -Infinity
  // Some browsers only take a finger for a touch when it is lifted again.
  for (const kind of ['keydown', 'pointerdown', 'pointerup', 'click'] as const) {
    app.listen(window, kind, () => {
      if (audio.state === 'running') return
      askedAt = performance.now()
      speaker.awake = true
      void audio.resume()
    }, { capture: true })
  }

  const booth: Booth = {
    stage: new Stage(),
    ears: speaker,
    lengths: lengths(),
    book: new Book(await Ledger.open('squads', isEntry), Date.now, { read: () => Number(recall(WIPED)), write: (at) => remember(WIPED, String(at)) }),
    seed: dice,
    get home() {
      return homeNow() || undefined
    },
    get wall() {
      return performance.now() - wallAt < 3000
    },
  }
  booth.stage.touch = matchMedia('(pointer: coarse)').matches
  askToTurn()
  const { ledger } = booth.book
  app.every(30_000, () => void ledger.flush())
  let show = new Show(booth, performance.now())
  let wallAt = -Infinity
  /** when the keyboard was last known to be talking to one of the two windows */
  let frontAt = performance.now()
  const lookout = new Lookout(app, booth.book, show.scene, booth.stage.chairs, () => performance.now(), (stray) => {
    const now = (wallAt = performance.now())
    if (!stray) return
    if ('settled' in stray) return staff.close()
    frontAt = now
    if ('front' in stray) return
    const at = stray.at - performance.timeOrigin
    const fair = Math.abs(now - at) < 100 ? Math.min(at, now) : now
    if ('press' in stray) hands.press(stray.press, fair)
    else hands.release(stray.release, fair)
  })
  // The game may be open twice. The second screen belongs to the window that somebody has touched last.
  for (const kind of ['keydown', 'pointerdown'] as const) app.listen(window, kind, () => lookout.touch(), { capture: true })
  const troubles: string[] = []
  const frames = new Meter(0.5, 200)
  const staff = new Staff(app, {
    book: booth.book, frames, troubles,
    sound: () => (audio.state === 'running' ? `on, ${Math.round(1000 * (audio.baseLatency + (audio.outputLatency || 0)))} ms behind the picture` : 'silent until somebody presses a key'),
    get volume() {
      return speaker.master
    },
    set volume(level) {
      speaker.master = level
      remember(VOLUME, String(level))
    },
    get home() {
      return homeNow()
    },
    set home(address) {
      remember(HOME, address)
    },
    wall: () => booth.wall === true,
    changed: () => lookout.tell(),
    beep: () => speaker.cue('first', performance.now()),
  })

  const fill = staysFull(app)
  const hands: Hands = {
    press: (button, at) => {
      lookout.touch()
      if (staff.open) return staff.press(button)
      fill()
      show.press(button, at)
    },
    release: (id, at) => {
      staff.release(id)
      show.release(id, at)
    },
    dud: (at) => {
      if (!staff.open) show.dud(at)
    },
  }
  listenToKeys(app, hands)
  // Under a result there is a strip to hold. Whoever holds it gets a chair back that was theirs, and not one that was empty.
  const had = (): Seat[] => (show.scene.name === 'result' ? booth.stage.chairs.flatMap((chair, seat) => (chair?.person && !chair.away ? [seat] : [])) : [])
  listenToFingers(app, glass, hands, had, () => booth.stage.chorus !== null)
  const pads = watchPads(hands)
  stayAwake(app)
  let last = 0
  app.frame((now) => {
    if (last > 0) frames.add(now - last)
    last = now
    const drift = audio.currentTime - performance.now() / 1000 - zero
    zero += Math.abs(drift) > 0.05 ? drift : drift * 0.02
    if (audio.state !== 'running' && now - askedAt > 1000) speaker.awake = false
    if (document.hasFocus()) frontAt = now
    try {
      pads()
      show.tick(now)
      show.draw(glass.pen, now)
      glass.surround(...booth.stage.around)
      glass.aloud(show.words)
      // Two things that only the staff can put right, and that nobody would notice.
      if (now - frontAt > 2500) drawInvite(glass.pen, 'Click here once. The keyboard is talking to another window.', now, 0)
      if (ledger.health !== 'disk' && show.scene.name === 'title') drawAside(glass.pen, 'not saving: a right click opens the staff panel')
      lookout.watch(show.scene, now)
    } catch (error) {
      // Nobody at a booth should ever see a page that has stopped. Start again, and tell the staff.
      troubles.push(String(error))
      speaker.silence(now)
      show = new Show(booth, now)
    }
    speaker.tend()
  })
}
