import type { Name } from '../sim/cast.ts'
import { HELLO, lineId, LINES } from '../sim/script.ts'
import { howLong, THROATS } from './mouth.ts'

/**
 * How long everybody needs for every line. The rules use the length of the voice, so the picture,
 * the sound and the score can never disagree about when a sentence is over.
 */
export function lengths(): Record<string, number> {
  const out: Record<string, number> = {}
  for (const who of Object.keys(LINES) as Name[]) {
    out[`${who}-hello`] = howLong(HELLO[who], THROATS[who])
    for (const urgent of [false, true]) LINES[who][urgent ? 'red' : 'plain'].forEach((text, i) => (out[lineId(who, urgent, i)] = howLong(text, THROATS[who], { urgent })))
  }
  return out
}
