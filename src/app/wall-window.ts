import { Ledger } from '../kernel/ledger.ts'
import { WallLink } from '../kernel/link.ts'
import { dice, rng } from '../kernel/rng.ts'
import type { Scope } from '../kernel/scope.ts'
import { Book, isEntry } from '../show/book.ts'
import { lengths } from '../sound/lines.ts'
import { type Beat, LINK, type Sight, type Stray } from '../wall/sight.ts'
import { WALLPAPER } from '../wall/page.ts'
import { Wall } from '../wall/wall.ts'
import { listenToKeys } from './buttons.ts'
import { fullScreen, Glass, stayAwake } from './glass.ts'

/** The second screen. It can be opened, closed and reloaded at any time; the stage does not even notice. */
export async function openWall(app: Scope): Promise<void> {
  document.title = 'No, you go. (second screen)'
  const glass = await Glass.open(app)
  glass.surround(WALLPAPER, WALLPAPER)
  glass.aloud('This is the second screen: the best of the day, and the round that is being played.')
  const nobody = new Book(await Ledger.open('nobody', isEntry, null))
  const wall = new Wall(lengths(), nobody, rng(dice()))
  const link = new WallLink<Sight, Beat, Stray>(app, LINK, wall, () => performance.now())
  // Whoever dragged this window to its place has left it in front, and then every key goes here instead of to the game.
  const since = (at: number): number => performance.timeOrigin + at
  listenToKeys(app, {
    press: (button, at) => link.say({ press: button, at: since(at) }),
    release: (id, at) => link.say({ release: id, at: since(at) }),
  })
  stayAwake(app)
  app.every(1000, () => {
    if (document.hasFocus()) link.say({ front: true })
  })
  app.listen(window, 'dblclick', () => {
    fullScreen()
    link.say({ settled: true })
  })
  // Both windows share one graphics chip. The people who are playing get every frame, the people who are watching every second one.
  let turn = 0
  app.frame((now) => {
    if (turn++ % 2 === 1) return
    wall.tick(now)
    wall.draw(glass.pen)
  })
}
