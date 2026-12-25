import { Cel } from './cel.ts'
import { brush, circle, curve, fill, halftone, INK, PAPER, type Sheet, trace, wobble } from './ink.ts'

/** Nine sheets of ink, from the middle of the night to the sun. How high the squad is, you can see from the other end of the hall. */
export const SKY: readonly { base: string; dots: string }[] = [
  { base: '#17226b', dots: '#0c1244' },
  { base: '#1f3bb8', dots: '#141f73' },
  { base: '#2257f0', dots: '#1a35a8' },
  { base: '#5a4be0', dots: '#3427a0' },
  { base: '#8f43d3', dots: '#5a2399' },
  { base: '#d63fa6', dots: '#8e2386' },
  { base: '#f2465a', dots: '#b1235f' },
  { base: '#ff6a2b', dots: '#d2341f' },
  { base: '#ffa414', dots: '#ee6a10' },
  { base: '#ffcf0f', dots: '#ff9d0a' },
]

/** @param height in clouds, 0 to 9 */
export const skyAt = (height: number): (typeof SKY)[number] => SKY[Math.min(9, Math.max(0, Math.floor(height + 1e-6)))] as (typeof SKY)[number]

const sheets = new Map<string, Sheet>()
const sheet = (colour: string): Sheet => {
  let s = sheets.get(colour)
  if (!s) sheets.set(colour, (s = halftone(1100, 26, colour, 0.98)))
  return s
}

const stars = Array.from({ length: 34 }, (_, i) => ({ x: (i * 577) % 1920, y: (i * 331) % 980, r: 2.5 + (i % 4) * 1.4 }))
const night = new Cel(true)
const sun = new Cel()
const drifters = Array.from({ length: 7 }, (_, i) => ({ x: (i * 743 + 200) % 2300, level: i * 0.43 + 0.3, s: 0.7 + ((i * 37) % 10) / 14, v: 6 + (i % 3) * 4 }))

/** @param height in clouds, 0 to 9 */
export function drawSky(ctx: CanvasRenderingContext2D, height: number, now: number, take: number, clouds = true): void {
  const at = Math.min(9, Math.max(0, height))
  const sky = skyAt(height)
  night.lay(ctx, sky.base, [0, 0, 1920, 1080], (pen) => {
    pen.fillStyle = sky.base
    pen.fillRect(0, 0, 1920, 1080)
    const dots = sheet(sky.dots).canvas
    // dark at the bottom, a little of it in the far corner
    pen.drawImage(dots, 0, 160, 1100, 920)
    pen.translate(1920, 0)
    pen.scale(-1, 1)
    pen.drawImage(dots, 0, 330, 1100, 750)
  })

  if (at < 4) {
    ctx.fillStyle = PAPER
    ctx.globalAlpha = Math.min(1, 4 - at)
    for (const [k, star] of stars.entries()) {
      const y = (star.y + at * 160) % 1080
      const blink = wobble(now / 900 + k * 3, k) > -0.55 ? 1 : 0.35
      ctx.beginPath()
      ctx.ellipse(star.x, y, star.r * blink, star.r * blink * 1.1, 0, 0, 7)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
  if (at > 7) drawSun(ctx, (at - 7) / 2, now, take)

  if (!clouds) return
  for (const [k, d] of drifters.entries()) {
    const y = ((d.level * 420 + at * 520) % 1500) - 200
    const x = ((d.x + (now / 1000) * d.v) % 2300) - 200
    // They fly away before they get to the nine on the right: nobody should have to ask which clouds count.
    const near = Math.min(1, (1740 - x) / 260)
    if ((y > 640 && y < 1300) || near < 0.05) continue
    // As white as a card they would be one more card.
    ctx.globalAlpha = 0.38
    drawCloud(ctx, x, y, d.s * near, 60 + k, take)
    ctx.globalAlpha = 1
  }
}

function drawSun(ctx: CanvasRenderingContext2D, up: number, now: number, take: number): void {
  const cy = 1180 - 330 * up
  const r = 560
  ctx.fillStyle = '#f5331f'
  const turn = now / 26000
  for (let i = 0; i < 26; i++) {
    const a = turn + (i / 26) * Math.PI * 2
    if (Math.sin(a) > 0.25) continue
    const near = r + 55 + (i % 2) * 14
    const far = near + (i % 2 === 0 ? 150 : 95) * (0.8 + 0.2 * wobble(now / 500 + i, i))
    ctx.beginPath()
    for (const [d, w] of [[near, 9], [far, 21], [far, -21], [near, -9]] as const) ctx.lineTo(925 + Math.cos(a) * d - Math.sin(a) * w, cy + Math.sin(a) * d + Math.cos(a) * w)
    ctx.closePath()
    ctx.fill()
  }
  const disc = circle(925, cy, r, r, 0, 90)
  sun.lay(ctx, 'sun', [925 - r - 2, cy - r - 2, 2 * r + 4, 2 * r + 4], (pen) => {
    fill(pen, disc, '#f5331f')
    trace(pen, disc)
    pen.clip()
    pen.translate(925, cy)
    pen.scale(-1, -1)
    pen.drawImage(sheet('#a8120f').canvas, -r, -r * 0.2, r * 1.3, r * 1.3)
  })
  brush(ctx, disc, 10, 77, take)
}

export function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, take: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  const shape = curve([[-96, 22], [-88, -6], [-62, -14], [-54, -42, 1], [-26, -62], [10, -58], [26, -34, 1], [52, -40], [74, -20], [76, -4, 1], [98, 2], [100, 24], [70, 34], [0, 36], [-70, 35]], true, 8)
  fill(ctx, shape, PAPER)
  brush(ctx, shape, 8, seed, take)
  brush(ctx, curve([[-30, 4], [-8, -8], [14, -2]], false), 5, seed + 1, take, false, INK)
  ctx.restore()
}
