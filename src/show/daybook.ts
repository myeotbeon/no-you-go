import type { Entry } from './book.ts'

/** What the people who paid for the booth want to know in the evening. */
export interface Summary {
  squads: number
  people: number
  /** squads per clock hour, from the first hour anybody played to the last */
  hours: { hour: number; squads: number; people: number }[]
  /** how many squads had one, two, three, four and five people in them */
  sizes: [number, number, number, number, number]
  /** the height half of the squads got past */
  middle: number
  best: number
  /** share of the squads that beat a cardboard box */
  beatTheBox: number
  unheard: number
}

export function summary(entries: readonly Entry[]): Summary {
  const heights = entries.map((e) => e.height).sort((a, b) => a - b)
  // Counted from the first one on, because a long evening does not end at midnight.
  const from = new Date(entries[0]?.at ?? 0).setMinutes(0, 0, 0)
  const hourOf = (e: Entry): number => Math.floor((e.at - from) / 3_600_000)
  const length = entries.length > 0 ? hourOf(entries.at(-1) as Entry) + 1 : 0
  const sizes: Summary['sizes'] = [0, 0, 0, 0, 0]
  for (const e of entries) sizes[Math.min(5, Math.max(1, e.people)) - 1]!++
  return {
    squads: entries.length,
    people: entries.reduce((sum, e) => sum + e.people, 0),
    hours: Array.from({ length }, (_, i) => {
      const those = entries.filter((e) => hourOf(e) === i)
      return { hour: new Date(from + i * 3_600_000).getHours(), squads: those.length, people: those.reduce((sum, e) => sum + e.people, 0) }
    }),
    sizes,
    middle: heights[Math.floor(heights.length / 2)] ?? 0,
    best: heights.at(-1) ?? 0,
    beatTheBox: entries.length > 0 ? entries.filter((e) => e.height > e.box).length / entries.length : 0,
    unheard: entries.reduce((sum, e) => sum + e.unheard, 0),
  }
}

const cell = (value: string | number): string => (typeof value === 'number' ? String(value) : `"${value.replaceAll('"', '""')}"`)

/** One line per squad, for a spreadsheet. */
export function csv(entries: readonly Entry[]): string {
  const head = ['time', 'squad', 'people', 'clouds', 'box', 'two at once', 'longest, ms', 'never heard']
  const rows = entries.map((e) => [new Date(e.at).toLocaleString('sv'), e.name, e.people, Number(e.height.toFixed(2)), Number(e.box.toFixed(2)), e.clashes, e.worst?.ms ?? 0, e.unheard])
  return [head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n'
}
