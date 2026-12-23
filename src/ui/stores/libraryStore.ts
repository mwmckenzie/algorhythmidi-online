import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import type { NoteColourSets } from '@/core/color/NoteColourSets'
import type { HandExportOptions } from '@/core/hands/applyHandAssignment'
import type { HandReview } from '@/core/hands/HandReview'
import type { HandSettings } from '@/core/hands/HandSettings'
import { filterEntries } from '@/core/library/filterEntries'
import { groupEntries } from '@/core/library/groupEntries'
import type { LibraryEntry } from '@/core/library/LibraryEntry'
import type { LibrarySortField } from '@/core/library/LibrarySortField'
import { matchesSearch } from '@/core/library/matchesSearch'
import { normalizeTags } from '@/core/library/normalizeTags'
import type { SongMetaFields } from '@/core/library/SongMetaFields'
import type { SongSource } from '@/core/library/SongSource'
import { sortEntries } from '@/core/library/sortEntries'
import type { MeterOverride } from '@/core/timing/MeterOverride'
import { browserStorage } from '@/data/browserStorage'
import { fetchBundledSongs } from '@/data/fetchBundledSongs'
import type { HandDetails } from '@/data/HandDetails'
import type { ImportReport } from '@/data/ImportReport'
import type { GeneratedUpload } from '@/data/GeneratedUpload'
import type { LastOpened } from '@/data/LastOpened'
import { Library } from '@/data/Library'
import type { OpenedSong } from '@/data/OpenedSong'
import type { StoredGeneration } from '@/data/StoredGeneration'
import type { StorageStatus } from '@/data/StorageStatus'
import type { UploadFile } from '@/data/UploadFile'
import type { UploadResult } from '@/data/UploadResult'

import { HandsWorkerClient } from '../hands/HandsWorkerClient'
import { runHandsPass } from '../hands/runHandsPass'
import { whenIdle } from '../hands/whenIdle'
import { songIsPlaying } from '../playback/sharedSession'
import { appDatabase } from './appDatabase'
import { useSettingsStore } from './settingsStore'
import type { LookEdits } from '@/core/looks/LookEdits'
import type { LookPins } from '@/core/looks/LookPins'

const collator = new Intl.Collator(undefined, { sensitivity: 'base' })

/**
 * The song library for the UI: entries, list view state (kept while visiting the player), and
 * actions that write through the Library service and refresh the list.
 */
