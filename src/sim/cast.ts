import type { Rng } from '../kernel/rng.ts'

/**
 * Eight teammates everybody has played with. Each has one habit, and the habit is the lesson:
 * who to let go first, who to wait for, and who will never, ever stop.
 */
export type Name = 'dash' | 'also' | 'um' | 'sorry' | 'lag' | 'tank' | 'hush' | 'essay'

export interface Occasion {
  rng: Rng
  /** somebody else has just been heard in this wave */
  afterSomebody: boolean
  urgent: boolean
}

export interface Habit {
  /** what the desk sign says */
  sign: string
  /** milliseconds of silence before this teammate starts to talk */
  wait(o: Occasion): number
  /** how long it visibly breathes in first; the only warning anybody gets */
  inhale: number
  /** how long it takes to notice that somebody else is talking. The polite ones are no faster than a visitor: otherwise nobody ever gets to say "no, you go". */
  notice: number
  /** once it has noticed, how much longer it talks over them; Infinity never stops */
  stubborn(o: Occasion): number
  /** how often it breathes in and then does not dare */
  cold: number
  /** how much longer it holds back while somebody else has an urgent call, ms */
  manners: number
  /** holds its breath when it sees somebody else breathe in */
  looks: boolean
  /** will cut in on somebody else when its own urgent call is about to be too late */
  barges: boolean
  /** needs this many times as long to say the same thing */
  wordy: number
}

const quick = (o: Occasion): number => (o.urgent ? 0.6 : 1)

export const CAST: Record<Name, Habit> = {
  dash: { sign: 'always first', wait: (o) => o.rng.between(260, 480), inhale: 230, notice: 260, stubborn: (o) => o.rng.between(250, 700), cold: 0, manners: 0, looks: false, barges: true, wordy: 0.85 },
  also: { sign: 'right behind you', wait: (o) => (o.afterSomebody ? o.rng.between(330, 520) : o.rng.between(1500, 2300) * quick(o)), inhale: 280, notice: 240, stubborn: (o) => o.rng.between(150, 500), cold: 0, manners: 300, looks: true, barges: true, wordy: 1 },
  um: { sign: 'never mind', wait: (o) => o.rng.between(650, 1300) * quick(o), inhale: 420, notice: 420, stubborn: () => 60, cold: 0.45, manners: 700, looks: true, barges: false, wordy: 1 },
  sorry: { sign: 'after you', wait: (o) => o.rng.between(560, 900) * quick(o), inhale: 340, notice: 420, stubborn: () => 0, cold: 0, manners: 700, looks: true, barges: false, wordy: 1 },
  lag: { sign: 'hears you late', wait: (o) => o.rng.between(500, 1200) * quick(o), inhale: 340, notice: 800, stubborn: (o) => o.rng.between(0, 150), cold: 0, manners: 0, looks: false, barges: true, wordy: 1 },
  tank: { sign: 'never stops', wait: (o) => o.rng.between(600, 1400) * quick(o), inhale: 380, notice: 260, stubborn: () => Infinity, cold: 0, manners: 200, looks: false, barges: true, wordy: 1 },
  hush: { sign: 'needs silence', wait: (o) => o.rng.between(1000, 1700) * quick(o), inhale: 480, notice: 420, stubborn: () => 0, cold: 0, manners: 700, looks: true, barges: false, wordy: 1 },
  essay: { sign: 'one more thing', wait: (o) => o.rng.between(700, 1300) * quick(o), inhale: 400, notice: 300, stubborn: (o) => o.rng.between(700, 1300), cold: 0, manners: 300, looks: true, barges: true, wordy: 1.6 },
}

export const NAMES = Object.keys(CAST) as Name[]

/** Four for tonight. Always somebody you must let go, always somebody who will let you. */
export function castFour(r: Rng, without: readonly Name[] = []): Name[] {
  const free = r.shuffle(NAMES.filter((n) => !without.includes(n)))
  const wall = free.find((n) => n === 'tank' || n === 'essay')
  const door = free.find((n) => n === 'sorry' || n === 'um')
  const four: Name[] = [wall, door].filter((n) => n !== undefined)
  for (const name of free) if (four.length < 4 && !four.includes(name)) four.push(name)
  return r.shuffle(four)
}
