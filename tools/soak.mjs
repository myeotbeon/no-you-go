// node tools/soak.mjs <minutes> <out.csv> — a day at the booth in real time: the built file in two windows, no network, and visitors who
// come and go, play alone or in fives, hammer, walk away in the middle. One line a minute: is it still as quick as in the first one?
import { appendFileSync, writeFileSync } from 'node:fs'
import { openBooth, squads, wait } from './booth.ts'

const [minutes = '60', out = 'dist/soak.csv'] = process.argv.slice(2)
const KEYS = ['Space', 'KeyP', 'KeyQ', 'Enter', 'KeyA']
let state = 20261225
const random = () => { state = (Math.imul(state, 1103515245) + 12345) >>> 0; return state / 2 ** 32 }
const between = (a, b) => a + (b - a) * random()

const { browser, context, stage, wall, problems } = await openBooth(() => {
  const m = (window.meter = { gaps: [], keys: [] })
  let last = 0
  const loop = (t) => { if (last) m.gaps.push(t - last); last = t; requestAnimationFrame(loop) }
  requestAnimationFrame(loop)
  addEventListener('keydown', (e) => { if (!e.repeat) requestAnimationFrame(() => m.keys.push(performance.now() - e.timeStamp)) }, true)
})
const { keyboard } = stage

let visits = 0
let stop = false
async function visitors() {
  while (!stop) {
    const people = [1, 1, 1, 2, 2, 3, 4, 5][Math.floor(random() * 8)]
    const mood = random()
    const leaves = mood < 0.12 ? between(10_000, 40_000) : Infinity
    const hammers = mood > 0.93
    visits++
    const began = Date.now()
    const finger = async (key, i) => {
      await wait(i * between(300, 900))
      while (!stop && Date.now() - began < Math.min(leaves, 100_000)) {
        await keyboard.down(key)
        await wait(hammers ? 60 : between(700, 1500))
        await keyboard.up(key)
        await wait(hammers ? 60 : between(150, 900))
      }
    }
    await Promise.all(KEYS.slice(0, people).map(finger))
    await wait(between(1000, 25_000))
  }
}

const sorted = (xs) => xs.slice().sort((a, b) => a - b)
const q = (xs, p) => (xs.length ? sorted(xs)[Math.min(xs.length - 1, Math.floor(p * xs.length))].toFixed(1) : '-')
const inspectors = new Map(await Promise.all([stage, wall].map(async (page) => [page, await context.newCDPSession(page)])))
async function read(page) {
  const inspector = inspectors.get(page)
  await inspector.send('HeapProfiler.collectGarbage')
  const { usedSize } = await inspector.send('Runtime.getHeapUsage')
  const { gaps, keys, nodes } = await page.evaluate(() => {
    const { gaps, keys } = window.meter
    window.meter.gaps = []
    window.meter.keys = []
    return { gaps, keys, nodes: document.querySelectorAll('*').length }
  })
  return [(usedSize / 2 ** 20).toFixed(1), nodes, q(gaps, 0.5), q(gaps, 0.99), gaps.filter((g) => g > 50).length, q(keys, 0.5), q(keys, 0.99)]
}

const columns = ['heap MB', 'elements', 'frame p50 ms', 'frame p99 ms', 'frames over 50 ms', 'key to frame p50 ms', 'key to frame p99 ms']
writeFileSync(out, `minute,visits,squads,${['stage', 'wall'].flatMap((w) => columns.map((c) => `${w} ${c}`)).join(',')},problems\n`)
const playing = visitors()
for (let minute = 1; minute <= Number(minutes); minute++) {
  await wait(60_000)
  appendFileSync(out, `${[minute, visits, await squads(stage), ...(await read(stage)), ...(await read(wall)), [...problems].join(' / ').replace(/[\n,]+/g, ' ')].join(',')}\n`)
}
stop = true
await Promise.race([playing, wait(5000)])
await browser.close()
console.log(`${minutes} minutes, ${visits} visits, problems: ${[...problems].join(' / ') || 'none'}`)
