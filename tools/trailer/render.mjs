// node tools/trailer/render.mjs sound <out.wav>
// node tools/trailer/render.mjs film <out.mp4> [fps] [from s] [to s] [scale] — from the running dev server, frame by frame, on the integrated GPU
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg'
const [what, out, fps = '30', from = '0', to = '1e9', scale = '1'] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
const failed = new Promise((_, no) => page.on('pageerror', (e) => no(e)))
page.on('console', (m) => m.text().startsWith('bench') && console.log(m.text()))
const parts = []
let script = '{}'
let frames = 0
const began = performance.now()
const encoder = what === 'film' ? spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', fps, '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'medium', '-crf', '15', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', out], { stdio: ['pipe', 'inherit', 'inherit'] }) : null
await page.exposeFunction('save', async (name, base64) => {
  const bytes = Buffer.from(base64, 'base64')
  if (name === 'pcm') parts.push(bytes)
  else if (name === 'script') script = bytes.toString('utf8')
  else {
    frames++
    if (!encoder.stdin.write(bytes)) await new Promise((go) => encoder.stdin.once('drain', go))
  }
})
await page.goto(`http://127.0.0.1:${process.env.PORT ?? 5199}/tools/trailer/trailer.html?${what === 'film' ? `film&fps=${fps}&from=${from}&to=${to}&scale=${scale}` : 'sound'}&home=${encodeURIComponent(process.env.NO_YOU_GO_HOME ?? '')}`)
await Promise.race([page.waitForFunction(() => document.title === 'ready', null, { timeout: 0, polling: 200 }), failed])
await browser.close()
if (encoder) {
  encoder.stdin.end()
  await new Promise((done) => encoder.on('close', done))
  console.log(out, frames, 'frames,', ((performance.now() - began) / frames).toFixed(0), 'ms each')
} else {
  const pcm = Buffer.concat(parts)
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(192000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40)
  writeFileSync(out, Buffer.concat([h, pcm]))
  writeFileSync(out.replace(/\.wav$/, '.json'), script)
  console.log(out, (pcm.length / 192000).toFixed(1), 's in', ((performance.now() - began) / 1000).toFixed(1), 's')
}
