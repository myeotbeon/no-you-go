import { pathToFileURL } from 'node:url'
import { type Browser, type BrowserContext, chromium, type Page } from 'playwright-core'

export const wait = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms))

export interface Booth {
  browser: Browser
  context: BrowserContext
  stage: Page
  wall: Page
  /** opens the staff panel */
  staff: () => Promise<void>
  problems: Set<string>
}

/** The built file in two windows of one browser, without a network. The second one is opened from the staff panel, like at the booth. */
export async function openBooth(watch: string | (() => void)): Promise<Booth> {
  const browser = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome', args: ['--force-device-scale-factor=1', '--enable-precise-memory-info'] })
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, offline: true, acceptDownloads: true })
  await context.addInitScript(watch)
  const problems = new Set<string>()
  const attend = async (page: Page): Promise<Page> => {
    page.on('pageerror', (e) => problems.add(`${e.message}\n${e.stack}`))
    page.on('crash', () => problems.add('crashed'))
    // Every browser says this about every page that has sound and has not been touched yet.
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !m.text().includes('AudioContext was not allowed to start') && problems.add(m.text()))
    page.on('request', (r) => !/^(file|data|blob):/.test(r.url()) && problems.add(`asked the network for ${r.url()}`))
    await page.setViewportSize({ width: 1920, height: 1080 })
    return page
  }
  const stage = await attend(await context.newPage())
  await stage.goto(pathToFileURL('dist/index.html').href)
  await stage.waitForFunction(() => document.querySelector('dialog'))
  const staff = async (): Promise<void> => { await stage.mouse.click(960, 900, { button: 'right' }); await stage.waitForSelector('dialog[open]') }
  await staff()
  const [second] = await Promise.all([context.waitForEvent('page'), stage.getByText('Open the second screen').click()])
  const wall = await attend(second)
  await wall.waitForTimeout(500)
  // Like it says in BOOTH.md: once the second screen has found its place, the panel is out of the way.
  await wall.mouse.dblclick(960, 540)
  await stage.waitForSelector('dialog:not([open])', { state: 'attached' })
  return { browser, context, stage, wall, staff, problems }
}

export const squads = (stage: Page): Promise<number> => stage.evaluate(() => new Promise<number>((ok) => {
  const open = indexedDB.open('booth:squads', 1)
  open.onsuccess = () => {
    const count = open.result.transaction('records').objectStore('records').count()
    count.onsuccess = () => { open.result.close(); ok(count.result) }
  }
}))