export const useLibraryStore = defineStore('library', () => {
  // The service and its Dexie database stay outside reactivity.
  const library = new Library(
    appDatabase(),
    fetchBundledSongs(import.meta.env.BASE_URL),
    browserStorage,
  )
  const settings = useSettingsStore()
  const handsWorker = new HandsWorkerClient()

  const entries = shallowRef<readonly LibraryEntry[]>([])
  const loaded = ref(false)
  const storage = ref<StorageStatus | null>(null)

  const search = ref('')
  const sortField = ref<LibrarySortField>('title')
  const sortDirection = ref<'asc' | 'desc'>('asc')
  const groupBy = ref<'none' | 'composer' | 'tag'>('none')
  const tagFilter = ref<string[]>([])
  const sourceFilter = ref<SongSource | 'all'>('all')

  const allTags = computed(() =>
    normalizeTags(entries.value.flatMap((e) => e.tags)).sort((a, b) => collator.compare(a, b)),
  )

  const visible = computed(() =>
    sortEntries(
      filterEntries(
        entries.value.filter((e) => matchesSearch(e, search.value)),
        { tags: tagFilter.value, source: sourceFilter.value },
      ),
      sortField.value,
      sortDirection.value,
    ),
  )

  const groups = computed(() => groupEntries(visible.value, groupBy.value))

  /** Started once, on the first load (uploads and imports always get current facts). */
  let factsChecked = false

  /**
   * Recomputes uploads whose stored facts predate FACTS_VERSION, in the background; the list
   * (and so the picker and library) updates as each one is saved.
   */
  function refreshStaleFacts(): void {
    if (factsChecked) return
    factsChecked = true
    library
      .refreshStaleFacts(async () => {
        entries.value = await library.entries()
      })
      .catch((e: unknown) => console.warn("[library] Couldn't update stored song facts:", e))
  }

  /** Detects a song's hands and stores them; false when the song is gone. */
  async function detect(songId: string): Promise<boolean> {
    const bytes = await library.songBytes(songId)
    const detected = await handsWorker.detect(bytes, settings.settings.hands.defaultAlgorithm)
    const saved = await library.saveDetection(songId, detected)
    if (saved) entries.value = await library.entries()
    return saved
  }

  /** New uploads, one after another, without holding the upload up. */
  async function detectUploads(results: readonly UploadResult[]): Promise<void> {
    if (!settings.settings.hands.detectOnUpload) return
    for (const result of results) {
      if (result.outcome !== 'added') continue
      try {
        await detect(result.songId)
      } catch (e) {
        console.warn(`[library] Couldn't detect the hands of ${result.fileName}:`, e)
      }
    }
  }

  /** Started once, on the first load. */
  let handsPassStarted = false

  /** Detects songs from before milestone 10.5 (or an older detector) in the background. */
  async function handsPass(): Promise<void> {
    if (handsPassStarted) return
    handsPassStarted = true
    const songIds = await library.songsToDetect()
    await runHandsPass({
      songIds,
      isPlaying: songIsPlaying,
      idle: whenIdle,
      wait: () => new Promise((resolve) => setTimeout(resolve, 1000)),
      // A song detected since the pass made its list (opened meanwhile) isn't done twice: that
      // would refresh the entries, and the open song's hands, for nothing.
      detect: async (songId) => !(await library.isDetected(songId)) && detect(songId),
      onFailed: (songId, e) => console.warn(`[library] Couldn't detect the hands of ${songId}:`, e),
    })
    await library.finishHandsPass()
  }

  async function refresh(): Promise<void> {
    entries.value = await library.entries()
    loaded.value = true
    refreshStaleFacts()
    handsPass().catch((e: unknown) => console.warn("[library] Couldn't detect hands:", e))
    // A tag may have disappeared with an edit or delete.
    const known = new Set(allTags.value.map((t) => t.toLocaleLowerCase()))
    tagFilter.value = tagFilter.value.filter((t) => known.has(t.toLocaleLowerCase()))
  }

  async function refreshStorage(): Promise<void> {
    storage.value = await browserStorage.status()
  }

  function toggleTag(tag: string): void {
    const key = tag.toLocaleLowerCase()
    const has = tagFilter.value.some((t) => t.toLocaleLowerCase() === key)
    tagFilter.value = has
      ? tagFilter.value.filter((t) => t.toLocaleLowerCase() !== key)
      : [...tagFilter.value, tag]
  }

  /** Runs a write, then refreshes the list. Throws on failure (callers report it). */
  async function write<T>(action: () => Promise<T>): Promise<T> {
    const result = await action()
    await refresh()
    return result
  }

  /** The last failed write, shown by the library and player until dismissed or a write succeeds. */
  const error = ref('')

  /** Logs a failure and keeps its message for the UI, so a failed write is never silent. */
  function reportError(what: string, e: unknown): void {
    const message = e instanceof Error ? e.message : String(e)
    console.error(`[library] Couldn't ${what}:`, e)
    error.value = `Couldn't ${what}: ${message}`
  }

  /**
   * For the edits the UI fires and forgets (metadata, hands, meter, delete): never throws.
   * Returns false when the write failed; the error is logged and shown.
   */
  async function persist(what: string, action: () => Promise<unknown>): Promise<boolean> {
    try {
      await write(action)
      error.value = ''
      return true
    } catch (e) {
      reportError(what, e)
      return false
    }
  }

  return {
    entries,
    loaded,
    storage,
    search,
    sortField,
    sortDirection,
    groupBy,
    tagFilter,
    sourceFilter,
    allTags,
    visible,
    groups,
    refresh,
    refreshStorage,
    toggleTag,
    error,
    reportError,
    clearError: (): void => {
      error.value = ''
    },
    openSong: async (songId: string): Promise<OpenedSong> => {
      // A bundled song never detected opens with its hands detected first (in the worker), not on
      // the channel map's guess: since milestone 12 many bundled files keep both hands on channel
      // 0, and the background pass may not have reached the song yet. Uploads follow the
      // "detect on upload" setting as before.
      const entry = entries.value.find((e) => e.songId === songId) ?? (await library.entry(songId))
      if (entry?.source === 'bundled' && entry.hands.source === 'default') {
        try {
          await detect(songId)
        } catch (e) {
          console.warn(`[library] Couldn't detect the hands of ${entry.fileName}:`, e)
        }
      }
      return library.openSong(songId)
    },
    startEntry: (): Promise<LastOpened> => library.startEntry(),
    /** Remembers where playback stopped; never throws. */
    setStoppedBar: async (bar: number): Promise<void> => {
      try {
        await library.setStoppedBar(bar)
      } catch (e) {
        console.error("[library] Couldn't remember where playback stopped:", e)
      }
    },
    /** Remembers what was opened (startup reopens it); never throws. */
    setLastOpened: async (songId: string, bar: number | null = null): Promise<boolean> => {
      try {
        await library.setLastOpened(songId, bar)
        return true
      } catch (e) {
        reportError('remember the last song', e)
        return false
      }
    },
    /** Keeps a generated song; its id, or null when that failed (reported). */
    addGenerated: async (song: GeneratedUpload): Promise<string | null> => {
      try {
        const songId = await write(() => library.addGenerated(song))
        await refreshStorage()
        return songId
      } catch (e) {
        reportError('keep the song', e)
        return null
      }
    },
    /** How a kept song was made; null for any other song. */
    generation: (songId: string): Promise<StoredGeneration | null> => library.generation(songId),
    upload: async (files: readonly UploadFile[]): Promise<UploadResult[]> => {
      const results = await write(() => library.upload(files))
      await refreshStorage()
      void detectUploads(results)
      return results
    },
    setMeta: (songId: string, fields: SongMetaFields) =>
      persist('save the song details', () => library.setMeta(songId, fields)),
    resetMeta: (songId: string) =>
      persist('reset the song details', () => library.resetMeta(songId)),
    /** A fresh title and composer guess from an upload's file; null if it can't be read. */
    guessMeta: async (songId: string) => {
      try {
        return await library.guessMeta(songId)
      } catch (e) {
        reportError('read the file', e)
        return null
      }
    },
    handDetails: async (songId: string): Promise<HandDetails> => {
      return library.handDetails(songId)
    },
    /** Saves the player's own hands; detection never changes them again. */
    setHands: (songId: string, next: HandSettings) =>
      persist('save the hands', async () => {
        const resolved = await handsWorker.resolve(await library.songBytes(songId), next)
        await library.setHands(songId, next, resolved)
      }),
    /** Splits with these settings for the Review page; stores nothing. */
    reviewHands: async (songId: string, next: HandSettings): Promise<HandReview> => {
      const entry = await library.entry(songId)
      const meter = {
        override: entry?.override ?? null,
        barOneStartTick: entry?.barOneStartTick ?? null,
      }
      return handsWorker.review(await library.songBytes(songId), next, meter)
    },
    /** A copy of the song's file with its current hands split. The stored song stays as it is. */
    exportHands: async (songId: string, options: HandExportOptions): Promise<Uint8Array> => {
      const { settings: current } = await library.handDetails(songId)
      return handsWorker.export(await library.songBytes(songId), current, options)
    },
    detectHands: (songId: string) => persist('detect the hands', () => detect(songId)),
    setOverride: (songId: string, override: MeterOverride) =>
      persist('save the meter override', () => library.setOverride(songId, override)),
    clearOverride: (songId: string) =>
      persist('clear the meter override', () => library.clearOverride(songId)),
    deleteUpload: async (songId: string): Promise<boolean> => {
      const ok = await persist('delete the upload', () => library.deleteUpload(songId))
      await refreshStorage()
      return ok
    },
    exportArchive: (
      sets: NoteColourSets,
      lookEdits: LookEdits,
      lookPins: LookPins = {},
    ): Promise<Uint8Array> => library.exportArchive(new Date(), sets, lookEdits, lookPins),
    importArchive: async (bytes: Uint8Array, sets: NoteColourSets): Promise<ImportReport> => {
      const report = await write(() => library.importArchive(bytes, sets))
      await refreshStorage()
      void detectUploads(report.uploads)
      return report
    },
  }
})
