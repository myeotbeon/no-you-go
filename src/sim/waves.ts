/** Nine clouds in about a minute. Every number here was set by `npm run balance`, not by feel. */
export interface Wave {
  /** how many things there are to say */
  calls: number
  /** how many of them cannot wait */
  urgent: number
  /** share of the calls that somebody playing alone gets */
  alone: number
  /** time for the wave: the calls' own length times this... */
  slack: number
  /** ...plus this many milliseconds */
  grace: number
  /** people need longer than computers to agree on who goes: extra milliseconds for each one after the first */
  perPerson: number
  /** the calls come in over this share of the wave; 0 puts them all on the table at once */
  spread: number
  /** an urgent call must begin within this many milliseconds */
  urgentFuse: number
  /** patience and warning time of the computer teammates; below 1 they are in a hurry */
  tempo: number
  /** what is different for somebody who plays alone */
  solo?: Partial<Wave>
}

export const NINE: readonly Wave[] = [
  { calls: 3, urgent: 0, alone: 0.5, slack: 1.30, grace: 2100, perPerson: 300, spread: 0.50, urgentFuse: 2100, tempo: 0.95 },
  // Alone, the second cloud is the first argument: two against two, all at once.
  { calls: 3, urgent: 0, alone: 0.5, slack: 1.28, grace: 1980, perPerson: 300, spread: 0.48, urgentFuse: 1990, tempo: 0.89, solo: { calls: 4, spread: 0 } },
  { calls: 4, urgent: 1, alone: 0.5, slack: 1.25, grace: 1850, perPerson: 300, spread: 0.46, urgentFuse: 1890, tempo: 0.84 },
  { calls: 4, urgent: 1, alone: 0.5, slack: 1.23, grace: 1720, perPerson: 300, spread: 0.44, urgentFuse: 1780, tempo: 0.78 },
  { calls: 5, urgent: 2, alone: 0.5, slack: 1.20, grace: 1600, perPerson: 300, spread: 0.42, urgentFuse: 1680, tempo: 0.72 },
  { calls: 5, urgent: 2, alone: 0.5, slack: 1.18, grace: 1480, perPerson: 300, spread: 0.41, urgentFuse: 1570, tempo: 0.67 },
  { calls: 5, urgent: 2, alone: 0.5, slack: 1.15, grace: 1350, perPerson: 300, spread: 0.39, urgentFuse: 1460, tempo: 0.61 },
  { calls: 5, urgent: 3, alone: 0.5, slack: 1.13, grace: 1220, perPerson: 300, spread: 0.37, urgentFuse: 1360, tempo: 0.56 },
  { calls: 6, urgent: 3, alone: 0.5, slack: 1.10, grace: 1100, perPerson: 300, spread: 0.35, urgentFuse: 1250, tempo: 0.50 },
]
