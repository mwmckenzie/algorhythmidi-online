import { Dexie, type Table } from 'dexie'

import type { Look } from '@/core/looks/Look'
import type { Stage } from '@/core/stages/Stage'

import type { AppStateRow } from './AppStateRow'
import type { StoredDetection } from './StoredDetection'
import type { StoredDraft } from './StoredDraft'
import type { StoredGeneration } from './StoredGeneration'
import type { StoredHandAssignment } from './StoredHandAssignment'
import type { StoredMeterOverride } from './StoredMeterOverride'
import type { StoredSongMeta } from './StoredSongMeta'
import type { StoredUpload } from './StoredUpload'
import { toPlainData } from './toPlainData'
import { takeUnsaved } from './unsavedWrites'

/**
 * The app's IndexedDB database. Its name must never be `pianomeister`: PianoMeister Online is
 * served from the same origin and keeps its own library under that name. Schema changes add a
 * new version() with an upgrade, never edit an existing one.
 */
export class AlgorhythmidiDb extends Dexie {
  readonly uploads!: Table<StoredUpload, string>
  readonly songMeta!: Table<StoredSongMeta, string>
  readonly meterOverrides!: Table<StoredMeterOverride, string>
  readonly handAssignments!: Table<StoredHandAssignment, string>
  readonly handDetections!: Table<StoredDetection, string>
  readonly appState!: Table<AppStateRow, string>
  readonly looks!: Table<Look, string>
  readonly stages!: Table<Stage, string>
  readonly generations!: Table<StoredGeneration, string>
  readonly drafts!: Table<StoredDraft, string>

  constructor(name = 'algorhythmidi') {
    super(name)
    this.version(1).stores({
      uploads: 'songId, addedAt',
      songMeta: 'songId',
      meterOverrides: 'songId',
      handAssignments: 'songId',
      handDetections: 'songId',
      appState: 'key',
      looks: 'id, createdAt',
      stages: 'id, createdAt',
      generations: 'songId',
      drafts: 'id',
    })
    // What the page before this one was still writing as it went (writeAtOnce), before anything
    // is read. A write that can't be made isn't tried again.
    this.on('ready', async (db) => {
      const { writes, done } = takeUnsaved()
      for (const write of writes) {
        try {
          const table = (db as Dexie).table(write.table)
          if ('put' in write) await table.put(write.put)
          else await table.delete(write.delete)
        } catch (error) {
          console.warn(`[data] Couldn't finish an earlier write to ${write.table}:`, error)
        }
      }
      done()
    })
    // Every write on every table stores plain data, so callers can't break a write by passing
    // Vue reactive state (IndexedDB rejects proxies with a DataCloneError).
    this.use({
      stack: 'dbcore',
      name: 'plainData',
      create: (down) => ({
        ...down,
        table: (name) => {
          const table = down.table(name)
          return {
            ...table,
            mutate: (request) =>
              table.mutate(
                request.type === 'add' || request.type === 'put'
                  ? { ...request, values: request.values.map(toPlainData) }
                  : request,
              ),
          }
        },
      }),
    })
  }
}
