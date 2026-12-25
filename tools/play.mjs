// node tools/play.mjs <folder> [short|full|staff] — the built file, opened from the disk in two windows, played with real key events in real time.
// In the short one the keys go to the second screen, the way they do when somebody has just dragged it to its place.
import { mkdirSync } from 'node:fs'
import { openBooth, squads, wait } from './booth.ts'

const [out = 'dist/play', what = 'full'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const { browser, stage, wall, staff, problems } = await openBooth(() => {
  window.gaps = []
  let last = 0
  const loop = (t) => { if (last) window.gaps.push(t - last); last = t; requestAnimationFrame(loop) }
  requestAnimationFrame(loop)
  // The stage tells the second screen everything, so anybody who listens in knows what is going on.
  new BroadcastChannel('no-you-go').onmessage = ({ data }) => {
    if (data.kind === 'state') window.sight = data.state
  }
})
const began = Date.now()
const frames = async () => {
  for (const [name, page] of [['stage', stage], ['wall', wall]]) {
    const gaps = (await page.evaluate(() => window.gaps)).sort((a, b) => a - b)
    console.log(name, 'frames', gaps.length, 'median', gaps[gaps.length >> 1]?.toFixed(1), '95%', gaps[Math.floor(gaps.length * 0.95)]?.toFixed(1), '99%', gaps[Math.floor(gaps.length * 0.99)]?.toFixed(1))
  }
}
const at = () => ((Date.now() - began) / 1000).toFixed(1)
const shot = async (page, name) => { await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 80 }); console.log(at(), name) }
const front = what === 'short' ? wall : stage
const hold = async (key, ms) => { await front.keyboard.down(key); await wait(ms); await front.keyboard.up(key) }
await wait(700)
const keys = ['Space', 'KeyP', 'KeyQ']
for (const key of keys) await hold(key, 900)
await wait(3000)
if (what === 'staff') {
  await staff()
  const home = stage.getByLabel('Address of this game on the web')
  await home.click()
  await stage.keyboard.type('somewhere.example/no-you-go.html#5')
  await stage.keyboard.press('Enter')
  // Four keys at once, right after that: they are a test of the keyboard, and not the end of the address.
  for (const key of ['KeyA', 'KeyS', 'KeyD', 'KeyF']) await stage.keyboard.down(key)
  await wait(400)
  console.log('address', await home.inputValue())
  await shot(stage, 'staff')
  console.log((await stage.locator('dl.x, .staff dl').innerText()).replace(/\n+/g, ' | '))
  for (const key of ['KeyA', 'KeyS', 'KeyD', 'KeyF']) await stage.keyboard.up(key)
  const [csv] = await Promise.all([stage.waitForEvent('download'), stage.getByText('Save for a spreadsheet').click()])
  console.log('download', csv.suggestedFilename())
  await stage.keyboard.press('Escape'); await wait(300)
  console.log('panel closed', !(await stage.evaluate(() => document.querySelector('dialog').open)))
} else {
  await hold('Space', 1300)
  const until = Date.now() + (what === 'short' ? 22000 : 56000)
  let n = 0
  while (Date.now() < until) {
    await hold(keys[n++ % 3], 1050)
    await wait(300)
  }
  await Promise.all([shot(stage, `${what}-stage`), shot(wall, `${what}-wall`)])
  if (what === 'full') {
    // From here on they only press together. That is no way to win, but sooner or later the ninth cloud is over and it is the right thing to do.
    const playing = () => stage.evaluate(() => window.sight?.scene !== 'result')
    while (await playing()) {
      for (const key of keys) await front.keyboard.down(key)
      await wait(900)
      // The last one that is taken while they are still playing is the chord.
      if (await playing()) await Promise.all([shot(stage, 'full-chord'), shot(wall, 'full-wall-chord')])
      for (const key of keys) await front.keyboard.up(key)
      await wait(300)
    }
    await wait(11_000)
    const words = await stage.locator('.aloud').textContent()
    console.log('in words:', words)
    if (!words.includes('of nine clouds')) problems.add('whoever cannot see the picture does not know how it ended')
    await Promise.all([shot(stage, 'full-result'), shot(wall, 'full-wall-after')])
    await frames()
    await wall.reload(); await wait(700)
    await shot(wall, 'full-wall-reloaded')
    await stage.reload(); await wait(700)
    console.log('squads after a reload', await squads(stage))
  }
}
if (what !== 'full') await frames()
console.log(problems.size ? `PROBLEMS\n${[...problems].join('\n')}` : 'no problems')
await browser.close()
