import { toPlainData } from './toPlainData'

const STORAGE_KEY = 'algorhythmidi.unsaved'

/** A row put in a table, or one deleted from it by its key. */
export type NotedWrite =
  | { readonly table: string; readonly put: unknown }
  | { readonly table: string; readonly delete: string }

interface Note {
  readonly id: string
  readonly writes: readonly NotedWrite[]
}

/** Bytes as base64 under this name: JSON has none (a take's input). */
const BYTES = '$bytes'

function encode(value: unknown): unknown {
  if (value instanceof Uint8Array) {
    let text = ''
    for (const byte of value) text += String.fromCharCode(byte)
    return { [BYTES]: btoa(text) }
  }
  if (Array.isArray(value)) return value.map(encode)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encode(item)]))
}

function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode)
  if (typeof value !== 'object' || value === null) return value
  const bytes = (value as Record<string, unknown>)[BYTES]
  if (typeof bytes === 'string') return Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decode(item)]))
}

function read(): readonly Note[] {
  try {
    const notes: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(notes) ? (notes as Note[]) : []
  } catch {
    return []
  }
}

function store(notes: readonly Note[]): void {
  try {
    if (notes.length === 0) localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(notes))
  } catch {
    // No browser storage, or it's full: the write itself still goes to the database.
  }
}

/**
 * Notes writes on their way to the database, in browser storage, which is written at once: a page
 * that goes away can take a database write with it, however early it was asked for. Call what it
 * returns once the database has answered.
 */
export function noteUnsaved(writes: readonly NotedWrite[]): () => void {
  const id = crypto.randomUUID()
  store([...read(), { id, writes: encode(toPlainData(writes)) as NotedWrite[] }])
  return () => store(read().filter((note) => note.id !== id))
}

/** The row a write is about. Tables written this way have `id` as their key, appState `key`. */
function rowOf(write: NotedWrite): string {
  if ('delete' in write) return `${write.table}/${write.delete}`
  const { id, key } = write.put as { readonly id?: unknown; readonly key?: unknown }
  return `${write.table}/${String(id ?? key)}`
}

/**
 * What an earlier page noted and never heard back about: the last write of each row. `done` forgets
 * it all.
 */
export function takeUnsaved(): {
  readonly writes: readonly NotedWrite[]
  readonly done: () => void
} {
  const notes = read()
  const ids = new Set(notes.map((note) => note.id))
  return {
    writes: [
      ...new Map(notes.flatMap((note) => note.writes).map((w) => [rowOf(w), w])).values(),
    ].map((w) => decode(w) as NotedWrite),
    done: () => store(read().filter((note) => !ids.has(note.id))),
  }
}
