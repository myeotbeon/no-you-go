/** A QR code: some letters, and after them as many digits as it takes. ISO 18004, without everything we do not need. */
export type Modules = readonly (readonly boolean[])[]

/** Error correction: how many codewords in each block, and how many blocks, for versions 1 to 25. */
const LOW = {
  mark: 1,
  extra: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26],
  blocks: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12],
}
const MEDIUM = {
  mark: 0,
  extra: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28],
  blocks: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21],
}
type Level = typeof LOW

const sizeOf = (version: number): number => 17 + 4 * version

/** The middles of the small squares, in both directions. */
function squares(version: number): number[] {
  if (version === 1) return []
  const count = Math.floor(version / 7) + 2
  const step = Math.ceil((sizeOf(version) - 13) / (2 * count - 2)) * 2
  return [6, ...Array.from({ length: count - 1 }, (_, i) => sizeOf(version) - 7 - (count - 2 - i) * step)]
}

/** How many codewords fit into everything that is not a pattern. */
function room(version: number): number {
  const count = squares(version).length
  let bits = (16 * version + 128) * version + 64
  if (count > 0) bits -= (25 * count - 10) * count - 55
  if (version >= 7) bits -= 36
  return Math.floor(bits / 8)
}

const extraOf = (level: Level, version: number): number => (level.extra[version - 1] as number) * (level.blocks[version - 1] as number)

function multiply(a: number, b: number): number {
  let product = 0
  for (let bit = 7; bit >= 0; bit--) product = (product << 1) ^ ((product >>> 7) * 0x11d) ^ (((b >>> bit) & 1) * a)
  return product
}

/** Reed and Solomon: what is left of the data after dividing it by a polynomial. */
function remainder(data: readonly number[], degree: number): number[] {
  const divisor = Array.from({ length: degree }, (_, i): number => (i === degree - 1 ? 1 : 0))
  for (let i = 0, root = 1; i < degree; i++, root = multiply(root, 2)) {
    for (let k = 0; k < degree; k++) divisor[k] = multiply(divisor[k] as number, root) ^ (divisor[k + 1] ?? 0)
  }
  const left = Array.from({ length: degree }, () => 0)
  for (const byte of data) {
    const factor = byte ^ (left.shift() as number)
    left.push(0)
    divisor.forEach((d, k) => (left[k] = (left[k] as number) ^ multiply(d, factor)))
  }
  return left
}

/** Letters eight bits each, digits three in ten. */
function message(letters: string, digits: string, version: number): string {
  const bits = (value: number, length: number): string => value.toString(2).padStart(length, '0')
  const text = [...new TextEncoder().encode(letters)]
  const small = version < 10
  return [
    '0100', bits(text.length, small ? 8 : 16), ...text.map((byte) => bits(byte, 8)),
    '0001', bits(digits.length, small ? 10 : 12), ...(digits.match(/\d{1,3}/g) ?? []).map((three) => bits(Number(three), [0, 4, 7, 10][three.length] as number)),
  ].join('')
}

/** The data in blocks, each with its own correction, and then all of them shuffled together, so that one stain hits every block a little. */
function codewords(message: string, version: number, level: Level): number[] {
  const all = room(version)
  const space = all - extraOf(level, version)
  let bits = message + '0'.repeat(Math.min(4, space * 8 - message.length))
  bits += '0'.repeat((8 - (bits.length % 8)) % 8)
  const data = (bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2))
  for (let i = 0; data.length < space; i++) data.push(i % 2 === 0 ? 0xec : 0x11)
  const count = level.blocks[version - 1] as number
  const extra = level.extra[version - 1] as number
  const long = all % count
  const blocks: { data: number[]; extra: number[] }[] = []
  for (let i = 0, from = 0; i < count; i++) {
    const length = Math.floor(all / count) - extra + (i >= count - long ? 1 : 0)
    const part = data.slice(from, (from += length))
    blocks.push({ data: part, extra: remainder(part, extra) })
  }
  const out: number[] = []
  const deal = (rows: readonly number[][]): void => {
    for (let i = 0; i < Math.max(...rows.map((row) => row.length)); i++) for (const row of rows) if (i < row.length) out.push(row[i] as number)
  }
  deal(blocks.map((block) => block.data))
  deal(blocks.map((block) => block.extra))
  return out
}

const MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

