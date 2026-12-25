// node tools/mishaps.mjs — things that happen at a booth, made to happen on purpose to the built file in a real browser.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { numberOf } from '../src/home/number.ts'
import { H, SEAT_X, W } from '../src/stage/stage.ts'
import { BUILD } from '../vite.config.ts'
import { openBooth, wait } from './booth.ts'
import { day } from './day.ts'

/** The stage tells the second screen everything, so anybody who listens in knows what is going on. */
const listenIn = () => {
  new BroadcastChannel('no-you-go').onmessage = ({ data }) => {
    if (data.kind === 'state') window.sight = data.state
  }
  const { AudioContext } = window
  window.AudioContext = class extends AudioContext {
    constructor(options) {
      super(options)
      window.sound = { context: this, made: 0 }
    }
    createBufferSource() {
      window.sound.made++
      return super.createBufferSource()
    }
  }
}
const scene = (page) => page.evaluate(() => window.sight?.scene)
const black = (page) => page.evaluate(() => {
  const small = new OffscreenCanvas(192, 108).getContext('2d', { willReadFrequently: true })
  small.drawImage(document.querySelector('canvas'), 0, 0, 192, 108)
  const { data } = small.getImageData(0, 0, 192, 108)
  let n = 0
  for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] < 12) n++
  return n / (data.length / 4)
})
const hold = async (page, key, ms = 500) => { await page.keyboard.down(key); await wait(ms); await page.keyboard.up(key) }
const must = (what, fine) => { if (!fine) throw new Error(what) }

/** The way start-booth.bat opens it: a window without a browser around it. */
async function asAnApp(use) {
  const folder = mkdtempSync(join(tmpdir(), 'no-you-go-'))
  const url = pathToFileURL('dist/index.html').href
  const context = await chromium.launchPersistentContext(folder, { channel: 'chrome', viewport: null, args: [`--app=${url}`, '--start-fullscreen', '--window-size=1920,1080', '--autoplay-policy=no-user-gesture-required'] })
  try {
    await context.addInitScript(listenIn)
    const page = context.pages().find((p) => p.url() === url) ?? context.pages()[0]
    await page.reload()
    await page.waitForFunction(() => document.querySelector('dialog'))
    must(`it is a window of its own (${await page.evaluate(() => ['browser', 'standalone', 'fullscreen'].filter((m) => matchMedia(`(display-mode: ${m})`).matches).join())})`, await page.evaluate(() => !matchMedia('(display-mode: browser)').matches))
    await wait(300)
    return await use(page)
  } finally {
    await context.close()
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 })
  }
}
async function asABooth(use) {
  const booth = await openBooth(listenIn)
  try {
    await use(booth)
    must(`no problems: ${[...booth.problems].join()}`, booth.problems.size === 0)
  } finally {
    await booth.browser.close()
  }
}

/** An ordinary tab, and a folder for whatever has to lie next to the game. */
async function inATab(use) {
  const folder = mkdtempSync(join(tmpdir(), 'no-you-go-'))
  const browser = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome' })
  const problems = []
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    await context.addInitScript(listenIn)
    const page = await context.newPage()
    page.on('pageerror', (e) => problems.push(e.message))
    await use(page, folder)
    must(`no problems: ${problems.join()}`, problems.length === 0)
  } finally {
    await browser.close()
    rmSync(folder, { recursive: true, force: true })
  }
}

