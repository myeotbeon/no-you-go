// node tools/tape.mjs "<query>" <out.wav> — one session as a WAV file and a list of what happened in it
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
const [query = '', out = 'tape.wav'] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
const parts = []
let log = '[]'
await page.exposeFunction('save', (name, base64) => { if (name === 'pcm') parts.push(Buffer.from(base64, 'base64')); else log = Buffer.from(base64, 'base64').toString('utf8') })
page.on('console', (m) => { const t = m.text(); if (!t.includes('[vite]')) console.log(t) })
page.on('pageerror', (e) => console.log('ERROR', e.message, e.stack))
await page.goto(`http://127.0.0.1:${process.env.PORT ?? 5199}/tools/film/tape.html?${query}`)
await page.waitForFunction(() => document.title === 'ready', null, { timeout: 40000 })
await browser.close()
const pcm = Buffer.concat(parts)
const h = Buffer.alloc(44)
h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(192000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40)
writeFileSync(out, Buffer.concat([h, pcm]))
writeFileSync(out.replace(/\.wav$/, '.json'), log)
console.log(out, (pcm.length / 192000).toFixed(1), 's', JSON.parse(log).length, 'moments')
