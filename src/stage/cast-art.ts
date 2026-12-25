import type { Name } from '../sim/cast.ts'
import type { Frame } from './cel.ts'
import { brush, circle, curve, fill, halftone, INK, type Line, type Node, PAPER, type Pt, type Sheet, trace } from './ink.ts'

/**
 * The eight, as drawings. Coordinates hang from the table edge: x to the right, y up is negative.
 * A drawing is a handful of nodes; the pose bends the nodes, then the brush goes over them.
 */
export interface Drawing {
  colour: string
  shade: string
  height: number
  body: readonly Node[]
  /** extra lines inside the body */
  marks?: readonly (readonly Node[])[]
  eyes: Pt
  eye: number
  mouth: Pt
  /** half width of the mouth */
  grin: number
  ears: readonly [Pt, Pt]
  /** top of the headset band */
  band: number
  mic: Pt
  hands: readonly [Pt, Pt]
  scale: number
  /** resting eyelids, 0 open to 1 shut, left and right */
  lids: readonly [number, number]
  brow: number
  /** how far it has to rise before its mouth is above the table */
  rise: number
}

export const ART: Record<Name, Drawing> = {
  dash: {
    colour: '#ff3b24', shade: '#8f1408', height: 384, scale: 0.8, eyes: [55, -262], eye: 25, mouth: [48, -205], grin: 48, ears: [[-52, -250], [138, -258]], band: -408, mic: [84, -146], hands: [[-70, -8], [62, -8]], lids: [0.18, 0.18], brow: 1, rise: 0,
    body: [[-119, 60, 1], [-112, 0], [-88, -100], [-57, -195], [-40, -255], [-34, -296, 1], [-100, -319, 1], [-40, -332], [4, -322, 1], [-16, -344], [-54, -357, 1], [12, -364], [58, -334, 1], [42, -362], [12, -386, 1], [52, -380], [88, -355], [112, -310], [121, -250], [117, -180], [98, -95], [62, 0], [52, 60, 1]],
  },
  also: {
    colour: '#19c0a2', shade: '#07594b', height: 325, scale: 0.78, eyes: [32, -172], eye: 26, mouth: [30, -108], grin: 50, ears: [[-118, -222], [128, -226]], band: -372, mic: [96, -72], hands: [[-92, -8], [104, -8]], lids: [0.12, 0.12], brow: 0, rise: 0,
    body: [[-186, 60, 1], [-190, 0], [-190, -75], [-160, -150], [-112, -195], [-100, -225], [-86, -275], [-45, -315], [5, -325], [50, -308], [76, -262], [78, -240], [122, -210], [168, -145], [194, -60], [190, 0], [182, 60, 1]],
    marks: [[[-62, -206], [-30, -236], [22, -252], [78, -242]]],
  },
  um: {
    colour: '#ffce00', shade: '#a86800', height: 145, scale: 0.98, eyes: [0, -44], eye: 27, mouth: [0, 24], grin: 34, ears: [[-104, -52], [104, -52]], band: -178, mic: [52, 48], hands: [[-84, -8], [84, -8]], lids: [0.1, 0.1], brow: -0.8, rise: 88,
    body: [[-80, 170, 1], [-88, 60], [-90, 0], [-92, -42], [-74, -68], [-86, -94], [-64, -120], [-40, -114], [-34, -98, 1], [-30, -128], [0, -144], [30, -128], [34, -98, 1], [42, -114], [66, -120], [84, -94], [73, -68], [92, -42], [90, 0], [88, 60], [80, 170, 1]],
  },
  sorry: {
    colour: '#ff9fc6', shade: '#b4386f', height: 367, scale: 0.8, eyes: [-2, -196], eye: 25, mouth: [0, -138], grin: 50, ears: [[-112, -192], [110, -200]], band: -330, mic: [54, -88], hands: [[-78, -8], [82, -8]], lids: [0.2, 0.2], brow: -1, rise: 0,
    body: [[-146, 60, 1], [-140, 0], [-120, -95], [-86, -195], [-46, -292], [0, -348], [52, -367], [112, -354], [152, -322], [150, -291], [120, -283], [84, -306], [58, -331, 1], [54, -280], [74, -212], [112, -112], [138, 0], [144, 60, 1]],
  },
  lag: {
    colour: '#a65be0', shade: '#4d1a78', height: 268, scale: 0.84, eyes: [6, -184], eye: 27, mouth: [6, -122], grin: 46, ears: [[-124, -160], [128, -172]], band: -330, mic: [76, -76], hands: [[-70, -8], [78, -8]], lids: [0.55, 0.05], brow: 0, rise: 0,
    body: [[-130, 60, 1], [-125, 0], [-116, -90], [-104, -190], [-98, -250], [-84, -265], [0, -268], [80, -267], [96, -252], [104, -180], [114, -90], [124, 0], [130, 60, 1]],
  },
  tank: {
    colour: '#ece6d6', shade: '#6d6455', height: 378, scale: 0.76, eyes: [6, -258], eye: 26, mouth: [4, -186], grin: 92, ears: [[-168, -236], [166, -246]], band: -436, mic: [112, -130], hands: [[-104, -8], [106, -8]], lids: [0.42, 0.42], brow: 0.35, rise: 0,
    body: [[-214, 60, 1], [-203, 0], [-172, -140], [-142, -255], [-116, -368, 1], [-64, -370, 1], [-56, -328, 1], [-28, -328, 1], [-25, -378, 1], [30, -378, 1], [33, -328, 1], [64, -328, 1], [72, -369, 1], [120, -367, 1], [136, -295], [168, -180], [194, 0], [204, 60, 1]],
    marks: [[[-146, -120], [-96, -121]], [[-96, -121], [-97, -92]], [[60, -300], [112, -300]], [[130, -92], [176, -91]], [[-108, -300], [-84, -300]], [[-60, -62], [-20, -62]]],
  },
  hush: {
    colour: '#2f8f4e', shade: '#0d3a1c', height: 196, scale: 0.8, eyes: [0, -104], eye: 28, mouth: [0, -42], grin: 44, ears: [[-150, -98], [156, -96]], band: -246, mic: [98, -30], hands: [[-100, -8], [102, -8]], lids: [0.6, 0.6], brow: 0, rise: 26,
    body: [[-214, 90, 1], [-209, 0], [-197, -50], [-153, -90], [-110, -112], [-106, -145], [-78, -176], [-42, -186], [-14, -175, 1], [18, -198], [56, -184], [68, -160, 1], [98, -160], [118, -122], [162, -90], [197, -50], [210, 0], [214, 90, 1]],
  },
  essay: {
    colour: '#ff8b0f', shade: '#9a4200', height: 425, scale: 0.8, eyes: [2, -410], eye: 24, mouth: [2, -348], grin: 34, ears: [[-84, -366], [88, -368]], band: -482, mic: [58, -312], hands: [[-62, -8], [62, -8]], lids: [0.38, 0.38], brow: -0.2, rise: 0,
    body: [[-104, 60, 1], [-92, 0], [-60, -100], [-39, -200], [-41, -285], [-60, -330], [-68, -376], [-42, -414], [2, -427], [46, -414], [71, -376], [66, -330], [42, -285], [38, -200], [50, -100], [78, 0], [90, 60, 1]],
  },
}

