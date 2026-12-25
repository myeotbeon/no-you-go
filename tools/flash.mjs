// node tools/flash.mjs [seconds] — five people at the built file who drum on their keys as fast as they can. How often does the picture flash?
// More than three flashes a second, in an area of a sixth of the screen each way, can set off a seizure (WCAG 2.3.1). This is a simple light meter for that, not a certificate.
import { openBooth, wait } from './booth.ts'

const seconds = Number(process.argv[2] ?? 30)
const LIMIT = 3
/** The meter has this many cells, and an area that counts is this large. */
const [W, H, AREA_W, AREA_H] = [96, 54, 16, 9]
const KEYS = ['KeyA', 'KeyQ', 'Space', 'KeyP', 'Enter']

const { browser, stage, wall, problems } = await openBooth(() => {
  const meter = (window.meter = { on: false, at: [], light: [], red: [] })
  const [half, small] = [[480, 270], [96, 54]].map(([w, h]) => {
    const pen = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: w < 100 })
    // Otherwise it skips lines, and a table that shakes by three pixels looks like a flash.
    pen.imageSmoothingQuality = 'high'
    return pen
  })
  const linear = Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4))
  const loop = (t) => {
    requestAnimationFrame(loop)
    const canvas = document.querySelector('canvas')
    if (!canvas || !meter.on) return
    half.drawImage(canvas, 0, 0, 480, 270)
    small.drawImage(half.canvas, 0, 0, 96, 54)
    const { data } = small.getImageData(0, 0, 96, 54)
    // One letter for every cell: millions of numbers would be too much for the way out of the browser.
    let [light, red] = ['', '']
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [linear[data[i]], linear[data[i + 1]], linear[data[i + 2]]]
      light += String.fromCharCode(48 + Math.round(1000 * (0.2126 * r + 0.7152 * g + 0.0722 * b)))
      red += r / (r + g + b || 1) >= 0.8 && 320 * (r - g - b) > 20 ? '1' : '0'
    }
    meter.at.push(t)
    meter.light.push(light)
    meter.red.push(red)
  }
  requestAnimationFrame(loop)
})

/** Brighter and darker again is one flash, and so is the other way round. The most there are in any second. */
function most(at, values, step, dark = Infinity) {
  const turns = []
  let [low, high, way] = [values[0], values[0], 0]
  values.forEach((v, i) => {
    const up = way <= 0 && v - low >= step && low < dark
    const down = way >= 0 && high - v >= step && v < dark
    if (up || down) turns.push(at[i])
    high = up ? v : Math.max(high, v)
    low = down ? v : Math.min(low, v)
    if (up || down) way = up ? 1 : -1
  })
  return Math.max(0, ...turns.map((from, i) => turns.slice(i).filter((t) => t < from + 1000).length / 2))
}

async function read(page) {
  const { at, light, red } = await page.evaluate(() => {
    const { at, light, red } = window.meter
    Object.assign(window.meter, { on: false, at: [], light: [], red: [] })
    return { at, light, red }
  })
  const places = []
  for (let y = 0; y + AREA_H <= H; y += 3) for (let x = 0; x + AREA_W <= W; x += 4) places.push([x, y])
  const mean = (pictures, [x, y]) => pictures.map((picture) => {
    let sum = 0
    for (let j = 0; j < AREA_H; j++) for (let i = 0; i < AREA_W; i++) sum += picture.charCodeAt((y + j) * W + x + i) - 48
    return sum / (AREA_W * AREA_H)
  })
  // A tenth of white is a step, unless both sides of it are bright. For red, half of the area has to change.
  return { pictures: at.length, light: Math.max(...places.map((place) => most(at, mean(light, place), 100, 800))), red: Math.max(...places.map((place) => most(at, mean(red, place), 0.5))) }
}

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
  for (const page of [stage, wall]) await page.evaluate(() => void (window.meter.on = true))
  await play(Date.now() + 1000 * seconds)
  const [table, second] = [await read(stage), await read(wall)]
  console.log(`${how}: table ${table.light} (red ${table.red}), second screen ${second.light} (red ${second.red}); ${Math.round(table.pictures / seconds)} and ${Math.round(second.pictures / seconds)} pictures a second looked at`)
  if (Math.max(table.light, table.red, second.light, second.red) > LIMIT) process.exitCode = 1
}
console.log(problems.size > 0 ? [...problems].join('\n') : 'no problems')
await browser.close()
