import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Look } from '@/core/looks/Look'
import type { Stage } from '@/core/stages/Stage'

import { Looks } from './Looks'
import { AlgorhythmidiDb } from './AlgorhythmidiDb'
import { Stages } from './Stages'
import { writeAtOnce } from './writeAtOnce'

const look = { id: 'b', name: 'Middle', builtIn: false } as Look
const draft = { id: 'latest', title: 'Air · 1', bytes: new Uint8Array([1, 200, 255]) }

describe('writeAtOnce', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('has committed an edit before it returns, so a reload right after keeps it', async () => {
    const db = new AlgorhythmidiDb(`at-once-${crypto.randomUUID()}`)
    await db.open()
    const commit = vi.spyOn(IDBTransaction.prototype, 'commit')
    const written = new Looks(db).put(look)
    expect(commit).toHaveBeenCalledTimes(1)
    // The page goes: nothing it still meant to do happens.
    db.close()
    await written
    await db.open()
    expect(await db.looks.get('b')).toEqual(look)
    db.close()
  })

  it('does the same for a look and a stage', async () => {
    const db = new AlgorhythmidiDb(`others-${crypto.randomUUID()}`)
    await db.open()
    const commit = vi.spyOn(IDBTransaction.prototype, 'commit')
    const writes = [
      new Looks(db).put({ id: 'l' } as Look),
      new Stages(db).put({ id: 's' } as Stage),
      new Looks(db).delete('l'),
      new Stages(db).delete('s'),
    ]
    expect(commit).toHaveBeenCalledTimes(writes.length)
    await Promise.all(writes)
    expect([await db.looks.count(), await db.stages.count()]).toEqual([0, 0])
    db.close()
  })

  it('finishes at the next start what a page that went away never got stored', async () => {
    const name = `cut-off-${crypto.randomUUID()}`
    const before = new AlgorhythmidiDb(name)
    await before.open()
    await before.looks.put({ id: 'gone' } as Look)
    // The browser drops what it hasn't begun when the page goes: nothing is stored, no answer.
    vi.spyOn(before, 'backendDB').mockReturnValue({
      transaction: () => ({
        objectStore: () => ({ put: () => undefined, delete: () => undefined }),
        commit: () => undefined,
      }),
    } as unknown as IDBDatabase)
    void writeAtOnce(before, [
      { table: before.looks, put: look },
      { table: before.drafts, put: draft },
    ])
    void writeAtOnce(before, [{ table: before.looks, put: { ...look, name: 'Later' } }])
    void writeAtOnce(before, [{ table: before.looks, delete: 'gone' }])
    vi.restoreAllMocks()
    before.close()

    const after = new AlgorhythmidiDb(name)
    expect(await after.looks.get('b')).toEqual({ ...look, name: 'Later' })
    expect(await after.looks.get('gone')).toBeUndefined()
    const kept = await after.drafts.get('latest')
    expect(kept?.title).toBe(draft.title)
    expect([...((kept?.bytes ?? []) as unknown as Uint8Array)]).toEqual([1, 200, 255])
    // Once only.
    expect(localStorage.getItem('algorhythmidi.unsaved')).toBeNull()
    after.close()
  })

  it('leaves nothing to finish once a write is stored, or refused', async () => {
    const db = new AlgorhythmidiDb(`answered-${crypto.randomUUID()}`)
    await db.open()
    const writing = new Looks(db).put(look)
    expect(localStorage.getItem('algorhythmidi.unsaved')).not.toBeNull()
    await writing
    expect(localStorage.getItem('algorhythmidi.unsaved')).toBeNull()
    const { id: _, ...noId } = look
    await new Looks(db).put(noId as Look).catch(() => undefined)
    expect(localStorage.getItem('algorhythmidi.unsaved')).toBeNull()
    db.close()
  })

  it('writes as usual while the database is still opening', async () => {
    const db = new AlgorhythmidiDb(`opening-${crypto.randomUUID()}`)
    await new Looks(db).put(look)
    expect(await db.looks.get('b')).toEqual(look)
    db.close()
  })

  it('fails when the row cannot be stored', async () => {
    const db = new AlgorhythmidiDb(`bad-${crypto.randomUUID()}`)
    await db.open()
    const { id: _, ...noId } = look
    await expect(new Looks(db).put(noId as Look)).rejects.toThrow(/Data provided/)
    db.close()
  })
})
