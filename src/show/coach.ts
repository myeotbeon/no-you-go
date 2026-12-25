import type { Channel, Moment } from '../sim/channel.ts'
import type { Stage, Tone } from '../stage/stage.ts'
import { printed } from './book.ts'

/** What the last squad got at a table like this one, and whether somebody is watching over their shoulders. */
export interface Occasion {
  last: number
  /** the second screen: people come and go, so it says the rule every time */
  crowd?: boolean
}

/** The strip of paper under the table. It explains a thing when it happens, not before, and only once. */
export class Coach {
  readonly #stage: Stage
  readonly #alone: boolean
  readonly #last: number
  readonly #crowd: boolean
  readonly #told = new Set<string>()
  #from = Infinity

  constructor(stage: Stage, { last, crowd = false }: Occasion) {
    this.#stage = stage
    this.#alone = stage.chairs.filter((chair) => chair?.person).length === 1
    this.#last = last
    this.#crowd = crowd
  }

  #teach(text: string, now: number, ms: number, tone: Tone = 'plain'): void {
    if (this.#told.has(text)) return
    this.#told.add(text)
    this.#stage.tell(text, now, ms, tone)
  }

  see(m: Moment, channel: Channel): void {
    const stage = this.#stage
    const { at } = m
    const people = stage.chairs.flatMap((chair, seat) => (chair?.person ? [seat] : []))
    switch (m.kind) {
      case 'wave':
        if (m.wave === 0) {
          this.#from = at
          this.#teach(this.#alone ? 'Get everybody heard. Hold to talk.' : 'Get everybody heard. One at a time.', at, 2600)
        }
        if (m.wave === 1 && !this.#alone && !stage.telling(at)) this.#teach('Shout all you like. Only the keys are on air.', at, 2600)
        if (m.wave === 8) this.#teach('Last one. Cloud nine!', at, 1800, 'good')
        return
      case 'cross':
        if (this.#crowd) stage.tell('Two at once? Nobody hears either.', at, 1800, 'bad')
        else if (m.seats.some((seat) => people.includes(seat))) this.#teach('Two at once! One of you: let go.', at, 1700, 'bad')
        return
      case 'afterYou':
        return stage.tell('“Sorry.” “No, you go.”', at, 1200)
      case 'stop':
        if (!m.over && people.includes(m.seat)) this.#teach('Hold it until the last word.', at, 2000, 'bad')
        return
      case 'deal':
        if (m.call.urgent) this.#teach('Red cards cannot wait. They go first.', at, 2300, 'bad')
        return
      case 'inhale':
        // Of all the things a beginner could do better, waiting for the dots is worth the most.
        if (at > this.#from + 2600 && !stage.telling(at) && people.some((seat) => channel.hand(seat).length > 0)) this.#teach('Three dots: about to talk. Wait.', at, 2300)
        return
      case 'lost':
        if (!m.call.urgent && people.includes(m.seat)) this.#teach('Too late! White cards burn too.', at, 2000, 'bad')
        return
      case 'muted':
        // Once for every time the plug is pulled, not for every press after that.
        if (!this.#told.has(`muted ${m.until}`)) stage.tell("Hold it, don't mash it.", at, 1500, 'bad')
        this.#told.add(`muted ${m.until}`)
        return
      case 'heard':
        if (this.#last > 0 && printed(channel.height) > printed(this.#last)) this.#teach('Past the last squad!', at, 1600, 'good')
        return
      default:
    }
  }
}
