import { openStage } from './app/stage-window.ts'
import { openWall } from './app/wall-window.ts'
import { Scope } from './kernel/scope.ts'

/** Two windows of the same file. One is played in, the other hangs above it. */
const app = new Scope('app')
await (location.hash === '#wall' ? openWall(app) : openStage(app))
