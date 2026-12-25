import type { Name } from '../sim/cast.ts'
import type { Channel, Moment, Seat } from '../sim/channel.ts'
import { LINES, lineId, textOf } from '../sim/script.ts'
import type { Cue, Ears } from '../show/booth.ts'
import type { Samples } from './dsp.ts'
import { chordOf, voicing } from './choir.ts'
import { bar, FOLEY, FOLEY_RATE, type Noise } from './foley.ts'
import { breathe, RATE, sing, speak, THROATS } from './mouth.ts'

const SEATS = [0, 1, 2, 3, 4] as const
/** You can hear who is talking with your eyes shut. */
const PAN = [-0.72, -0.36, 0, 0.36, 0.72] as const

/** how loud everything together is when the knob is turned all the way up */
const FULL = 0.42

const isRed = (line: string): boolean => /-r\d/.test(line)

/** What they shout when it is over. It goes up a tone, because last choruses do. */
const LAST = 8
const GEAR = 2 ** (2 / 12)
/** longer than anybody is allowed to hold it, ms */
const SHOUT = 3300

interface Playing {
  source: AudioBufferSourceNode
  gain: GainNode
}

/** Everybody has the headset they deserve. */
export interface Headset {
  /** what the microphone leaves out, Hz */
  below: number
  above: number
  /** how much too close it is to the mouth */
  drive: number
  /** only so many steps from silent to loud: a very bad connection */
  steps?: number
  /** a big empty room behind it, 0 to 1 */
  echo?: number
  /** set by meter, so that nobody is louder than anybody else */
  level: number
}

export const HEADSETS: Record<Name, Headset> = {
  dash: { below: 330, above: 5200, drive: 3.6, level: 0.67 },
  also: { below: 240, above: 7800, drive: 1.4, level: 1.1 },
  um: { below: 430, above: 3700, drive: 1.2, level: 1.15 },
  sorry: { below: 190, above: 6200, drive: 1.2, level: 1.1 },
  lag: { below: 280, above: 3900, drive: 2, steps: 11, level: 0.97 },
  tank: { below: 70, above: 4300, drive: 2.2, level: 0.92 },
  hush: { below: 160, above: 9000, drive: 1.3, level: 1.26 },
  essay: { below: 110, above: 8000, drive: 1.3, echo: 0.3, level: 1.05 },
}

/** One teammate: a microphone, a radio, and what the radio does to it when somebody else is on it too. */
interface Strip {
  seat: Seat
  /** left to right, where they sit */
  pans: StereoPannerNode[]
  input: GainNode
  clean: GainNode
  torn: GainNode
  /** for the noises this seat makes that do not go through the radio */
  room: AudioNode
  voice: Playing | null
  breath: Playing | null
}

/**
 * The loudspeaker of the booth. It never looks at a clock: whatever it is told happened at a certain
 * moment, it plays at that moment. So the same code can play a whole session into a file in a second.
 */
export class Speaker implements Ears {
  readonly #ctx: BaseAudioContext
  /** from the milliseconds of the show to the seconds of the sound card */
  readonly #when: (at: number) => number
  /** while nobody has touched the page, the browser would only save it all up */
  awake = true
  readonly #out: GainNode
  readonly #master: GainNode
  readonly #bus: DynamicsCompressorNode
  readonly #strips = new Map<Name, Strip>()
  readonly #sounds = new Map<string, AudioBuffer>()
  readonly #ticking: Playing[] = []
  /** things worth having ready, made one at a time while nothing else is going on */
  #errands: (() => void)[] = []
  #static: Playing | null = null
  #cast: (Name | undefined)[] = []
  #wave = 0
  #rung = 0
  #lost = new Set<Seat>()

