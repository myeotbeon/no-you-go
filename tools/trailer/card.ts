import { drawBubble, drawImpact, drawWords, FACE, setFace } from '../../src/stage/bubble.ts'
import face from '../../src/stage/caprasimo.woff2?inline'
import { CAST, type Name } from '../../src/sim/cast.ts'
import { ART, AT_REST, drawMate, type Pose } from '../../src/stage/cast-art.ts'
import { brush, curve, fill, halftone, INK, PAPER } from '../../src/stage/ink.ts'
import { drawSky } from '../../src/stage/sky.ts'
import { drawKey } from '../../src/stage/stage.ts'
import { LABEL, LIVE, type Log, open, screen, seek, sticker } from './booth-shot.ts'
import { KEY } from './key.ts'
import { headline } from './props.ts'
import { DIM } from './shots.ts'

/**
 * Pictures for the page about the game, made of the same drawings as the game.
 * ?w=1920&h=1280 is the picture on the box, &what=cast are the eight teammates, &what=wire is what goes from one window to the other.
 */
const q = new URLSearchParams(location.search)
const [w, h, take] = [Number(q.get('w') ?? 1920), Number(q.get('h') ?? 1280), Number(q.get('take') ?? 0)]
document.fonts.add(await new FontFace('Caprasimo', `url(${face})`).load())
setFace('Caprasimo')
const canvas = document.getElementById('c') as HTMLCanvasElement
canvas.width = w
canvas.height = h
const ctx = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D

const mate = (who: Name, x: number, y: number, size: number, pose: Partial<Pose>, seed: number): readonly [number, number] => {
  ctx.save()
  ctx.translate(x, y)
  const [mx, my] = drawMate(ctx, who, { ...AT_REST, ...pose }, seed, take, size)
  ctx.restore()
  return [x + mx, y + my]
}

function box(): void {
  // The sky, large enough for any format, with the sun in the middle.
  const k = Math.max(w / 1920, h / 1080) * 1.12
  ctx.save()
  ctx.translate(w / 2 - 925 * k, h - 1080 * k)
  ctx.scale(k, k)
  drawSky(ctx, 9, 3000, take, false)
  ctx.restore()

  const u = h / 1080
  const size = 1.38 * u
  const ground = h - 152 * u
  const middle = w / 2
  const places = [middle - 480 * u, middle, middle + 470 * u] as const
  mate(KEY, places[1], ground, 1.02 * u, { look: [0, -1], lid: -0.7, mouth: 'wavy' }, 77)
  const left = mate('dash', places[0], ground, size, { open: 0.95, look: [0.9, -0.15], lid: -0.5, lean: 26 }, 7)
  const right = mate('sorry', places[2], ground, size, { open: 0.9, look: [-0.9, -0.15], lid: -0.5, lean: -34 }, 57)
  // One table, and a key for everybody. Two of them are down.
  const table = curve([[-60, ground - 3 * u, 1], [middle, ground], [w + 60, ground - 3 * u, 1], [w + 60, h + 60, 1], [-60, h + 60, 1]], true)
  fill(ctx, table, '#f4e6c3')
  brush(ctx, table, 13 * u, 21, take)
  for (const [i, label] of ['A', 'SPACE', 'ENTER'].entries()) {
    ctx.save()
    ctx.translate(places[i as 0], ground + 73 * u)
    ctx.scale(2.7 * u, 2.7 * u)
    drawKey(ctx, 0, 0, i === 0 ? 66 : 136, 40, label, i !== 1, 30 + i, take, 34)
    ctx.restore()
  }

  const top = 42 * u
  const bottom = 560 * u
  const edge = 40 * u
  const span = { top, bottom, weight: 15 * u }
  drawBubble(ctx, { ...span, left: edge, right: middle, crushR: 1, tearL: 0, tearR: 1, tail: [left[0] - 52 * u, left[1]], tailOut: 232 * u }, 3, take)
  drawBubble(ctx, { ...span, left: middle, right: w - edge, crushL: 1, tearL: 1, tearR: 2, tail: [right[0] + 62 * u, right[1]], tailOut: -226 * u }, 12, take)
  const words = (text: string, x: number): void => drawWords(ctx, { text, colour: INK, max: 330 * u }, x, (top + bottom) / 2 + 4 * u, (middle - edge) * 0.735, 405 * u, 5, take)
  words('No,', (edge + middle) / 2 - 40 * u)
  words('you go.', (w - edge + middle) / 2 + 36 * u)
  drawImpact(ctx, middle, top + 30 * u, bottom - 30 * u, 0.4, 4, take)
}

