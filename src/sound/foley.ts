import { hissing, Ring, sample, type Samples } from './dsp.ts'

/** Everything that is not a voice. */
export const FOLEY_RATE = 48_000

const { sin, exp, PI, min, max, tanh } = Math
const TAU = 2 * PI
const make = (ms: number, f: (t: number, i: number) => number): Samples => sample(FOLEY_RATE, ms, f)
/** A tone whose pitch moves. */
const glide = (hz: (t: number) => number): ((t: number) => number) => {
  let phase = 0
  return (t) => sin(TAU * (phase += hz(t) / FOLEY_RATE))
}

/** The button of a two-way radio goes down... */
function press(): Samples {
  const n = hissing(1)
  return make(45, (t) => 0.5 * n() * exp(-t / 0.0016) + 0.35 * sin(TAU * 1900 * t) * exp(-t / 0.003) + 0.6 * sin(TAU * 210 * t) * exp(-t / 0.011))
}

/** ...and up again, with the little tail of static that every radio has. */
function release(): Samples {
  const n = hissing(2)
  const tail = new Ring(FOLEY_RATE, 2600, 1800)
  return make(120, (t) => tanh(tail.next(n()) * (t < 0.07 ? 1.5 : 1.5 * exp(-(t - 0.07) / 0.008)) * min(1, t / 0.004) + 0.4 * sin(TAU * 170 * t) * exp(-t / 0.012)))
}

/** Two sentences meet. */
function crash(): Samples {
  const n = hissing(3)
  const low = glide((t) => 55 + 150 * exp(-t / 0.03))
  const metal = [523, 554, 831, 1244].map((hz) => new Ring(FOLEY_RATE, hz, 14))
  return make(420, (t) => {
    const x = n() * exp(-t / 0.018)
    return tanh(1.5 * (0.95 * low(t) * exp(-t / 0.07) + 0.55 * x + metal.reduce((s, m) => s + m.next(x), 0) * 1.6))
  })
}

/** What is left of two voices on one channel. Loops. */
function crackle(): Samples {
  const n = hissing(4)
  const pops = [new Ring(FOLEY_RATE, 1500, 500), new Ring(FOLEY_RATE, 3100, 900)]
  let gate = 0
  return sample(FOLEY_RATE, 900, (_, i) => {
    if (i % 1100 === 0) gate = n() > -0.1 ? 1 : 0.15
    const spark = n() > 0.9975 ? n() * 9 : 0
    return tanh(1.5 * (n() * 0.1 * gate + pops.reduce((s, p) => s + p.next(spark), 0)))
  })
}

/** Something nobody will ever hear, on its way to the floor. */
function paper(): Samples {
  const n = hissing(5)
  const body = new Ring(FOLEY_RATE, 3800, 3600)
  const box = new Ring(FOLEY_RATE, 900, 700)
  let level = 0
  return make(460, (t) => {
    // A crumple is a few dozen tiny snaps, crowded at the start.
    if (n() > 1 - 0.006 * exp(-t / 0.14) - 0.0004) level = 0.35 + 0.65 * Math.abs(n())
    level *= 0.9955
    const x = n() * level
    return tanh(body.next(x) * 1.5 + box.next(x) * 0.9)
  })
}

/** You have something to say. */
function pop(): Samples {
  const tone = glide((t) => 380 + 5200 * t)
  return make(80, (t) => 0.8 * tone(t) * exp(-t / 0.018))
}

/** You have something to say NOW. */
function alarm(): Samples {
  const tone = glide((t) => ((t % 0.11) < 0.055 ? 1175 : 880))
  return make(330, (t) => tanh(2.4 * tone(t)) * 0.42 * min(1, t / 0.004) * (t < 0.22 ? 1 : exp(-(t - 0.22) / 0.03)))
}

/** The channel cuts off whoever hammers it. */
function muted(): Samples {
  return make(300, (t) => {
    const on = t % 0.15 < 0.1 && t < 0.25
    return on ? tanh(3 * sin(TAU * 98 * t) + sin(TAU * 196 * t)) * 0.5 * min(1, (t % 0.15) / 0.004, (0.1 - (t % 0.15)) / 0.006) : 0
  })
}

/** Somebody drops into a chair with springs. */
function sit(): Samples {
  const spring = glide((t) => 190 * (1 + 0.6 * exp(-t / 0.09) * sin(TAU * 17 * t)) + 60 * t)
  const n = hissing(6)
  return make(380, (t) => 0.7 * spring(t) * exp(-t / 0.11) + 0.35 * n() * exp(-t / 0.006))
}

/** Swallows what it was going to say. */
function gulp(): Samples {
  const tone = glide((t) => (t < 0.045 ? 330 - 2600 * t : 215 + 1500 * (t - 0.045)))
  return make(120, (t) => 0.7 * tone(t) * max(0, sin(PI * min(1, t / 0.11))) ** 1.5)
}

const tick = (hz: number): Samples => make(60, (t) => 0.7 * sin(TAU * hz * t) * exp(-t / 0.007) + 0.35 * sin(TAU * hz * 1.52 * t) * exp(-t / 0.004))

/** Nine new things to say come in with the wind. */
function wind(): Samples {
  const n = hissing(7)
  const a = new Ring(FOLEY_RATE)
  const b = new Ring(FOLEY_RATE)
  return make(760, (t, i) => {
    if (i % 64 === 0) {
      a.tune(320 + 2600 * t, 260 + 700 * t)
      b.tune(700 + 3600 * t, 500)
    }
    const x = n()
    return tanh(a.next(x) * 1.6 + b.next(x) * 0.5) * sin(PI * min(1, t / 0.75)) ** 2
  })
}

function stamp(): Samples {
  const n = hissing(8)
  const low = glide((t) => 48 + 110 * exp(-t / 0.02))
  return make(260, (t) => tanh(1.4 * (low(t) * exp(-t / 0.06) + 0.7 * n() * exp(-t / 0.007))))
}

/** Heard. A wooden bar with a tuned box under it. */
export const bar = (hz: number, ms = 1100): Samples =>
  make(ms, (t) => (0.62 * sin(TAU * hz * t) * exp(-t / 0.3) + 0.2 * sin(TAU * hz * 3.98 * t) * exp(-t / 0.05) + 0.1 * sin(TAU * hz * 9.2 * t) * exp(-t / 0.018)) * min(1, t / 0.0015))

export const FOLEY = { press, release, crash, crackle, paper, pop, alarm, muted, sit, gulp, wind, stamp, tick: () => tick(1150), tock: () => tick(860) } as const
export type Noise = keyof typeof FOLEY
