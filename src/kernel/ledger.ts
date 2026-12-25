/**
 * The booth's memory: an append-only list on this machine. No server, no account, no network.
 *
 * Every record is written with strict durability before the next player starts, so pulling the
 * power plug costs at most the round that was being played. If the disk refuses (private window,
 * full disk), the game keeps running from memory, says so, and keeps trying.
 */
export interface Stamped {
  /** wall-clock time the record was made, ms since epoch */
  at: number
}

export type LedgerHealth = 'disk' | 'memory-only'

export interface LedgerFile<T> {
  format: 'booth-ledger'
  version: 1
  name: string
  records: T[]
}

const STORE = 'records'
/** ms */
const PATIENCE = 5000

export class Ledger<T extends Stamped> {
  readonly name: string
  readonly #records: T[] = []
  readonly #isRecord: (value: unknown) => value is T
  /** made, but not on the disk yet, in order */
  readonly #unsaved: T[] = []
  #factory: IDBFactory | undefined
  #db: IDBDatabase | undefined
  /** whoever is on the disk is in here as well */
  #read = false
  /** one after the other */
  #writing: Promise<void> = Promise.resolve()

  private constructor(name: string, isRecord: (v: unknown) => v is T, factory?: IDBFactory) {
    this.name = name
    this.#isRecord = isRecord
    this.#factory = factory
  }

  /** @param disk where to keep it; null for one that nobody will want to read tomorrow */
  static async open<T extends Stamped>(name: string, isRecord: (value: unknown) => value is T, disk?: IDBFactory | null): Promise<Ledger<T>> {
    let factory: IDBFactory | undefined
    try {
      factory = (disk === undefined ? globalThis.indexedDB : disk) ?? undefined
    } catch {
      // In a strict frame it is forbidden even to look at it.
    }
    const ledger = new Ledger(name, isRecord, factory)
    await ledger.flush()
    return ledger
  }

  get health(): LedgerHealth {
    return this.#db ? 'disk' : 'memory-only'
  }

  get size(): number {
    return this.#records.length
  }

  /** Everything since `from`, oldest first. */
  since(from: number): readonly T[] {
    return this.#records.filter((r) => r.at >= from)
  }

  /** In memory at once; the promise settles when the record is safe on disk, or when the disk has refused. */
  append(record: T): Promise<void> {
    this.#records.push(record)
    this.#unsaved.push(record)
    return this.flush()
  }

  /** Writes down whatever is not on the disk yet. What the disk refuses stays on the list for the next time. */
  flush(): Promise<void> {
    return (this.#writing = this.#writing.then(async () => {
      if (!this.#factory || (this.#read && this.#unsaved.length === 0)) return
      try {
        this.#db ??= await openDb(this.#factory, this.name)
        if (!this.#read) {
          // Usually this is the first thing in the morning. But a disk that only turns up at noon has a morning on it, too.
          const before = (await patiently(request<unknown[]>(this.#db.transaction(STORE, 'readonly').objectStore(STORE).getAll()))).filter(this.#isRecord)
          // In the meantime somebody may have put the same morning back by hand, from the file they had saved.
          const known = new Set(before.map((r) => JSON.stringify(r)))
          for (const list of [this.#records, this.#unsaved]) list.splice(0, list.length, ...list.filter((r) => !known.has(JSON.stringify(r))))
          this.#records.unshift(...before)
          // Another machine's day may have been added after this one's.
          this.#records.sort((a, b) => a.at - b.at)
          this.#read = true
        }
        const batch = this.#unsaved.slice()
        if (batch.length === 0) return
        const tx = this.#db.transaction(STORE, 'readwrite', { durability: 'strict' })
        for (const record of batch) tx.objectStore(STORE).add(record)
        await done(tx)
        this.#unsaved.splice(0, batch.length)
      } catch {
        this.#db?.close()
        this.#db = undefined
      }
    }))
  }

  toFile(): string {
    const file: LedgerFile<T> = { format: 'booth-ledger', version: 1, name: this.name, records: this.#records }
    return JSON.stringify(file)
  }

  /** Adds the records of another machine's file. Returns how many were new. */
  async merge(text: string): Promise<number> {
    const file = JSON.parse(text) as Partial<LedgerFile<unknown>>
    if (file.format !== 'booth-ledger' || file.version !== 1 || !Array.isArray(file.records)) {
      throw new TypeError('not a booth ledger file')
    }
    const known = new Set(this.#records.map((r) => JSON.stringify(r)))
    const fresh = file.records.filter(this.#isRecord).filter((r) => !known.has(JSON.stringify(r)))
    this.#records.push(...fresh)
    this.#records.sort((a, b) => a.at - b.at)
    this.#unsaved.push(...fresh)
    await this.flush()
    return fresh.length
  }

  close(): void {
    this.#db?.close()
    this.#db = this.#factory = undefined
  }
}

function openDb(factory: IDBFactory, name: string): Promise<IDBDatabase> {
  const open = factory.open(`booth:${name}`, 1)
  open.onupgradeneeded = () => open.result.createObjectStore(STORE, { autoIncrement: true })
  return patiently(request(open))
}

/** Some disks do not even say no. Nobody at a booth looks at a black screen for longer than this. */
function patiently<R>(answer: Promise<R>): Promise<R> {
  return new Promise((resolve, reject) => {
    const patience = setTimeout(() => reject(new Error('no answer')), PATIENCE)
    answer.then(resolve, reject).finally(() => clearTimeout(patience))
  })
}

function request<R>(req: IDBRequest<R>): Promise<R> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('request failed'))
  })
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'))
    tx.onerror = () => reject(tx.error ?? new Error('transaction failed'))
  })
}
