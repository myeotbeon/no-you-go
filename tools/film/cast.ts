import { NAMES } from '../../src/sim/cast.ts'
import { AT_REST, drawMate, type Pose } from '../../src/stage/cast-art.ts'
import { INK } from '../../src/stage/ink.ts'
/** All eight in one picture, at rest and mid-sentence, for looking at. */
const ctx = (document.getElementById('c') as HTMLCanvasElement).getContext('2d') as CanvasRenderingContext2D
const bg = new URLSearchParams(location.search).get('bg') ?? '#ffffff'
ctx.fillStyle = bg
ctx.fillRect(0, 0, 1920, 1080)
NAMES.forEach((who, i) => {
  const row = Math.floor(i / 4)
  for (const k of [0, 1]) {
    const x = 125 + (i % 4) * 480 + k * 240
    const y = 520 + row * 520
    const pose: Pose = k === 0 ? { ...AT_REST, look: [0.4, -0.4] } : { ...AT_REST, open: 0.85, look: [-0.3, 0.1] }
    ctx.save()
    ctx.translate(x, y)
    drawMate(ctx, who, pose, i * 50, 0, 0.72)
    ctx.restore()
  }
  ctx.fillStyle = INK
  ctx.fillRect(0, 518 + row * 520, 1920, 8)
})
document.title = 'ready'
