// node tools/flash.mjs [seconds] — five people at the built file who drum on their keys as fast as they can. How often does the picture flash?
// More than three flashes in one second can set off a seizure, if a quarter of any third by third of the screen goes through them together (WCAG 2.3.1).
// This is a simple light meter for that, not a certificate.
import { openBooth, wait } from './booth.ts'

const seconds = Number(process.argv[2] ?? 30)
const LIMIT = 3
const KEYS = ['KeyA', 'KeyQ', 'Space', 'KeyP', 'Enter']

const { browser, stage, wall, problems } = await openBooth(() => {
  // One dot for four by four pixels. With larger ones, a thin letter would count for all the paper around it.
  const [W, H, BLOCK_W, BLOCK_H] = [480, 270, 20, 15]
  const [COLUMNS, ROWS] = [W / BLOCK_W, H / BLOCK_H]
  const [copy, sheet] = [false, true].map((willReadFrequently) => {
    const pen = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently })
    // Otherwise it skips lines, and a table that shakes by three pixels looks like a flash.
    pen.imageSmoothingQuality = 'high'
    return pen
  })
  const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4))

  const ENOUGH = (W * H) / 9 / 4
  const block = Uint16Array.from({ length: W * H }, (_, dot) => COLUMNS * Math.floor(dot / W / BLOCK_H) + Math.floor((dot % W) / BLOCK_W))
  const blocks = new Uint16Array(COLUMNS * ROWS)
  /** the way in which every dot has just gone, if it has */
  const just = new Int8Array(W * H)

  /** Every third by third of the screen of which at least a quarter has just gone this way, for at least the so many-th time. */
  function large(way, changes, often) {
    blocks.fill(0)
    for (let dot = 0; dot < W * H; dot++) if (just[dot] === way && changes[dot] >= often) blocks[block[dot]]++
    const [wide, high] = [COLUMNS / 3, ROWS / 3]
    const found = []
    for (let y = 0; y + high <= ROWS; y++) {
      for (let x = 0; x + wide <= COLUMNS; x++) {
        let dots = 0
        for (let j = y; j < y + high; j++) for (let i = x; i < x + wide; i++) dots += blocks[COLUMNS * j + i]
        if (dots >= ENOUGH) found.push([x * BLOCK_W, y * BLOCK_H])
      }
    }
    return found
  }

  /** Counts, for every dot, how often it has changed together with a large part of the screen. Brighter and darker again are two changes and one flash. */
  class Tally {
    /** 1 if a dot has gone up, -1 if it has gone down, when that was, and whether it counts */
    way = new Int8Array(W * H)
    when = new Float64Array(W * H)
    counts = new Uint8Array(W * H)
    changes = new Uint8Array(W * H)
    last = []
    most = 0
    turn(dot, way, t) {
      this.way[dot] = way
      this.when[dot] = t
      this.counts[dot] = 0
    }
    look(t) {
      const { way, when, counts, changes, last } = this
      while (last[0]?.t <= t - 1000) for (const dot of last.shift().dots) changes[dot]--
      // Together is within a sixth of a second. At three flashes a second, that is how long half a flash takes.
      const turned = [0, 0, 0]
      for (let dot = 0; dot < W * H; dot++) turned[1 + (just[dot] = when[dot] > t - 1000 / 6 ? way[dot] : 0)]++
      const dots = []
      for (const side of [1, -1]) {
        if (turned[1 + side] < ENOUGH) continue
        for (const [x, y] of large(side, changes, 0)) {
          for (let j = y; j < y + H / 3; j++) {
            for (let dot = j * W + x; dot < j * W + x + W / 3; dot++) {
              if (counts[dot] || just[dot] !== side) continue
              counts[dot] = 1
              changes[dot]++
              dots.push(dot)
            }
          }
        }
        while (large(side, changes, this.most + 1).length > 0) this.most++
      }
      last.push({ t, dots })
    }
  }

  let now
  window.meter = {
    start: () => { now = { pictures: 0, light: new Tally(), red: new Tally(), low: new Float32Array(W * H).fill(Infinity), high: new Float32Array(W * H).fill(-Infinity), was: new Uint8Array(W * H).fill(2) } },
    stop: () => {
      const { pictures, light, red } = now
      now = undefined
      return { pictures, light: light.most / 2, red: red.most / 2 }
    },
  }
  const loop = (t) => {
    requestAnimationFrame(loop)
    const canvas = document.querySelector('canvas')
    if (!canvas || !now) return
    copy.drawImage(canvas, 0, 0, W, H)
    sheet.drawImage(copy.canvas, 0, 0)
    const { data } = sheet.getImageData(0, 0, W, H)
    const { low, high, was, light, red } = now
    const { way } = light
    for (let dot = 0; dot < W * H; dot++) {
      const [r, g, b] = [linear[data[4 * dot]], linear[data[4 * dot + 1]], linear[data[4 * dot + 2]]]
      // A tenth of white is a change, unless both sides of it are bright.
      const v = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const up = way[dot] <= 0 && v - low[dot] >= 0.1 && low[dot] < 0.8
      const down = way[dot] >= 0 && high[dot] - v >= 0.1 && v < 0.8
      if (up || down) light.turn(dot, up ? 1 : -1, t)
      if (up || v > high[dot]) high[dot] = v
      if (down || v < low[dot]) low[dot] = v
      // With red, it is a change when a dot turns red, or stops being red.
      const is = r >= 0.8 * (r + g + b) && 320 * (r - g - b) > 20 ? 1 : 0
      if (is !== was[dot] && was[dot] < 2) red.turn(dot, is ? 1 : -1, t)
      was[dot] = is
    }
    now.pictures++
    light.look(t)
    red.look(t)
  }
  requestAnimationFrame(loop)
})

const tap = async (key, down, up) => {
  await stage.keyboard.down(key)
  await wait(down)
  await stage.keyboard.up(key)
  await wait(up)
}
/** Everybody for themselves, until the time is up. */
const each = (finger) => async (until) => void (await Promise.all(KEYS.map(async (key, i) => {
  await wait(i * 40)
  while (Date.now() < until) await finger(key)
})))
let n = 0
const between = (a, b) => a + (b - a) * ((n = (n * 137 + 71) % 1000) / 1000)
const HANDS = {
  'like people do': each((key) => tap(key, between(700, 1500), between(150, 900))),
  'all of them at once, 6 times a second': async (until) => { while (Date.now() < until) await Promise.all(KEYS.map((key) => tap(key, 80, 80))) },
  'one after the other, 5 times a second': each((key) => tap(key, 100, 100)),
  'as if there were a prize for it, 9 times a second': each((key) => tap(key, 55, 55)),
}

console.log(`Five simulated people, ${seconds} seconds each time. The most flashes in any one second; ${LIMIT} is the limit.`)
for (const [how, play] of Object.entries(HANDS)) {
  for (const page of [stage, wall]) await page.evaluate(() => window.meter.start())
  await play(Date.now() + 1000 * seconds)
  const [table, second] = await Promise.all([stage, wall].map((page) => page.evaluate(() => window.meter.stop())))
  console.log(`${how}: table ${table.light} (red ${table.red}), second screen ${second.light} (red ${second.red}); ${Math.round(table.pictures / seconds)} and ${Math.round(second.pictures / seconds)} pictures a second looked at`)
  if (Math.max(table.light, table.red, second.light, second.red) > LIMIT) process.exitCode = 1
}
console.log(problems.size > 0 ? [...problems].join('\n') : 'no problems')
await browser.close()
