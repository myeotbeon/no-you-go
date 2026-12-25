import { AFTER_YOU, type Channel, type Moment } from '../sim/channel.ts'
import type { Stage, Tone } from '../stage/stage.ts'
import { printed } from './book.ts'

/** What the last squad got at a table like this one, and whether somebody is watching over their shoulders. */
export interface Occasion {
  last: number
  /** the second screen: people come and go, so it says the rule every time */
  crowd?: boolean
}

/** Nobody has read anything that was up for less than this, ms. */
const GLANCE = 1200

/** The strip of paper under the table. It explains a thing when it happens, not before, and only once. */
export class Coach {
  readonly #stage: Stage
  readonly #alone: boolean
  readonly #last: number
  readonly #crowd: boolean
  readonly #told = new Set<string>()
  #from = Infinity
  /** the lesson that is up */
  #lesson: { text: string; at: number } | null = null
  /** when somebody last made room for somebody else */
  #gave = -Infinity

  constructor(stage: Stage, { last, crowd = false }: Occasion) {
    this.#stage = stage
    this.#alone = stage.chairs.filter((chair) => chair?.person).length === 1
    this.#last = last
    this.#crowd = crowd
  }

  #teach(text: string, now: number, ms: number, tone: Tone = 'plain'): void {
    if (this.#told.has(text)) return
    this.#told.add(text)
    this.#say(text, now, ms, tone)
    this.#lesson = { text, at: now }
  }

  /** The strip only holds one thing. A lesson that had to go before anybody could read it was none, and may come again. */
  #say(text: string, now: number, ms: number, tone: Tone = 'plain'): void {
    if (this.#lesson && now - this.#lesson.at < GLANCE) this.#told.delete(this.#lesson.text)
    this.#lesson = null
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
        if (m.wave === 1 && !this.#alone && !stage.telling(at)) this.#teach(`Shout all you like. Only the ${stage.touch ? 'fingers' : 'keys'} are on air.`, at, 2600)
        if (m.wave === 8) this.#teach('Last one. Cloud nine!', at, 1800, 'good')
        return
      case 'cross':
        if (this.#crowd) this.#say('Two at once? Nobody hears either.', at, 1800, 'bad')
        else if (m.seats.some((seat) => people.includes(seat))) this.#teach('Two at once! One of you: let go.', at, 1700, 'bad')
        return
      case 'afterYou':
        return this.#say('“Sorry.” “No, you go.”', at, 1200)
      case 'stop':
        // Two who make room for each other have both done the right thing, even if the second one was alone by then.
        if (m.over) this.#gave = at
        else if (people.includes(m.seat) && at - this.#gave > AFTER_YOU) this.#teach('Hold it until the last word.', at, 2000, 'bad')
        return
      case 'deal':
        if (m.call.urgent) this.#teach('Red cards cannot wait. They go first.', at, 2300, 'bad')
        return
      case 'inhale':
        // Of all the things a beginner could do better, waiting for the dots is worth the most.
        if (at > this.#from + 2600 && !stage.telling(at) && people.some((seat) => channel.hand(seat).length > 0)) this.#teach('Three dots: about to talk. Wait.', at, 2300)
        return
      case 'lost':
        if (!m.call.urgent && people.includes(m.seat)) this.#teach('Too late! The yellow bar is the clock.', at, 2300, 'bad')
        return
      case 'muted':
        // Once for every time the plug is pulled, not for every press after that.
        if (!this.#told.has(`muted ${m.until}`)) this.#say("Hold it, don't mash it.", at, 1500, 'bad')
        this.#told.add(`muted ${m.until}`)
        return
      case 'heard':
        if (this.#last > 0 && printed(channel.height) > printed(this.#last)) this.#teach('Past the last squad!', at, 1600, 'good')
        return
      default:
    }
  }
}
