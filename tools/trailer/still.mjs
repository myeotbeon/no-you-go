// node tools/trailer/still.mjs "<query>" <out.png> — a frame or a sheet of the film, from the running dev server
import { chromium } from 'playwright-core'
const [query, out] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome', args: ['--force-device-scale-factor=1'] })
const tab = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
tab.on('pageerror', async (e) => {
  console.log(String(e), e.stack?.split('\n').slice(0, 6).join('\n'))
  await browser.close()
  process.exit(1)
})
tab.on('console', (m) => (m.type() === 'error' || m.text().startsWith('bench')) && console.log(m.text()))
await tab.goto(`http://127.0.0.1:${process.env.PORT ?? 5199}/tools/trailer/trailer.html?${query}`)
await tab.waitForFunction(() => document.title === 'ready', undefined, { timeout: 45000 }).catch(() => console.log('never became ready'))
await tab.screenshot({ path: out })
await browser.close()
