const today = new Map<string, string>()

/** One of the few small things that this browser remembers from one day to the next, or nothing. */
export function recall(key: string): string {
  const known = today.get(key)
  if (known !== undefined) return known
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

/** A page in a strict frame is not allowed to remember anything. Then it lasts until somebody closes the window. */
export function remember(key: string, value: string): void {
  today.set(key, value)
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not allowed, or no room left.
  }
}
