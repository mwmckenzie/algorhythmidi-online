import type { Table } from 'dexie'

import type { AlgorhythmidiDb } from './AlgorhythmidiDb'
import { toPlainData } from './toPlainData'
import { noteUnsaved } from './unsavedWrites'

/** The page is going away, and may take writes with it. */
let leaving = false
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => (leaving = true))
  window.addEventListener('pageshow', () => (leaving = false))
}

/** One row written or one deleted. */
export type Write =
  | { readonly table: Table; readonly put: unknown }
  | { readonly table: Table; readonly delete: string }

/**
 * Writes rows, in one transaction, for a change the screen already shows, or as the page is being
 * left: it is kept even if the page is reloaded the next moment.
 *
 * Two things make it so. The transaction is committed before this returns; Dexie's own writes
 * commit only once the page has handled the database's reply, and a page that is going away never
 * does. And the writes are noted in browser storage until the database has them, as the browser
 * still drops a transaction it hasn't begun when the page goes: the next start writes what is
 * still noted (AlgorhythmidiDb).
 */
export async function writeAtOnce(db: AlgorhythmidiDb, writes: readonly Write[]): Promise<void> {
  if (writes.length === 0) return
  const answered = noteUnsaved(
    writes.map(({ table, ...write }) => ({ table: table.name, ...write })),
  )
  try {
    if (db.isOpen()) await writeRaw(db, writes)
    else await writeOnceOpen(db, writes)
  } catch (error) {
    // Refused: the caller says so, and it isn't tried again. Cut off as the page goes: it is.
    if (!leaving) answered()
    throw error
  }
  answered()
}

function writeRaw(db: AlgorhythmidiDb, writes: readonly Write[]): Promise<void> {
  const names = [...new Set(writes.map((w) => w.table.name))]
  const transaction = db.backendDB().transaction(names, 'readwrite')
  const stored = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('The write was aborted'))
  })
  for (const w of writes) {
    const store = transaction.objectStore(w.table.name)
    if ('put' in w) store.put(toPlainData(w.put))
    else store.delete(w.delete)
  }
  transaction.commit()
  return stored
}

async function writeOnceOpen(db: AlgorhythmidiDb, writes: readonly Write[]): Promise<void> {
  await db.transaction('rw', [...new Set(writes.map((w) => w.table))], async () => {
    for (const w of writes) {
      if ('put' in w) await w.table.put(w.put)
      else await w.table.delete(w.delete)
    }
  })
}