export interface Pose {
  /** 0 shut to 1 shouting */
  open: number
  /** the shape of a shut mouth */
  mouth: 'flat' | 'wavy' | 'smile' | 'grit'
  /** where the eyes look, -1 to 1 */
  look: Pt
  /** 0 as drawn to 1 shut; negative opens them wider */
  lid: number
  brow: number
  /** breathing in, 0 to 1 */
  swell: number
  /** pixels at the top of the head */
  lean: number
  /** pixels off the table */
  hop: number
  stretch: number
  cheer: number
}

export const AT_REST: Pose = { open: 0, mouth: 'flat', look: [0, 0], lid: 0, brow: 0, swell: 0, lean: 0, hop: 0, stretch: 0, cheer: 0 }

/** The space a teammate needs, with its chest out, its mouth open and one fist in the air. */
export function frameOf(who: Name): Frame {
  const { body, ears, hands, band, rise, height, scale } = ART[who]
  const left = Math.min(ears[0][0] - 60, ...body.map(([x]) => x * 1.14 - 20), hands[0][0] - 60)
  const right = Math.max(ears[1][0] + (who === 'sorry' ? 142 : 112), ...body.map(([x]) => x * 1.14 + 20), hands[1][0] + 105)
  const top = Math.min(band * 1.14 - rise - 45, -height * 0.55 - 155)
  return [left * scale, top * scale, (right - left) * scale, (24 - top) * scale]
}