/** Eight panels of a comic, one for each of them. */
function cast(): void {
  const order: readonly Name[] = ['dash', 'also', 'um', 'sorry', 'lag', 'tank', 'hush', 'essay']
  const [cw, ch] = [w / 4, h / 2]
  const dots = halftone(700, 26, INK, 0.98)
  for (const [i, who] of order.entries()) {
    const [x, y] = [(i % 4) * cw, Math.floor(i / 4) * ch]
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, cw, ch)
    ctx.clip()
    ctx.fillStyle = DIM[who] as string
    ctx.fillRect(x, y, cw, ch)
    ctx.globalAlpha = 0.42
    ctx.drawImage(dots.canvas, x - 20, y + ch * 0.35, cw * 1.05, ch * 0.7)
    ctx.globalAlpha = 1
    const art = ART[who]
    mate(who, x + cw * 0.53, y + ch + 6, Math.min(1.3, 385 / ((art.height + 62) * art.scale)), { look: [who === 'lag' ? 0.8 : -0.3, -0.1], mouth: who === 'um' || who === 'sorry' ? 'wavy' : 'flat', open: who === 'dash' || who === 'tank' ? 0.8 : 0 }, 7 + 50 * i)
    headline(ctx, who.toUpperCase(), x + cw / 2, y + 92, 112, { tilt: i % 2 ? 0.02 : -0.02 })
    ctx.font = `50px ${FACE}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 15
    ctx.strokeStyle = INK
    ctx.strokeText(CAST[who].sign, x + cw / 2, y + 184)
    ctx.fillStyle = PAPER
    ctx.fillText(CAST[who].sign, x + cw / 2, y + 184)
    ctx.restore()
  }
  for (const x of [cw, 2 * cw, 3 * cw]) brush(ctx, curve([[x - 2, -20], [x + 2, h / 2], [x - 1, h + 20]], false), 13, x, take, false)
  brush(ctx, curve([[-20, ch - 1], [w / 2, ch + 2], [w + 20, ch - 2]], false), 13, 5, take, false)
}

/** Two real windows at the same moment of a real recording, and everything that went from one to the other. */
async function wire(): Promise<void> {
  const log = (await fetch(`${LIVE}/live.json`).then((r) => r.json())) as Log
  const { stage, wall } = await open()
  const sat = log.keys[0]?.at ?? 0
  const t = sat + Number(q.get('at') ?? 52.25) * 1000
  await Promise.all([seek(stage, t / 1000), seek(wall, (t - log.wall) / 1000)])
  ctx.fillStyle = '#2257f0'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(halftone(1100, 30, '#1a35a8', 1.02).canvas, 0, 0, w, h)

  screen(ctx, stage, { x: 74, y: 84, w: 912, h: 513 }, 9, take)
  screen(ctx, wall, { x: 806, y: 716, w: 1040, h: 485 * (1040 / 862.2) - 65 }, 3, take)
  // the paper strip between them: these are the keys of that moment
  const near = log.keys.filter((k) => k.at > t - 3200 && k.at < t + 200)
  const text = near.map((k) => `${LABEL[k.key]} ${k.down ? 'down' : 'up'} ${((k.at - sat) / 1000).toFixed(2)}`).join('    ')
  ctx.save()
  ctx.translate(w / 2, 656)
  ctx.rotate(0.022)
  const strip = curve([[-w / 2 - 60, -40, 1], [0, -44], [w / 2 + 60, -40, 1], [w / 2 + 60, 40, 1], [0, 43], [-w / 2 - 60, 40, 1]], true, 26)
  fill(ctx, strip, '#ffcf0f')
  brush(ctx, strip, 9, 40, take)
  ctx.font = `40px ${FACE}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = INK
  ctx.fillText(text, 0, 2, w - 80)
  ctx.restore()
  sticker(ctx, 'the table', 104, 66, -0.014, 17, take)
  sticker(ctx, 'the wall', 846, 1240, 0.012, 12, take)
  headline(ctx, 'No picture', 1448, 150, 128, { tilt: -0.02 })
  headline(ctx, 'goes over', 1448, 290, 128, { tilt: -0.02 })
  headline(ctx, 'the wire.', 1448, 430, 128, { tilt: -0.02 })
  headline(ctx, 'Only which', 400, 860, 112, { tilt: 0.015 })
  headline(ctx, 'key, and', 400, 985, 112, { tilt: 0.015 })
  headline(ctx, 'when.', 400, 1110, 112, { tilt: 0.015 })
}

const what = q.get('what')
if (what === 'cast') cast()
else if (what === 'wire') await wire()
else box()
document.title = 'ready'
