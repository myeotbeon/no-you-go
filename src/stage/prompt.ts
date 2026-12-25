import type { Channel, Seat } from '../sim/channel.ts'

/** 'now': this once they are supposed to talk at the same time. 'over': they have, and some of them are still at it. */
export type Checking = 'now' | 'over' | null

/**
 * What somebody should do with their finger right now, and whether it cannot wait.
 * In a loud hall the sign at their own seat is all they go by. So it must never send anybody into the middle of somebody else's sentence.
 */
export function prompt(channel: Channel, seat: Seat, checking: Checking = null): [words: string, alarm: boolean] {
  const held = channel.holding(seat)
  const talkers = channel.talkers.length
  if (checking === 'over') return ['let go', false]
  if (channel.talking(seat)) return talkers === 1 ? ['keep holding', false] : checking ? ['louder!', false] : ['let go?', true]
  if (checking) return ['hold!', true]
  if (channel.hand(seat).length === 0) return [held === 0 ? 'nothing yet' : channel.waiting(seat) ? 'ready' : 'now let go', false]
  if (held === 0) return [talkers === 0 ? 'hold to talk' : 'listen', false]
  // Somebody has pulled the plug. It goes back in by itself, and whoever is still holding by then is heard.
  return channel.muted(seat) ? ['keep holding', false] : ['now let go', held > 600]
}