const WEIGHT = 10.5
const dots = new Map<string, Sheet>()
const shadeOf = (colour: string): Sheet => {
  let sheet = dots.get(colour)
  if (!sheet) dots.set(colour, (sheet = halftone(420, 13.5, colour, 0.86)))
  return sheet
}

export const HAND: readonly Node[] = [[-44, 2], [-45, -20], [-27, -43], [0, -49], [27, -43], [45, -20], [44, 2], [31, 13], [16, 7], [0, 14], [-16, 7], [-31, 13]]

/** Draws one teammate standing at the origin. Returns where the voice comes out, in the caller's coordinates. */
export function drawMate(ctx: CanvasRenderingContext2D, who: Name, pose: Pose, seed: number, take: number, scale = 1): Pt {
  const art = ART[who]
  const s = art.scale * scale
  const lift = art.rise * Math.max(pose.open > 0.02 ? 1 : 0, pose.swell * 0.7, pose.cheer) + pose.hop / s
  const bend = ([x, y]: Pt): Pt => {
    const h = Math.max(0, -y / art.height)
    const bell = Math.sin(Math.min(1, h) * Math.PI)
    return [
      x * (1 + 0.13 * pose.swell * bell - 0.035 * pose.open) + pose.lean * h ** 1.5,
      y * (1 + 0.055 * pose.swell + 0.07 * pose.open + pose.stretch) - lift,
    ]
  }
  const warp = (nodes: readonly Node[]): Node[] => nodes.map(([x, y, c]) => {
    const [bx, by] = bend([x, y])
    return c ? [bx, by, c] : [bx, by]
  })
  const line = WEIGHT / Math.sqrt(art.scale)
  ctx.save()
  ctx.scale(s, s)

  const body = curve(warp(art.body), true)
  const [earL, earR] = art.ears.map(bend) as [Pt, Pt]
  const top = bend([(art.ears[0][0] + art.ears[1][0]) / 2, art.band])
  const wide = (earR[0] - earL[0]) / 2
  const band = curve([[earL[0] + 4, earL[1] - 26], [earL[0] + wide * 0.22, earL[1] + (top[1] - earL[1]) * 0.7], [top[0], top[1]], [earR[0] - wide * 0.22, earR[1] + (top[1] - earR[1]) * 0.7], [earR[0] - 4, earR[1] - 26]], false)

  // everything below the table edge stays below the table
  ctx.save()
  ctx.beginPath()
  ctx.rect(-600, -900, 1200, 900)
  ctx.clip()

  if (pose.cheer > 0.02) drawArm(ctx, who, pose.cheer, bend, earR, line, seed, take)

  // a sheet of paper behind the figure, so that it stands off any sky
  ctx.lineJoin = 'round'
  ctx.strokeStyle = PAPER
  ctx.lineWidth = line + 17
  trace(ctx, body)
  ctx.stroke()
  trace(ctx, band, false)
  ctx.lineWidth = line * 1.5 + 13
  ctx.stroke()
  for (const [i, [x, y]] of [earL, earR].entries()) {
    trace(ctx, circle(x + (i === 0 ? -9 : 9), y, 34, 47))
    ctx.lineWidth = line + 14
    ctx.stroke()
  }

  brush(ctx, band, line * 1.65, seed + 3, take, false)
  for (const [i, [x, y]] of [earL, earR].entries()) {
    const out = i === 0 ? -1 : 1
    const pad = circle(x + out * 16, y, 25, 40)
    fill(ctx, pad, art.colour)
    brush(ctx, pad, line * 0.9, seed + 5 + i, take)
  }

  // the colour never quite meets the line
  ctx.save()
  ctx.translate(-2.4, 2.8)
  fill(ctx, body, art.colour)
  ctx.restore()
  ctx.save()
  trace(ctx, body)
  ctx.clip()
  const sheet = shadeOf(art.shade)
  const left = Math.min(...body.map((p) => p[0]))
  const size = Math.max(art.height * 0.95, 230)
  ctx.globalAlpha = 0.92
  ctx.drawImage(sheet.canvas, left - 14, -size + 6 - lift * 0.3, size, size + lift * 0.3)
  ctx.restore()
  brush(ctx, body, line, seed, take)
  for (const [i, mark] of (art.marks ?? []).entries()) brush(ctx, curve(warp(mark), false), line * 0.62, seed + 20 + i, take, false)

  for (const [i, [x, y]] of [earL, earR].entries()) {
    const cup = curve([[x - 19, y - 33], [x, y - 46], [x + 19, y - 33], [x + 21, y], [x + 18, y + 34], [x, y + 46], [x - 18, y + 34], [x - 21, y]], true, 9)
    fill(ctx, cup, INK)
    brush(ctx, cup, 6, seed + 7 + i, take)
  }

  drawEyes(ctx, art, pose, bend(art.eyes), seed, take, line)
  const mouth = bend(art.mouth)
  drawMouth(ctx, art, pose, mouth, seed, take, line)

  const mic = bend(art.mic)
  const boom = curve([[earR[0] + 6, earR[1] + 40], [(earR[0] * 2 + mic[0]) / 3 + 12, mic[1] - (mic[1] - earR[1]) * 0.16], [mic[0] + 12, mic[1]]], false)
  trace(ctx, boom, false)
  ctx.strokeStyle = PAPER
  ctx.lineWidth = 15
  ctx.lineCap = 'round'
  ctx.stroke()
  brush(ctx, boom, 7.5, seed + 9, take, false)
  const capsule = circle(mic[0], mic[1], 27, 18, -0.12)
  ctx.lineWidth = 9
  trace(ctx, capsule)
  ctx.stroke()
  fill(ctx, capsule, INK)
  ctx.restore()

  for (const [i, [x, y]] of art.hands.entries()) {
    // the other one is in the air
    if (i === 1 && pose.cheer > 0.02) continue
    ctx.save()
    ctx.translate(x + pose.lean * 0.02, y)
    drawHand(ctx, art.colour, line, seed + i, take)
    ctx.restore()
  }
  ctx.restore()
  return [mouth[0] * s, mouth[1] * s]
}