  constructor(ctx: BaseAudioContext, when: (at: number) => number) {
    this.#ctx = ctx
    this.#when = when
    this.#out = ctx.createGain()
    // The last thing on the way out never lets anything through that would crackle.
    const lid = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * 1.5) / 1.12), oversample: '2x' })
    this.#master = new GainNode(ctx, { gain: FULL })
    this.#bus = ctx.createDynamicsCompressor()
    this.#bus.threshold.value = -16
    this.#bus.ratio.value = 5
    this.#bus.attack.value = 0.004
    this.#bus.release.value = 0.16
    this.#bus.connect(this.#master).connect(this.#out).connect(lid).connect(ctx.destination)
    for (const who of Object.keys(LINES) as Name[]) {
      this.#strips.set(who, this.#strip(who))
      this.#errands.push(() => this.#say(who, `${who}-hello`))
      for (const urgent of [false, true]) LINES[who][urgent ? 'red' : 'plain'].forEach((_, i) => this.#errands.push(() => this.#say(who, lineId(who, urgent, i))))
    }
  }

  /** Called once a frame. Every voice is made up long before it is needed. */
  tend(): void {
    this.#errands.shift()?.()
  }

  get ready(): boolean {
    return this.#errands.length === 0
  }

  /** the knob on the staff panel, 0 to 1 */
  get master(): number {
    return this.#master.gain.value / FULL
  }

  set master(level: number) {
    this.#master.gain.value = FULL * Math.min(1, Math.max(0, level))
  }

  volume(level: number, at: number): void {
    this.#out.gain.setTargetAtTime(level, this.#soon(at), 0.12)
  }

  // ---------------------------------------------------------------- what happens on the channel

  hear(moment: Moment, _: Channel, who: (seat: Seat) => Name | undefined): void {
    const { at } = moment
    this.#seat(SEATS.map(who), at)
    switch (moment.kind) {
      case 'wave': {
        this.#wave = moment.wave
        this.#rung = 0
        this.#lost.clear()
        this.#noise('wind', at, 0.3)
        for (let left = 3; left >= 1; left--) this.#ticking.push(...[0, 500].flatMap((half) => this.#noise(half ? 'tock' : 'tick', moment.endsAt - left * 1000 + half, 0.07 + 0.04 * (3 - left)) ?? []))
        this.#rehearse()
        return
      }
      case 'deal':
        return void this.#noise(moment.call.urgent ? 'alarm' : 'pop', at, moment.call.urgent ? 0.2 : 0.16, moment.call.seat)
      case 'inhale':
        return this.#inhale(moment.seat, at, moment.until)
      case 'swallow':
        this.#stop(this.#strip_(moment.seat), 'breath', at)
        return void this.#noise('gulp', at, 0.24, moment.seat)
      case 'talk':
        this.#stop(this.#strip_(moment.seat), 'breath', at)
        this.#noise('press', at, 0.26, moment.seat)
        return this.#talk(moment.seat, moment.call.line, at)
      case 'cross':
        this.#noise('crash', at, 0.72)
        for (const seat of moment.seats) this.#tear(seat, at)
        this.#static ??= this.#loop('crackle', at, 0.3)
        return
      case 'clear': {
        this.#end(this.#static, at, 0.03)
        this.#static = null
        const { seat } = moment
        if (seat === null) return
        const line = this.#lines[seat]
        if (line) this.#talk(seat, line, at)
        return
      }
      case 'stop':
        this.#stop(this.#strip_(moment.seat), 'voice', at)
        return void this.#noise('release', at, 0.28, moment.seat)
      case 'heard': {
        this.#strip_(moment.seat).voice = null
        const notes = chordOf(moment.call.wave)
        this.#ring(notes[this.#rung++ % notes.length] as number, at, 0.42)
        if (moment.call.urgent) this.#ring(notes[this.#rung++ % notes.length] as number, at + 90, 0.42)
        return void this.#noise('release', at, 0.17, moment.seat)
      }
      case 'lost':
        this.#lost.add(moment.seat)
        this.#rung++
        if (this.#lines[moment.seat] === moment.call.line) this.#stop(this.#strip_(moment.seat), 'voice', at)
        return void this.#noise('paper', at, 0.6, moment.seat)
      case 'muted':
        return void this.#noise('muted', at, 0.34, moment.seat)
      case 'afterYou':
        moment.seats.forEach((seat, i) => this.#hum(seat, at + 60 + i * 210, i === 0))
        return
      case 'waveEnd':
        for (const tick of this.#ticking.splice(0)) this.#end(tick, at)
        return this.#choir(at + 40, moment.wave >= 8 && moment.lift === 1 && moment.height > 8.999 ? 'Cloud nine!' : ['Ooh', 'Oh', 'Ah'][Math.floor(moment.wave / 3)] ?? 'Ah', moment.wave)
      case 'end':
        return
      default:
        return moment satisfies never
    }
  }

  cue(cue: Cue, at: number, height = 0): void {
    switch (cue) {
      case 'sit':
        this.#noise('sit', at, 0.6)
        return
      case 'ready':
        this.#noise('wind', at, 0.6)
        return
      case 'count':
        // One bar for every cloud they reached, as fast as the number climbs.
        for (let k = 1; k <= Math.floor(height + 0.001); k++) this.#ring((chordOf(k - 1)[0] as number) * (k > 7 ? 2 : 1), at + 1300 * (1 - Math.cbrt(1 - k / height)), 0.36)
        return
      case 'paper':
        this.#noise('paper', at, 0.7)
        return
      case 'stamp':
        this.#noise('stamp', at, 0.8)
        return
      case 'first':
        this.#noise('stamp', at, 0.8)
        this.#lost.clear()
        return this.#choir(at + 60, 'Ooh', 8, 1100)
      case 'nine':
        this.#lost.clear()
        return this.#choir(at, 'Cloud nine!', 8, 1900)
      case 'pop':
        this.#noise('pop', at, 0.4)
        return
      case 'tada':
        for (const hz of chordOf(LAST).slice(0, 7)) this.#ring(hz * GEAR, at, 0.3)
        this.#noise('stamp', at, 0.7)
        return
      default:
        return cue satisfies never
    }
  }

  sing(seat: Seat, at: number): void {
    const who = this.#cast[seat]
    const part = this.#parts(LAST).find((p) => p.seat === seat)
    if (!who || !part) return
    const strip = this.#strip_(seat)
    this.#stop(strip, 'voice', at)
    this.#noise('press', at, 0.26, seat)
    strip.voice = this.#play(this.#shout(who, part.hz), at, 0.9, strip.room)
    const notes = chordOf(LAST)
    this.#ring((notes[this.#rung++ % notes.length] as number) * GEAR, at, 0.42)
  }

  rest(seat: Seat, at: number): void {
    const strip = this.#strip_(seat)
    this.#end(strip.voice, at, 0.02)
    strip.voice = null
  }

  silence(at: number): void {
    for (const strip of this.#strips.values()) {
      this.#stop(strip, 'voice', at)
      this.#stop(strip, 'breath', at)
    }
    this.#lines = []
    this.#end(this.#static, at, 0.03)
    this.#static = null
    for (const tick of this.#ticking.splice(0)) this.#end(tick, at)
  }

  // ---------------------------------------------------------------- voices

  /** what each seat is in the middle of saying */
  #lines: (string | undefined)[] = []

  #seat(cast: (Name | undefined)[], at: number): void {
    this.#cast = cast
    cast.forEach((who, seat) => {
      const strip = who && this.#strips.get(who)
      if (!strip || strip.seat === seat) return
      strip.seat = seat
      for (const { pan } of strip.pans) pan.setValueAtTime(PAN[seat] ?? 0, this.#soon(at))
    })
  }

  /** An empty chair does not say anything; if it is asked to, it does so in the voice of nobody in particular. */
  #strip_(seat: Seat): Strip {
    return this.#strips.get(this.#cast[seat] ?? 'um') as Strip
  }

  #talk(seat: Seat, line: string, at: number): void {
    const who = this.#cast[seat]
    if (!who) return
    const strip = this.#strip_(seat)
    this.#stop(strip, 'voice', at)
    this.#lines[seat] = line
    this.#route(strip, false, at)
    strip.voice = this.#play(this.#say(who, line), at, 1, strip.input, { late: true })
  }

  /** Two at once. Neither gets past the first word. */
  #tear(seat: Seat, at: number): void {
    const who = this.#cast[seat]
    const line = this.#lines[seat]
    if (!who || !line) return
    const strip = this.#strip_(seat)
    this.#stop(strip, 'voice', at)
    this.#route(strip, true, at)
    const voice = this.#say(who, line)
    strip.voice = this.#play(voice, at, 0.85, strip.input, { loop: Math.min(voice.duration * 0.6, 0.17 + 0.045 * seat) })
  }

  #route({ clean, torn }: Strip, broken: boolean, at: number): void {
    clean.gain.setTargetAtTime(broken ? 0.12 : 1, this.#soon(at), 0.004)
    torn.gain.setTargetAtTime(broken ? 0.42 : 0, this.#soon(at), 0.004)
  }

  /** The breath grows until the moment the talking starts, so that you can hear how much time you have left. */
  #inhale(seat: Seat, at: number, until: number): void {
    const who = this.#cast[seat]
    if (!who) return
    const breath = this.#sound(`breath ${who}`, RATE, () => breathe(THROATS[who], 1000))
    const strip = this.#strip_(seat)
    this.#stop(strip, 'breath', at)
    strip.breath = this.#play(breath, at, 0.3, strip.room, { skip: Math.max(0, 1 - (until - at) / 1000), fade: 0.03 })
  }

  /** "Mm?" - "Mm." Two people who both let go. */
  #hum(seat: Seat, at: number, asks: boolean): void {
    const who = this.#cast[seat]
    if (who) this.#play(this.#sound(`hum ${who} ${asks}`, RATE, () => speak(asks ? 'Mm?' : 'Mm.', THROATS[who])), at, 0.5, this.#strip_(seat).room)
  }

  /** Everybody who was heard sings. Whoever was not leaves a hole in the chord. */
  #choir(at: number, word: string, wave: number, ms = 780): void {
    const singers = this.#parts(wave).filter(({ seat }) => !this.#lost.has(seat))
    for (const { seat, hz } of singers) this.#play(this.#note(this.#cast[seat] as Name, word, hz, ms), at + 14 * seat, 0.5, this.#strip_(seat).room)
    if (singers.length > 0) for (const hz of chordOf(wave).slice(0, 3)) this.#ring(hz / 2, at, 0.2)
  }

  #parts(wave: number): { seat: Seat; hz: number }[] {
    return voicing(wave, this.#cast.flatMap((who, seat) => (who ? [{ seat, pitch: THROATS[who].pitch }] : [])))
  }

  #note(who: Name, word: string, hz: number, ms: number): AudioBuffer {
    return this.#sound(`${who} sings ${word} ${hz.toFixed(1)} ${ms}`, RATE, () => sing(word, THROATS[who], hz, ms))
  }

  #shout(who: Name, hz: number): AudioBuffer {
    return this.#sound(`${who} shouts ${hz.toFixed(1)}`, RATE, () => sing("Let's go!", THROATS[who], hz * GEAR, SHOUT, 'tail'))
  }

  /** Learns the chord at the end of this wave while the wave is still going on. */
  #rehearse(): void {
    const wave = this.#wave
    for (const { seat, hz } of this.#parts(wave)) {
      const who = this.#cast[seat] as Name
      for (const word of wave === 8 ? ['Ah', 'Cloud nine!'] : [['Ooh', 'Oh', 'Ah'][Math.floor(wave / 3)] as string]) this.#errands.unshift(() => this.#note(who, word, hz, 780))
      if (wave === LAST) this.#errands.push(() => this.#shout(who, hz))
    }
  }

  #say(who: Name, line: string): AudioBuffer {
    return this.#sound(`${who}: ${line}`, RATE, () => speak(textOf(line), THROATS[who], { urgent: isRed(line) }))
  }

  // ---------------------------------------------------------------- machinery

  #soon(at: number): number {
    return Math.max(this.#ctx.currentTime, this.#when(at))
  }

  #sound(key: string, rate: number, make: () => Samples): AudioBuffer {
    let buffer = this.#sounds.get(key)
    if (!buffer) {
      const samples = make()
      buffer = this.#ctx.createBuffer(1, samples.length, rate)
      buffer.copyToChannel(samples, 0)
      this.#sounds.set(key, buffer)
    }
    return buffer
  }

  #noise(noise: Noise, at: number, level: number, seat?: Seat): Playing | null {
    return this.#play(this.#sound(noise, FOLEY_RATE, FOLEY[noise]), at, level, seat === undefined ? this.#bus : this.#strip_(seat).room)
  }

  #loop(noise: Noise, at: number, level: number): Playing | null {
    const buffer = this.#sound(noise, FOLEY_RATE, FOLEY[noise])
    return this.#play(buffer, at, level, this.#bus, { loop: buffer.duration })
  }

  #ring(hz: number, at: number, level: number): void {
    this.#play(this.#sound(`bar ${hz.toFixed(1)}`, FOLEY_RATE, () => bar(hz)), at, level, this.#bus)
  }

  #play(buffer: AudioBuffer, at: number, level: number, to: AudioNode, { loop = 0, late = false, skip = 0, fade = 0 } = {}): Playing | null {
    if (!this.awake) return null
    const start = this.#soon(at)
    const source = this.#ctx.createBufferSource()
    const gain = this.#ctx.createGain()
    source.buffer = buffer
    if (loop > 0) {
      source.loop = true
      source.loopEnd = loop
    }
    if (fade > 0) {
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(level, start + fade)
    } else gain.gain.setValueAtTime(level, start)
    source.connect(gain).connect(to)
    // A voice that starts late has to catch up: it must end when the rules say that it was heard.
    source.start(start, skip + (late ? Math.max(0, start - this.#when(at)) : 0))
    source.onended = () => gain.disconnect()
    return { source, gain }
  }

  #end(playing: Playing | null, at: number, fade = 0.008): void {
    if (!playing) return
    const when = this.#soon(at)
    playing.gain.gain.cancelScheduledValues(when)
    playing.gain.gain.setTargetAtTime(0, when, fade)
    playing.source.stop(when + fade * 6)
  }

  #stop(strip: Strip, what: 'voice' | 'breath', at: number): void {
    this.#end(strip[what], at)
    strip[what] = null
  }

  #strip(who: Name): Strip {
    const ctx = this.#ctx
    const { below, above, drive, level, steps = 0, echo = 0 } = HEADSETS[who]
    const n = this.#strips.size
    const curve = (hard: number, stairs = 0): Float32Array<ArrayBuffer> =>
      Float32Array.from({ length: 2049 }, (_, i) => {
        const y = Math.tanh(hard * (i / 1024 - 1)) / Math.tanh(hard)
        return stairs > 0 ? Math.round(y * stairs) / stairs : y
      })
    const pan = new StereoPannerNode(ctx)
    const room = new StereoPannerNode(ctx)
    pan.connect(new GainNode(ctx, { gain: level })).connect(this.#bus)
    room.connect(this.#bus)

    const input = new GainNode(ctx)
    const mouth = new WaveShaperNode(ctx, { curve: curve(drive, steps) })
    const radio = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: above })
    const clean = new GainNode(ctx)
    input.connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: below })).connect(mouth).connect(radio).connect(clean).connect(pan)
    if (echo > 0) {
      const hall = new DelayNode(ctx, { delayTime: 0.083 })
      const back = new GainNode(ctx, { gain: echo })
      clean.connect(hall).connect(back).connect(pan)
      back.connect(new GainNode(ctx, { gain: 0.45 })).connect(hall)
    }

    // The torn half: chopped up a dozen times a second and multiplied by a tone that has nothing to do with it.
    const ring = new GainNode(ctx, { gain: 0.35 })
    const chop = new GainNode(ctx, { gain: 0.55 })
    const torn = new GainNode(ctx, { gain: 0 })
    const tone = new OscillatorNode(ctx, { frequency: 71 + 23 * n })
    const knife = new OscillatorNode(ctx, { type: 'square', frequency: 9.1 + 1.3 * n })
    tone.connect(new GainNode(ctx, { gain: 0.65 })).connect(ring.gain)
    knife.connect(new GainNode(ctx, { gain: 0.45 })).connect(chop.gain)
    radio.connect(new WaveShaperNode(ctx, { curve: curve(6) })).connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2900 })).connect(ring).connect(chop).connect(torn).connect(pan)
    tone.start()
    knife.start()
    return { seat: 2, pans: [pan, room], input, clean, torn, room, voice: null, breath: null }
  }
}
