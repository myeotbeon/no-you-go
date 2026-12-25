/** Samples as a sound file, 16 bit, one channel. */
export function wav(samples: Float32Array, rate = 24_000): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const text = (at: number, s: string): void => void [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, s)) * 32767), true))
  return bytes
}

/** Bytes as letters, the only thing a page can hand to the program that has opened it. */
export function base64(bytes: Uint8Array): string {
  let letters = ''
  for (let i = 0; i < bytes.length; i += 8190) letters += String.fromCharCode(...bytes.subarray(i, i + 8190))
  return btoa(letters)
}

/** 16 bits, left and right in turns, as letters, piece by piece. */
export function* pieces(tape: AudioBuffer): Generator<string> {
  const [left, right] = [tape.getChannelData(0), tape.getChannelData(1)]
  const pcm = new Int16Array(left.length * 2)
  for (let i = 0; i < left.length; i++) {
    pcm[2 * i] = Math.max(-1, Math.min(1, left[i] as number)) * 32767
    pcm[2 * i + 1] = Math.max(-1, Math.min(1, right[i] as number)) * 32767
  }
  const bytes = new Uint8Array(pcm.buffer)
  for (let i = 0; i < bytes.length; i += 3_000_000) yield base64(bytes.subarray(i, i + 3_000_000))
}
