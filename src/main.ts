import { openHome } from './app/home-window.ts'
import { openStage } from './app/stage-window.ts'
import { openWall } from './app/wall-window.ts'
import { Scope } from './kernel/scope.ts'

/** Three windows of the same file. One is played in, one hangs above it, and one goes home in somebody's pocket. */
const app = new Scope('app')
const { hash } = location
await (hash === '#wall' ? openWall(app) : /^#\d+$/.test(hash) ? openHome(app, hash.slice(1)) : openStage(app))
