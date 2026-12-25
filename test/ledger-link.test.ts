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

  it('does not wait for ever for a disk that opens, and then says nothing', async () => {
    vi.useFakeTimers()
    const read = vi.spyOn(IDBObjectStore.prototype, 'getAll').mockReturnValue({} as IDBRequest<unknown[]>)
    try {
      const opening = Ledger.open('t', isRow, new IDBFactory())
      await vi.advanceTimersByTimeAsync(6000)
      expect((await opening).health).toBe('memory-only')
    } finally {
      read.mockRestore()
      vi.useRealTimers()
    }
  })

  it('has the morning on the board as well when the disk only turns up at noon', async () => {
    const names = (ledger: Ledger<Row>): string[] => ledger.since(0).map((r) => r.name)
    const disk = new IDBFactory()
    const morning = await Ledger.open('t', isRow, disk)
    await morning.append({ at: 1, name: 'ada' })
    morning.close()
    let there = false
    const late = { open: (name: string, version: number) => {
      if (!there) throw new DOMException('not yet', 'UnknownError')
      return disk.open(name, version)
    } } as unknown as IDBFactory
    const noon = await Ledger.open('t', isRow, late)
    await noon.append({ at: 2, name: 'bo' })
    expect(noon.health).toBe('memory-only')
    expect(names(noon)).toEqual(['bo'])
    there = true
    await noon.flush()
    expect(noon.health).toBe('disk')
    expect(names(noon)).toEqual(['ada', 'bo'])
    await noon.append({ at: 3, name: 'cy' })
    expect(names(noon)).toEqual(['ada', 'bo', 'cy'])
    expect(names(await Ledger.open('t', isRow, disk))).toEqual(['ada', 'bo', 'cy'])
  })

  it('has nobody on the board twice when the staff were quicker than the disk', async () => {
    const names = (ledger: Ledger<Row>): string[] => ledger.since(0).map((r) => r.name)
    const disk = new IDBFactory()
    const morning = await Ledger.open('t', isRow, disk)
    await morning.append({ at: 1, name: 'ada' })
    await morning.append({ at: 2, name: 'bo' })
    const saved = morning.toFile()
    morning.close()
    let there = false
    const late = { open: (name: string, version: number) => {
      if (!there) throw new DOMException('not yet', 'UnknownError')
      return disk.open(name, version)
    } } as unknown as IDBFactory
    const noon = await Ledger.open('t', isRow, late)
    await noon.append({ at: 3, name: 'cy' })
    expect(await noon.merge(saved)).toBe(2)
    expect(names(noon)).toEqual(['ada', 'bo', 'cy'])
    there = true
    await noon.flush()
    expect(noon.health).toBe('disk')
    expect(names(noon)).toEqual(['ada', 'bo', 'cy'])
    expect(names(await Ledger.open('t', isRow, disk))).toEqual(['ada', 'bo', 'cy'])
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

  it('belongs to the window that was touched last when the game is open twice', () => {
    const { open } = hub()
    const words: string[] = []
    const window = (name: string, picture: number): { link: StageLink<number, string, string>; scope: Scope } => {
      const scope = new Scope(name)
      return { scope, link: new StageLink(scope, 'x', () => picture, (word) => void (word && words.push(`${name} hears ${word}`)), open) }
    }
    const one = window('one', 1)
    vi.advanceTimersByTime(1000)
    const two = window('two', 2)
    const { log, handlers } = wallLog()
    const wall = new WallLink<number, string, string>(new Scope('wall'), 'x', handlers, () => performance.now(), open)
    vi.advanceTimersByTime(5000)
    wall.say('space')
    expect(log).toEqual(['live', 'state 2'])
    one.link.touch()
    for (let i = 0; i < 100; i++) {
      one.link.emit('play')
      if (i % 10 === 0) two.link.publish()
      vi.advanceTimersByTime(100)
    }
    wall.say('enter')
    expect(log).toEqual(['live', 'state 2', 'state 1', ...Array<string>(100).fill('event play')])
    expect(words).toEqual(['two hears space', 'one hears enter'])
    // Somebody closes that one. The other one is still there.
    one.scope.close()
    vi.advanceTimersByTime(6000)
    expect(log.at(-1)).toBe('state 2')
  })

  it('belongs to the window that was touched last even if somebody puts the clock back', () => {
    const { open } = hub()
    const window = (name: string, picture: number): StageLink<number, string> => new StageLink(new Scope(name), 'x', () => picture, undefined, open)
    const one = window('one', 1)
    vi.advanceTimersByTime(1000)
    window('two', 2)
    const { log, handlers } = wallLog()
    new WallLink<number, string>(new Scope('wall'), 'x', handlers, () => performance.now(), open)
    vi.advanceTimersByTime(3000)
    expect(log.at(-1)).toBe('state 2')
    vi.setSystemTime(Date.now() - 3_600_000)
    one.touch()
    one.publish()
    expect(log.at(-1)).toBe('state 1')
    vi.advanceTimersByTime(10_000)
    expect(log.at(-1)).toBe('state 1')
  })

  it('does not take another game for a wall, and does not talk over it, even if both were opened at once', () => {
    const { open } = hub()
    let walls = 0
    for (const name of ['one', 'two']) new StageLink<number, string>(new Scope(name), 'x', () => 1, () => void walls++, open)
    const voices = new Set<number>()
    open('x').onmessage = ({ data }) => voices.add((data as { touched: number }).touched)
    vi.advanceTimersByTime(10_000)
    expect(walls).toBe(0)
    expect(voices.size).toBe(1)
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
