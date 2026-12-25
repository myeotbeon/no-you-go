/**
 * What somebody has typed, as the address of this file on the web.
 * It has to be https: a telephone gives everything else no sound, and tells whoever opens it to go away.
 * @returns null if it cannot be one, and nothing at all for nothing at all
 */
export function addressOf(typed: string): string | null {
  const text = typed.trim()
  if (text === '') return ''
  const full = /^[a-z]+:/i.test(text) ? text : `https://${text}`
  if (!URL.canParse(full)) return null
  const { protocol, hostname, origin, pathname, search } = new URL(full)
  // What comes after the # is the minute, and it is ours.
  return protocol === 'https:' && hostname.includes('.') ? origin + pathname + search : null
}