function drawHand(ctx: CanvasRenderingContext2D, colour: string, line: number, seed: number, take: number): void {
  const hand = curve(HAND, true, 8)
  fill(ctx, hand, colour)
  brush(ctx, hand, line * 0.86, seed + 11, take)
  brush(ctx, curve([[-11, -15], [-14, -2], [-12, 9]], false), line * 0.6, seed + 13, take, false)
  brush(ctx, curve([[12, -15], [15, -2], [13, 9]], false), line * 0.6, seed + 15, take, false)
}

/** One fist in the air. It goes up behind the head: an arm across the face looks like somebody else's. */
function drawArm(ctx: CanvasRenderingContext2D, who: Name, up: number, bend: (p: Pt) => Pt, ear: Pt, line: number, seed: number, take: number): void {
  const art = ART[who]
  const shoulder = bend([art.hands[1][0] * 0.9, -art.height * 0.3])
  const fist = bend([art.ears[1][0] + (who === 'sorry' ? 82 : 52), art.band * 0.92 * up])
  const arm = curve([shoulder, [ear[0] + 60, shoulder[1] - 34], fist], false)
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  trace(ctx, arm, false)
  for (const [w, c] of [[52, PAPER], [38, INK], [20, art.colour]] as const) {
    ctx.lineWidth = w
    ctx.strokeStyle = c
    ctx.stroke()
  }
  ctx.translate(fist[0], fist[1])
  ctx.scale(0.82, -0.82)
  trace(ctx, curve(HAND, true, 8))
  ctx.lineWidth = line + 17
  ctx.strokeStyle = PAPER
  ctx.stroke()
  drawHand(ctx, art.colour, line, seed + 1, take)
  ctx.restore()
}

