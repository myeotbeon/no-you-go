import { CAST, type Habit, type Name } from '../../src/sim/cast.ts'
import { HELLO, LINES } from '../../src/sim/script.ts'
import { THROATS, type Throat } from '../../src/sound/mouth.ts'
import { type Headset, HEADSETS } from '../../src/sound/speaker.ts'
import { ART, type Drawing } from '../../src/stage/cast-art.ts'
import './words.ts'

/**
 * The narrator of the film is the button. It has a lot to say, and it is on the same channel as everybody else.
 * It is hired here, and only for the film: the game never hears of it.
 */
export const KEY = 'key' as Name

const face: Drawing = {
  colour: '#ffcf0f', shade: '#c48600', height: 270, scale: 0.86, eyes: [0, -178], eye: 29, mouth: [0, -112], grin: 48, ears: [[-138, -160], [138, -160]], band: -338, mic: [86, -72], hands: [[-86, -8], [88, -8]], lids: [0.06, 0.06], brow: 0, rise: 0,
  body: [[-160, 60, 1], [-157, 0], [-150, -62], [-129, -236], [-108, -262], [0, -270], [108, -262], [129, -236], [150, -62], [157, 0], [160, 60, 1]],
  marks: [[[-149, -60], [-122, -86], [0, -78], [122, -86], [149, -60]]],
}
const throat: Throat = { pitch: 152, size: 1.03, pace: 0.98, breath: 0.05, sing: 1.45, rasp: 0, tremble: 0.003 }
const habit: Habit = { ...CAST.sorry, sign: 'hold me' }

/** A good microphone. It is the one who has to be understood. */
const headset: Headset = { below: 95, above: 9500, drive: 1.5, level: 1.12 }

const lines: string[] = []
;(ART as Record<string, Drawing>)[KEY] = face
;(THROATS as Record<string, Throat>)[KEY] = throat
;(CAST as Record<string, Habit>)[KEY] = habit
;(HEADSETS as Record<string, Headset>)[KEY] = headset
;(HELLO as Record<string, string>)[KEY] = 'Hi!'
;(LINES as Record<string, { plain: string[]; red: string[] }>)[KEY] = { plain: lines, red: [] }

/** The id of one of the narrator's lines. */
export function lineOf(text: string): string {
  if (!lines.includes(text)) lines.push(text)
  return `${KEY}-p${lines.indexOf(text)}`
}
