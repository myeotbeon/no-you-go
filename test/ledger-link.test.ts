import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Ledger } from '../src/kernel/ledger'
import { type Channel, type OpenChannel, StageLink, WallLink } from '../src/kernel/link'
import { Scope } from '../src/kernel/scope'

interface Row {
  at: number
  name: string
}
const isRow = (v: unknown): v is Row =>
  typeof v === 'object' && v !== null && typeof (v as Row).at === 'number' && typeof (v as Row).name === 'string'

describe('Ledger', () => {
  it('survives the power plug: a new process reads what the old one wrote', async () => {
    const disk = new IDBFactory()
    const before = await Ledger.open('t', isRow, disk)
    await before.append({ at: 1, name: 'ada' })
    await before.append({ at: 2, name: 'bo' })
    const after = await Ledger.open('t', isRow, disk)
    expect(after.health).toBe('disk')
    expect(after.since(0).map((r) => r.name)).toEqual(['ada', 'bo'])
    expect(after.since(2)).toHaveLength(1)
  })

  it('keeps running without a disk and says so', async () => {
    const ledger = await Ledger.open('t', isRow, null)
    await ledger.append({ at: 1, name: 'ada' })
    expect(ledger.health).toBe('memory-only')
    expect(ledger.size).toBe(1)
  })

  it('opens where a page may not keep anything, and where it is forbidden even to ask', async () => {
    const forbidden = new DOMException('The operation is insecure.', 'SecurityError')
    const strict = { open: () => { throw forbidden } } as unknown as IDBFactory
    expect((await Ledger.open('t', isRow, strict)).health).toBe('memory-only')
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, get: () => { throw forbidden } })
    try {
      const ledger = await Ledger.open('t', isRow)
      await ledger.append({ at: 1, name: 'ada' })
      expect(ledger.since(0)).toHaveLength(1)
    } finally {
      Reflect.deleteProperty(globalThis, 'indexedDB')
    }
  })

  it('does not wait for ever for a disk that says nothing at all', async () => {
    vi.useFakeTimers()
    try {
      const silent = { open: () => ({}) } as unknown as IDBFactory
      const opening = Ledger.open('t', isRow, silent)
      await vi.advanceTimersByTimeAsync(6000)
      expect((await opening).health).toBe('memory-only')
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not give up on a disk that has refused once', async () => {
    const disk = new IDBFactory()
    const ledger = await Ledger.open('t', isRow, disk)
    await ledger.append({ at: 1, name: 'ada' })
    const add = vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementationOnce(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    await ledger.append({ at: 2, name: 'bo' })
    expect(ledger.health).toBe('memory-only')
    expect(ledger.size).toBe(2)
    await Promise.all([ledger.append({ at: 3, name: 'cy' }), ledger.append({ at: 4, name: 'di' })])
    add.mockRestore()
    expect(ledger.health).toBe('disk')
    expect((await Ledger.open('t', isRow, disk)).since(0).map((r) => r.name)).toEqual(['ada', 'bo', 'cy', 'di'])
  })

  it('merges a second machine once, and refuses other files', async () => {
    const disk = new IDBFactory()
    const a = await Ledger.open('t', isRow, disk)
    const b = await Ledger.open('t', isRow, new IDBFactory())
    await a.append({ at: 5, name: 'ada' })
    await b.append({ at: 3, name: 'bo' })
    expect(await a.merge(b.toFile())).toBe(1)
    expect(await a.merge(b.toFile())).toBe(0)
    expect(a.since(0).map((r) => r.name)).toEqual(['bo', 'ada'])
    expect((await Ledger.open('t', isRow, disk)).since(0).map((r) => r.name)).toEqual(['bo', 'ada'])
    await expect(a.merge('{"format":"other"}')).rejects.toThrow(TypeError)
  })
})

/** A channel hub that can drop messages, like a window that is being reloaded. */
function hub(): { open: OpenChannel; drop: { on: boolean } } {
  const channels = new Set<Channel>()
  const drop = { on: false }
  const open: OpenChannel = () => {
    const self: Channel = {
      onmessage: null,
      postMessage: (data) => {
        if (drop.on) return
        for (const other of channels) if (other !== self) other.onmessage?.({ data: structuredClone(data) } as MessageEvent)
      },
      close: () => channels.delete(self),
    }
    channels.add(self)
    return self
  }
  return { open, drop }
}

describe('Stage and wall', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const wallLog = (): { log: string[]; handlers: ConstructorParameters<typeof WallLink<number, string>>[2] } => {
    const log: string[] = []
    return {
      log,
      handlers: {
        state: (s) => log.push(`state ${s}`),
        event: (e) => log.push(`event ${e}`),
        live: (l) => log.push(l ? 'live' : 'lost'),
      },
    }
  }

  it('a wall plugged in at noon gets the whole picture', () => {
    const { open } = hub()
    let seen = 0
    const stage = new StageLink<number, string>(new Scope('stage'), 'x', () => seen, undefined, open)
    seen = 41
    const { log, handlers } = wallLog()
    new WallLink(new Scope('wall'), 'x', handlers, () => performance.now(), open)
    stage.emit('strike')
    expect(log).toEqual(['live', 'state 41', 'event strike'])
  })

  it('asks again when it has missed a message', () => {
    const { open, drop } = hub()
    let seen = 1
    const stage = new StageLink<number, string>(new Scope('stage'), 'x', () => seen, undefined, open)
    const { log, handlers } = wallLog()
    new WallLink(new Scope('wall'), 'x', handlers, () => performance.now(), open)
    drop.on = true
    seen = 2
    stage.publish()
    drop.on = false
    stage.emit('late')
    expect(log).toEqual(['live', 'state 1', 'state 2'])
  })

  it('hears what is said in the wrong window', () => {
    const { open } = hub()
    const heard: (string | undefined)[] = []
    new StageLink<number, string, string>(new Scope('stage'), 'x', () => 1, (word) => heard.push(word), open)
    const wall = new WallLink<number, string, string>(new Scope('wall'), 'x', wallLog().handlers, () => performance.now(), open)
    wall.say('space')
    expect(heard).toEqual([undefined, 'space'])
  })

  it('admits it when the stage goes quiet, and recovers', () => {
    const { open, drop } = hub()
    const scope = new Scope('stage')
    new StageLink<number, string>(scope, 'x', () => 7, undefined, open)
    const { log, handlers } = wallLog()
    new WallLink(new Scope('wall'), 'x', handlers, () => performance.now(), open)
    drop.on = true
    vi.advanceTimersByTime(5000)
    expect(log.at(-1)).toBe('lost')
    drop.on = false
    vi.advanceTimersByTime(1500)
    expect(log).toContain('lost')
    expect(log.at(-1)).toMatch(/state 7|live/)
  })
})
