// node tools/film/shot.mjs <page.html?query, from this folder> <out.png> [width] [height] — a still of a page served by vite, on the integrated GPU
import { chromium } from 'playwright-core'
const [page, out, w = '1920', h = '1080', wait = '0'] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome', args: ['--force-device-scale-factor=1'] })
const tab = await browser.newPage({ viewport: { width: +w, height: +h } })
const problems = []
tab.on('pageerror', (e) => problems.push(String(e)))
tab.on('console', (m) => (m.type() === 'error' || m.text().startsWith('bench')) && problems.push(m.text()))
await tab.goto(`http://127.0.0.1:${process.env.PORT ?? 5199}/tools/film/${page}`)
await tab.waitForFunction(() => document.title === 'ready', undefined, { timeout: 15000 }).catch(() => problems.push('never became ready'))
if (+wait) await tab.waitForTimeout(+wait)
await tab.screenshot({ path: out })
await browser.close()
if (problems.length) console.log(problems.join('\n'))
else console.log('ok', out)
