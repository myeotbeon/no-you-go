import type { Name } from '../../src/sim/cast.ts'
import { HELLO, LINES } from '../../src/sim/script.ts'
import { speak, THROATS } from '../../src/sound/mouth.ts'
import { wav } from '../wav.ts'

/** Machines that have never met our eight. They get the sound and nothing else, not even a hint what it is about. */
export const TEACHERS = ['gpt-4o-mini-transcribe', 'gpt-4o-transcribe'] as const
/** Never used while tuning, only to check that the voices had learned English and not just how to please their teachers. */
export const EXAMINER = 'whisper-1'

export interface Line {
  who: Name
  text: string
  urgent: boolean
}

export const EVERY: readonly Line[] = (Object.keys(LINES) as Name[]).flatMap((who) => [
  { who, text: HELLO[who], urgent: false },
  ...LINES[who].plain.map((text) => ({ who, text, urgent: false })),
  ...LINES[who].red.map((text) => ({ who, text, urgent: true })),
])

/** Spelled differently, said the same. */
const SAME: Record<string, string> = { alright: 'all right', "they're": 'they are', "it's": 'it is', "i'm": 'i am', "that's": 'that is', "you're": 'you are', "don't": 'do not', 1: 'one', 2: 'two', 3: 'three', okay: 'ok', ooh: 'oh', uh: 'um' }
const wordsIn = (text: string): string[] => text.toLowerCase().replaceAll('’', "'").replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean).flatMap((word) => (SAME[word] ?? word).split(' '))

/** How much of `a` comes back in `b`, in the same order. */
function inCommon<X>(a: readonly X[], b: readonly X[]): number {
  let row: number[] = Array(b.length + 1).fill(0)
  for (const x of a) {
    const next = [0]
    b.forEach((y, j) => next.push(x === y ? (row[j] as number) + 1 : Math.max(row[j + 1] as number, next[j] as number)))
    row = next
  }
  return row[b.length] as number
}

async function transcribe(model: string, sound: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = process.env.OPENAI_API_KEY
  if (!key) throw new Error('OPENAI_API_KEY is not set')
  const form = new FormData()
  form.set('model', model)
  form.set('language', 'en')
  form.set('file', new Blob([sound], { type: 'audio/wav' }), 'line.wav')
  let trouble: unknown
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt))
    const answer = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(25_000) })
      .catch((error: unknown) => void (trouble = error))
    if (answer?.ok) return ((await answer.json()) as { text: string }).text
    if (!answer) continue
    trouble = answer.status
    // Too many questions at a time, or a bad minute over there, is worth another try. A wrong key stays wrong.
    if (answer.status !== 429 && answer.status < 500) break
  }
  // Never an empty answer: that would count as a line nobody understood.
  throw new Error(`${model}: ${trouble}`)
}

export interface Heard extends Line {
  model: string
  heard: string
  /** words that came across, and out of how many */
  words: number
  of: number
  /** share of the letters that came across */
  letters: number
  exact: boolean
}

export function judge(line: Line, model: string, heard: string): Heard {
  const [said, got] = [wordsIn(line.text), wordsIn(heard)]
  const [a, b] = [said.join('').replaceAll("'", ''), got.join('').replaceAll("'", '')]
  const exact = a === b
  return { ...line, model, heard, exact, words: exact ? said.length : inCommon(said, got), of: said.length, letters: b ? (2 * inCommon([...a], [...b])) / (a.length + b.length) : 0 }
}

/** Says every line and asks every model what it was. */
export async function hear(lines: readonly Line[], models: readonly string[], atOnce = 24): Promise<Heard[]> {
  const jobs = lines.flatMap((line) => {
    const sound = wav(speak(line.text, THROATS[line.who], { urgent: line.urgent }))
    return models.map((model) => ({ line, sound, model }))
  })
  const out: Heard[] = []
  await Promise.all(Array.from({ length: atOnce }, async () => {
    for (let job = jobs.pop(); job; job = jobs.pop()) out.push(judge(job.line, job.model, await transcribe(job.model, job.sound)))
  }))
  return out
}

export const wordsHeard = (rows: readonly Heard[]): number => (100 * rows.reduce((sum, r) => sum + r.words, 0)) / Math.max(1, rows.reduce((sum, r) => sum + r.of, 0))

/** Half for whole words, half for letters, so that getting closer already counts. */
export const mark = (rows: readonly Heard[]): number => (50 * rows.reduce((sum, r) => sum + (r.exact ? 1 : r.words / r.of) + r.letters, 0)) / Math.max(1, rows.length)
