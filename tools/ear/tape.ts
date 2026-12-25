import { rng } from '../../src/kernel/rng.ts'
import { speak, THROATS } from '../../src/sound/mouth.ts'
import { wav } from '../wav.ts'
import { EVERY, judge, wordsHeard } from './ear.ts'

/**
 * ELEVENLABS_API_KEY=... node tools/ear/tape.ts — a recognizer from another house, with no part in the tuning.
 * It gets all the lines on one tape, in an order that gives nothing away, and says when it heard which word.
 * Read what comes out: a booth has a loudspeaker, and nobody wants it to say something by accident.
 */
const MODEL = 'scribe_v2'
const RATE = 24_000
const PAUSE = 1.1 * RATE

const key = process.env.ELEVENLABS_API_KEY
if (!key) throw new Error('ELEVENLABS_API_KEY is not set')
const r = rng(process.argv[2] ?? 'tape')
const lines = EVERY.map((line) => ({ line, turn: r.next(), sound: speak(line.text, THROATS[line.who], { urgent: line.urgent }) })).sort((a, b) => a.turn - b.turn)
const tape = new Float32Array(lines.reduce((sum, { sound }) => sum + sound.length + PAUSE, 0))
let end = 0
const said = lines.map(({ line, sound }) => {
  const from = end
  tape.set(sound, from)
  end += sound.length + PAUSE
  return { line, from: from / RATE - 0.45, to: (from + sound.length) / RATE + 0.45 }
})

const form = new FormData()
for (const [name, value] of Object.entries({ model_id: MODEL, language_code: 'eng', tag_audio_events: 'false', timestamps_granularity: 'word' })) form.set(name, value)
form.set('file', new Blob([wav(tape, RATE)], { type: 'audio/wav' }), 'tape.wav')
const answer = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': key }, body: form })
if (!answer.ok) throw new Error(`${MODEL}: ${answer.status}`)
const { words } = (await answer.json()) as { words: { type: string; text: string; start: number; end: number }[] }

const rows = said.map(({ line, from, to }) => judge(line, MODEL, words.filter((w) => w.type === 'word' && w.start + w.end > 2 * from && w.start + w.end < 2 * to).map((w) => w.text).join(' ')))
console.log(`${MODEL}   ${wordsHeard(rows).toFixed(0)}% of the words, ${rows.filter((row) => row.exact).length} of ${rows.length} lines word for word`)
for (const row of rows) if (!row.exact) console.log(`  ${row.who}: ${row.text} -> ${row.heard}`)
