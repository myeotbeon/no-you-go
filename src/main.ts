import { openHome } from './app/home-window.ts'
import { openStage } from './app/stage-window.ts'
import { openWall } from './app/wall-window.ts'
import { Scope } from './kernel/scope.ts'

/** Three windows of the same file. One is played in, one hangs above it, and one goes home in somebody's pocket. */
const app = new Scope('app')
const { hash } = location
/** Whatever a messenger has hung on to the end of the link is not part of the number. */
const digits = /^#(\d+)/.exec(hash)?.[1]
// Another link in the same window, or the way back to the one before.
app.listen(window, 'hashchange', () => location.reload())
await (hash === '#wall' ? openWall(app) : digits ? openHome(app, digits) : openStage(app))