const MISHAPS = {
  'somebody rests a hand on Ctrl while the others want to play': () => asAnApp(async (page) => {
    await page.keyboard.down('ControlLeft')
    await hold(page, 'Space')
    must('Space sits down all the same', (await scene(page)) === 'join')
  }),

  'the same hand, in an ordinary tab': () => asABooth(async ({ stage }) => {
    await stage.keyboard.down('ControlLeft')
    await hold(stage, 'Space')
    must('Space sits down all the same', (await scene(stage)) === 'join')
  }),

  'somebody leans on Escape until the picture is small': () => asAnApp(async (page) => {
    // Without a screen, only the page itself knows that it was given all of it.
    const mode = () => page.evaluate(() => matchMedia('(display-mode: fullscreen)').matches || document.fullscreenElement !== null)
    must('it was large before', await mode())
    // No page and no test can press the Escape that the browser keeps for itself. This is what is left when it is done.
    const cdp = await page.context().newCDPSession(page)
    const { windowId } = await cdp.send('Browser.getWindowForTarget')
    await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } })
    await wait(700)
    must('it is small now', !(await mode()))
    await hold(page, 'Space')
    await wait(700)
    must('the next key makes it large again', await mode())
    must('and sits down', (await scene(page)) === 'join')
  }),

  'somebody leaves the staff panel open and walks away': () => asABooth(async ({ stage, staff }) => {
    await stage.clock.install()
    await staff()
    await stage.clock.fastForward(60_000)
    must('it stays open for a minute', await stage.evaluate(() => document.querySelector('dialog').open))
    await stage.clock.fastForward(70_000)
    must('and is gone after two', !(await stage.evaluate(() => document.querySelector('dialog').open)))
  }),

  'somebody tries the keys that close, print, reload and search': () => asAnApp(async (page) => {
    await page.evaluate(() => {
      window.through = []
      addEventListener('keydown', (e) => { if (e.defaultPrevented || e.code === 'Escape') return; window.through.push(e.code); e.preventDefault() })
    })
    for (const key of ['F1', 'F3', 'F5', 'F6', 'F7', 'F12', 'Tab', 'Control+w', 'Control+p', 'Control+s', 'Control+f', 'Control+n', 'Control+r', 'Control+t', 'Control+Shift+n', 'Alt+ArrowLeft', 'Alt+KeyD']) await page.keyboard.press(key)
    const through = await page.evaluate(() => window.through)
    must(`nothing reaches the browser, but ${through} did`, through.length === 0)
    must('and the staff can still open their panel', await page.keyboard.press('Control+Alt+KeyS').then(() => page.evaluate(() => document.querySelector('dialog').open)))
    await page.keyboard.press('Escape')
    must('and close it with Escape', !(await page.evaluate(() => document.querySelector('dialog').open)))
  }),

  'the driver of the graphics chip starts again': () => asABooth(async ({ browser, stage, wall }) => {
    await wait(1500)
    const cdp = await browser.newBrowserCDPSession()
    await cdp.send('Browser.crashGpuProcess').catch(() => {})
    await wait(1000)
    for (const page of [stage, wall]) {
      const began = Date.now()
      let dark = 1
      // On a busy computer the browser needs a while until it has a new one.
      while ((dark = await black(page)) > 0.25 && Date.now() - began < 20_000) await wait(250)
      must(`the picture is back, but ${Math.round(100 * dark)}% is black`, dark <= 0.25)
    }
  }),

  'the sound card goes to sleep': () => asABooth(async ({ stage }) => {
    await hold(stage, 'Space', 900)
    await wait(500)
    await stage.evaluate(() => window.sound.context.suspend())
    await wait(1500)
    const before = await stage.evaluate(() => window.sound.made)
    await wait(3000)
    const saved = (await stage.evaluate(() => window.sound.made)) - before
    must(`nothing is saved up for later, but ${saved} sounds were`, saved < 3)
    await hold(stage, 'Space', 300)
    must('the next key wakes it up', await stage.evaluate(() => window.sound.context.state === 'running'))
  }),

  'the second screen is unplugged in the middle of a round': () => asABooth(async ({ context, stage, wall, staff }) => {
    await hold(stage, 'Space', 900)
    await stage.waitForFunction(() => window.sight.scene === 'play', undefined, { timeout: 20_000 })
    await wall.close()
    await hold(stage, 'Space', 900)
    await staff()
    await stage.getByText('Open the second screen').click()
    await stage.getByText('Done').click()
    while (context.pages().length < 2) await wait(50)
    for (const page of context.pages()) if (page !== stage) await page.waitForFunction(() => window.sight?.live?.take.presses.length > 0)
    must('the round has gone on', (await scene(stage)) === 'play')
  }),

  'somebody opens the game a second time': () => asABooth(async ({ context, stage, wall }) => {
    const other = await context.newPage()
    await other.goto(stage.url())
    await other.waitForFunction(() => window.sight)
    await hold(stage, 'Space', 900)
    await stage.waitForFunction(() => window.sight.scene === 'check', undefined, { timeout: 20_000 })
    // Whoever talks to the second screen says when they were touched last. So one voice is one number.
    const [voices, scenes] = await wall.evaluate(() => new Promise((ok) => {
      const heard = [new Set(), new Set()]
      new BroadcastChannel('no-you-go').onmessage = ({ data }) => {
        if ('touched' in data) heard[0].add(data.touched)
        if (data.kind === 'state') heard[1].add(data.state.scene)
      }
      setTimeout(() => ok(heard.map((set) => [...set])), 6000)
    }))
    must(`only the one that is being played talks to the second screen, not ${voices.length}`, voices.length === 1)
    must(`and it shows nothing else, but there was ${scenes}`, scenes.every((name) => name === 'check' || name === 'play'))
  }),

  'somebody puts a finger on a chair, lets go, and does it again': () => inATab(async (page) => {
    await page.goto(pathToFileURL('dist/index.html').href)
    await page.waitForFunction(() => window.sight)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    for (const ms of [500, 900]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: (1280 * SEAT_X[1]) / W, y: 480 }] })
      await wait(ms)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await wait(300)
    }
    await page.waitForFunction(() => window.sight.scene === 'check', undefined, { timeout: 20_000 })
    const taken = await page.evaluate(() => window.sight.chairs.flatMap((chair, seat) => (chair?.person ? [seat] : [])))
    must(`they are one person, in the chair that they have touched, but ${taken} is taken`, taken.join() === '1')
  }),

  'two friends share a telephone that is wider than the picture': () => inATab(async (page) => {
    await page.setViewportSize({ width: 915, height: 332 })
    await page.goto(pathToFileURL('dist/index.html').href)
    await page.waitForFunction(() => window.sight)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    const on = (seat) => ({ id: seat, x: 915 / 2 + ((SEAT_X[seat] - W / 2) * 332) / H, y: 190 })
    for (const fingers of [[on(0)], [on(0), on(1)]]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers })
      await wait(500)
    }
    await page.waitForFunction(() => window.sight.scene === 'check', undefined, { timeout: 20_000 })
    const taken = await page.evaluate(() => window.sight.chairs.flatMap((chair, seat) => (chair?.person ? [seat] : [])))
    must(`each of them has the chair under their finger, but ${taken} is taken`, taken.join() === '0,1')
  }),

  'the keys go to the second screen': () => asABooth(async ({ stage, wall }) => {
    await wall.bringToFront()
    await hold(wall, 'Space')
    must('and arrive on the stage', (await scene(stage)) === 'join')
  }),

  'somebody puts it into a page that lets it remember nothing': () => inATab(async (page, folder) => {
    const around = join(folder, 'around.html')
    writeFileSync(around, `<!doctype html><style>*{margin:0;border:0}</style><iframe sandbox="allow-scripts" width="1280" height="720" src="${pathToFileURL('dist/index.html').href}"></iframe>`)
    await page.goto(pathToFileURL(around).href)
    const frame = await (await page.waitForSelector('iframe')).contentFrame()
    await frame.waitForSelector('dialog', { state: 'attached' })
    must('it really may not', await frame.evaluate(() => { try { return localStorage === null } catch { return true } }))
    await wait(1500)
    const dark = await black(frame)
    must(`there is a picture, but ${Math.round(100 * dark)}% is black`, dark <= 0.25)
    await page.mouse.move(640, 500)
    await wait(400)
    await page.mouse.down()
    await wait(500)
    must('and somebody can sit down', (await scene(frame)) === 'join')
  }),

  'somebody opens one minute after the other in the same window': () => inATab(async (page) => {
    const [one, two] = (await day(2, 'links')).entries.map(({ name, take }) => ({ name, link: `${pathToFileURL('dist/index.html').href}#${numberOf(take, BUILD)}` }))
    const shows = (name) => page.waitForFunction((title) => document.title.startsWith(title), name, { timeout: 5000 })
    // Messengers like to put a full stop behind it.
    await page.goto(`${one.link}.`)
    await shows(one.name)
    await page.goto(two.link)
    await shows(two.name)
    await page.mouse.click(180, 652)
    await page.waitForSelector('dialog', { state: 'attached', timeout: 5000 })
    await page.goBack()
    await shows(two.name)
    await page.goto(`${one.link.slice(0, -9)}\u2026`)
    await wait(700)
    must('half a link is no minute', !(await page.title()).startsWith(one.name) && await page.evaluate(() => document.querySelector('dialog') === null))
  }),
}

const only = process.argv[2] ?? ''
const waiting = Object.entries(MISHAPS).filter(([name]) => name.includes(only))
let failed = 0
await Promise.all([0, 1, 2].map(async () => {
  for (let next = waiting.shift(); next; next = waiting.shift()) {
    const [name, make] = next
    const began = Date.now()
    const outcome = await make().then(() => 'fine', (error) => `FAILED: ${error.message.split('\n')[0]}`)
    if (outcome !== 'fine') failed++
    console.log(`${((Date.now() - began) / 1000).toFixed(1).padStart(5)} s  ${name}: ${outcome}`)
  }
}))
process.exit(failed)