function drawEyes(ctx: CanvasRenderingContext2D, art: Drawing, pose: Pose, [x, y]: Pt, seed: number, take: number, line: number): void {
  const r = art.eye
  for (const side of [-1, 1] as const) {
    const cx = x + side * r * 1.02
    const cy = y + side * 1.2
    // Shut for a moment is a lid. Shut because you are singing is a line with a bend in it.
    if (pose.lid > 0.85 && pose.open > 0.5) {
      brush(ctx, curve([[cx - r * 0.86, cy + r * 0.3], [cx, cy - r * 0.42], [cx + r * 0.86, cy + r * 0.3]], false), line * 1.05, seed + 33 + side, take, false)
      continue
    }
    const ball = circle(cx, cy, r, r * 1.04)
    fill(ctx, ball, PAPER)
    ctx.save()
    trace(ctx, ball)
    ctx.clip()
    const px = cx + pose.look[0] * r * 0.46
    const py = cy + pose.look[1] * r * 0.42 + r * 0.08
    fill(ctx, circle(px, py, r * 0.36, r * 0.4), INK)
    const rest = art.lids[side < 0 ? 0 : 1] as number
    const lid = Math.max(0, Math.min(1, pose.lid >= 0 ? rest + (1 - rest) * pose.lid : rest * (1 + pose.lid)))
    if (lid > 0.02) {
      const edge = cy - r + lid * 2 * r
      ctx.fillStyle = art.colour
      ctx.fillRect(cx - r - 4, cy - r - 6, 2 * r + 8, edge - (cy - r - 6))
      brush(ctx, [[cx - r - 2, edge], [cx, edge - 1.5], [cx + r + 2, edge]], line * 0.55, seed + 31, take, false)
    }
    ctx.restore()
    brush(ctx, ball, line * 0.72, seed + 33 + side, take)
    const brow = art.brow + pose.brow
    if (Math.abs(brow) > 0.3) {
      const inner = Math.max(-1.2, Math.min(1.4, brow)) * r * 0.42
      brush(ctx, [[cx + side * r * 0.95, y - r * 1.28 - inner * 0.6], [cx - side * r * 0.72, y - r * 1.28 + inner]], line * 0.75, seed + 35 + side, take, false)
    }
  }
}

function drawMouth(ctx: CanvasRenderingContext2D, art: Drawing, pose: Pose, [x, y]: Pt, seed: number, take: number, line: number): void {
  const w = art.grin
  if (pose.open > 0.02) {
    const o = Math.min(1, pose.open)
    const half = w * (0.72 + 0.3 * o)
    const drop = Math.max(12, w * 1.75 * o * Math.min(1, 62 / w + 0.35))
    const hole: Line = curve([[x - half * 0.86, y - 9], [x, y - 13], [x + half * 0.86, y - 9], [x + half, y + drop * 0.35], [x + half * 0.72, y + drop], [x, y + drop * 1.1], [x - half * 0.72, y + drop], [x - half, y + drop * 0.35]], true)
    fill(ctx, hole, INK)
    ctx.save()
    trace(ctx, hole)
    ctx.clip()
    if (o > 0.35) fill(ctx, circle(x + 3, y + drop * 1.12, half * 0.62, drop * 0.42), '#ef4a3a')
    ctx.restore()
    brush(ctx, hole, line * 0.8, seed + 41, take)
    return
  }
  const n = 18
  const shape = (t: number): number => {
    if (pose.mouth === 'wavy') return Math.sin(t * Math.PI * 5) * 6.5
    if (pose.mouth === 'smile') return -((2 * t - 1) ** 2) * w * 0.36 + 6
    return 0
  }
  const path: Line = Array.from({ length: n + 1 }, (_, i) => [x - w + (2 * w * i) / n, y + shape(i / n)])
  if (pose.mouth !== 'grit') return brush(ctx, path, line * 0.86, seed + 43, take, false)
  const teeth: Line = curve([[x - w, y - 13], [x, y - 16], [x + w, y - 13], [x + w * 1.04, y + 3], [x + w * 0.92, y + 17], [x, y + 20], [x - w * 0.92, y + 17], [x - w * 1.04, y + 3]], true)
  fill(ctx, teeth, PAPER)
  brush(ctx, teeth, line * 0.7, seed + 45, take)
  brush(ctx, [[x - w, y + 2], [x, y + 3], [x + w, y + 2]], line * 0.42, seed + 46, take, false)
  for (const k of [-0.55, -0.18, 0.18, 0.55]) brush(ctx, [[x + w * k, y - 13], [x + w * k, y + 17]], line * 0.42, seed + 47 + k * 9, take, false)
}