/** How hard a picture would be to read: long runs, big blots, things that look like a corner, too much of one colour. */
function trouble(m: Modules): number {
  const size = m.length
  const lines = [...m.map((row) => row.map(Number).join('')), ...m.map((_, x) => m.map((row) => Number(row[x])).join(''))]
  let points = 0
  for (const line of lines) {
    for (const run of line.match(/0{5,}|1{5,}/g) ?? []) points += run.length - 2
    for (const corner of ['10111010000', '00001011101']) for (let at = line.indexOf(corner); at >= 0; at = line.indexOf(corner, at + 1)) points += 40
  }
  for (let y = 1; y < size; y++) {
    for (let x = 1; x < size; x++) {
      const here = m[y]?.[x]
      if (here === m[y]?.[x - 1] && here === m[y - 1]?.[x] && here === m[y - 1]?.[x - 1]) points += 3
    }
  }
  const dark = m.flat().filter(Boolean).length / size ** 2
  return points + 10 * Math.floor(Math.abs(dark - 0.5) * 20)
}

/** Ten or twelve bits of correction behind a few that matter. */
const guarded = (value: number, length: number, polynomial: number): number => {
  let rest = value
  for (let i = 0; i < length; i++) rest = (rest << 1) ^ ((rest >>> (length - 1)) * polynomial)
  return (value << length) | rest
}

/** @returns null if it would not fit into version 25: no camera reads that from where people stand */
export function qr(letters: string, digits: string): Modules | null {
  const fits = (version: number, level: Level): boolean => message(letters, digits, version).length <= (room(version) - extraOf(level, version)) * 8
  const version = LOW.extra.findIndex((_, i) => fits(i + 1, LOW)) + 1
  if (version === 0) return null
  // The same size, but it can lose twice as much.
  const level = fits(version, MEDIUM) ? MEDIUM : LOW
  const size = sizeOf(version)
  const fixed = Array.from({ length: size }, () => Array.from({ length: size }, (): boolean | null => null))
  const put = (x: number, y: number, dark: boolean): void => {
    if (fixed[y]?.[x] !== undefined) (fixed[y] as (boolean | null)[])[x] = dark
  }
  for (let i = 0; i < size; i++) {
    put(6, i, i % 2 === 0)
    put(i, 6, i % 2 === 0)
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const far = Math.max(Math.abs(dx), Math.abs(dy))
      put(cx + dx, cy + dy, far !== 2 && far !== 4)
    }
  }
  const middles = squares(version)
  const last = middles.length - 1
  middles.forEach((cy, i) => middles.forEach((cx, k) => {
    if ((i === 0 && k === 0) || (i === 0 && k === last) || (i === last && k === 0)) return
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) put(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
  }))
  if (version >= 7) {
    const bits = guarded(version, 12, 0x1f25)
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1
      put(size - 11 + (i % 3), Math.floor(i / 3), dark)
      put(Math.floor(i / 3), size - 11 + (i % 3), dark)
    }
  }
  const format = (mask: number, to: (x: number, y: number, dark: boolean) => void): void => {
    const bits = guarded((level.mark << 3) | mask, 10, 0x537) ^ 0x5412
    for (let i = 0; i < 15; i++) {
      const dark = ((bits >>> i) & 1) === 1
      if (i < 8) {
        to(8, i < 6 ? i : i + 1, dark)
        to(size - 1 - i, 8, dark)
      } else {
        to(i < 9 ? 7 : 14 - i, 8, dark)
        to(8, size - 15 + i, dark)
      }
    }
    to(8, size - 8, true)
  }
  format(0, put)

  // Up and down in columns two wide, from the right, around everything that is there already.
  const words = codewords(message(letters, digits, version), version, level)
  const bitAt = (i: number): boolean => (((words[i >>> 3] ?? 0) >>> (7 - (i & 7))) & 1) === 1
  const free: [number, number][] = []
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5
    for (let i = 0; i < size; i++) for (const x of [right, right - 1]) {
      const y = up ? size - 1 - i : i
      if (fixed[y]?.[x] === null) free.push([x, y])
    }
  }
  const pictures = MASKS.map((mask, i) => {
    const m = fixed.map((row) => row.map((dark) => dark === true))
    const to = (x: number, y: number, dark: boolean): void => void ((m[y] as boolean[])[x] = dark)
    free.forEach(([x, y], k) => to(x, y, bitAt(k) !== mask(x, y)))
    format(i, to)
    return m
  })
  return pictures.map((m) => ({ m, points: trouble(m) })).reduce((a, b) => (b.points < a.points ? b : a)).m
}
