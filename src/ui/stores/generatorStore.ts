import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'

import { GENERATOR_FIELDS } from '@/core/generate/GENERATOR_FIELDS'
import { GENERATOR_GROUPS } from '@/core/generate/GENERATOR_GROUPS'
import {
  GENERATOR_PRESETS,
  PRESETS_KEEP,
  type GeneratorPreset,
} from '@/core/generate/GENERATOR_PRESETS'
import type { Generation } from '@/core/generate/Generation'
import type { GeneratorKey, GeneratorSettings } from '@/core/generate/GeneratorSettings'
import { readGeneratorSettings } from '@/core/generate/readGeneratorSettings'
import { channelHandOf } from '@/core/hands/channelHandOf'
import type { HandOf } from '@/core/hands/HandOf'
import { importMidi } from '@/core/song/importMidi'
import type { Song } from '@/core/song/Song'
import { Drafts } from '@/data/Drafts'
import type { OpenedSong } from '@/data/OpenedSong'
import type { StoredDraft } from '@/data/StoredDraft'

import { GeneratorRun } from '../generate/GeneratorRun'
import { appDatabase } from './appDatabase'
import { useLibraryStore } from './libraryStore'

const STORAGE_KEY = 'algorhythmidi.generator'
const MAX_SEED = 1_000_000

/** A generated song, ready to play. */
export interface Draft {
  readonly stored: StoredDraft
  readonly song: Song
  readonly handOf: HandOf
}

interface Kept {
  settings: GeneratorSettings
  seed: number
  seedLocked: boolean
  playWhenReady: boolean
  autoKeep: boolean
  showing: 'original' | 'generated'
}

const newSeed = () => 1 + Math.floor(Math.random() * (MAX_SEED - 1))

function read(): Kept {
  let raw: Partial<Record<keyof Kept, unknown>> = {}
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (typeof parsed === 'object' && parsed !== null) raw = parsed
  } catch {
    // Unreadable: the defaults.
  }
  return {
    settings: readGeneratorSettings(raw.settings),
    seed: toSeed(raw.seed) ?? newSeed(),
    seedLocked: raw.seedLocked === true,
    playWhenReady: raw.playWhenReady !== false,
    autoKeep: raw.autoKeep === true,
    showing: raw.showing === 'generated' ? 'generated' : 'original',
  }
}

function toSeed(value: unknown): number | null {
  const seed = Math.round(Number(value))
  return Number.isFinite(seed) && seed >= 1 && seed <= MAX_SEED ? seed : null
}

/**
 * The studio's state: the song to learn from, the generator's settings and seed, and the song it
 * made last. Settings survive a reload in browser storage, the made song in the database.
 */
export const useGeneratorStore = defineStore('generator', () => {
  const library = useLibraryStore()
  const drafts = new Drafts(appDatabase())

  const initial = read()
  const settings = shallowRef<GeneratorSettings>(initial.settings)
  const seed = ref(initial.seed)
  const seedLocked = ref(initial.seedLocked)
  const playWhenReady = ref(initial.playWhenReady)
  const autoKeep = ref(initial.autoKeep)
  /** Which of the two is on the highway. */
  const showing = ref(initial.showing)

  const source = shallowRef<OpenedSong | null>(null)
  const draft = shallowRef<Draft | null>(null)
  const generating = ref(false)
  const error = ref('')
  let run: GeneratorRun | null = null
  let draftRead: Promise<void> | null = null

  watch([settings, seed, seedLocked, playWhenReady, autoKeep, showing], () => {
    const kept: Kept = {
      settings: settings.value,
      seed: seed.value,
      seedLocked: seedLocked.value,
      playWhenReady: playWhenReady.value,
      autoKeep: autoKeep.value,
      showing: showing.value,
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(kept))
    } catch {
      // Storage blocked: they still apply for this session.
    }
  })

  function set<K extends GeneratorKey>(key: K, value: GeneratorSettings[K]): void {
    settings.value = readGeneratorSettings({ ...settings.value, [key]: value })
  }

  const isDefault = (key: GeneratorKey) => settings.value[key] === GENERATOR_FIELDS[key].default

  /** Puts all settings, or one group's, back; returns what they were, for Undo. */
  function reset(groupId?: string): GeneratorSettings {
    const before = settings.value
    const keys = GENERATOR_GROUPS.filter((g) => groupId === undefined || g.id === groupId).flatMap(
      (g) => g.keys,
    )
    settings.value = readGeneratorSettings({
      ...before,
      ...Object.fromEntries(keys.map((key) => [key, undefined])),
    })
    return before
  }

  function restore(before: GeneratorSettings): void {
    settings.value = before
  }

  /** A preset over the settings as they are, keeping what a style leaves alone. */
  const withPreset = (preset: GeneratorPreset, now: GeneratorSettings) =>
    readGeneratorSettings({
      ...preset.settings,
      ...Object.fromEntries(PRESETS_KEEP.map((key) => [key, now[key]])),
    })

  function applyPreset(preset: GeneratorPreset): GeneratorSettings {
    const before = settings.value
    settings.value = withPreset(preset, before)
    return before
  }

  const same = (a: GeneratorSettings, b: GeneratorSettings) =>
    (Object.keys(GENERATOR_FIELDS) as GeneratorKey[]).every((key) => a[key] === b[key])

  const activePreset = computed(
    () =>
      GENERATOR_PRESETS.find((p) => same(withPreset(p, settings.value), settings.value))?.id ??
      null,
  )

  function setSeed(value: unknown): void {
    const next = toSeed(value)
    if (next !== null) seed.value = next
  }

  async function toDraft(stored: StoredDraft): Promise<Draft> {
    const song = await importMidi(new Uint8Array(stored.bytes), { fileName: stored.title })
    const channels = (hand: 'right' | 'left') =>
      song.channels.map((c) => c.channel).filter((c) => (stored.hands[c] ?? 'right') === hand)
    const handOf = channelHandOf({ right: channels('right'), left: channels('left') })
    return { stored, song, handOf }
  }

  /** The song made before a reload, once. */
  function loadDraft(): Promise<void> {
    draftRead ??= drafts
      .latest()
      .then(async (stored) => {
        if (stored !== null && draft.value === null) draft.value = await toDraft(stored)
      })
      .catch((e: unknown) => console.warn("[generator] Couldn't read the last song:", e))
    return draftRead
  }

  /** The made song belongs to the source on screen: the two can be compared. */
  const comparable = computed(
    () => draft.value !== null && draft.value.stored.sourceId === source.value?.entry.songId,
  )

  /** Writes a new song from the source; false when it failed or was stopped. */
  async function generate(): Promise<boolean> {
    const from = source.value
    if (from === null || generating.value) return false
    if (!seedLocked.value) seed.value = newSeed()
    const used = { settings: settings.value, seed: seed.value }
    generating.value = true
    error.value = ''
    const mine = new GeneratorRun({
      source: {
        song: from.song,
        hands: from.song.notes.map((n) => from.handOf(n)),
        override: from.override,
      },
      ...used,
    })
    run = mine
    try {
      const made = await mine.result
      const stored: StoredDraft = {
        id: 'latest',
        sourceId: from.entry.songId,
        sourceTitle: from.entry.title,
        title: `${from.entry.title} · ${used.seed}`,
        composer: from.entry.composer,
        ...used,
        hands: made.hands,
        stats: made.stats,
        createdAt: Date.now(),
        bytes: made.bytes.slice().buffer,
        keptAs: null,
      }
      const next = await toDraft(stored)
      // Another song was opened meanwhile: this one is no longer wanted.
      if (source.value?.entry.songId !== from.entry.songId) return false
      draft.value = next
      showing.value = 'generated'
      drafts
        .save(stored)
        .catch((e: unknown) => console.warn("[generator] Couldn't store the song:", e))
      if (autoKeep.value) void keep()
      return true
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      if (message !== 'Stopped') error.value = message
      return false
    } finally {
      if (run === mine) run = null
      generating.value = false
    }
  }

  function stop(): void {
    run?.stop()
  }

  /** Puts the made song in the library; its id there, or null when that failed. */
  async function keep(): Promise<string | null> {
    const kept = draft.value
    if (kept === null) return null
    const { stored } = kept
    if (stored.keptAs !== null) return stored.keptAs
    const { sourceId, sourceTitle, seed: usedSeed, stats, createdAt } = stored
    const songId = await library.addGenerated({
      bytes: new Uint8Array(stored.bytes),
      fileName: draftFileName(stored),
      title: stored.title,
      composer: stored.composer,
      hands: stored.hands,
      generation: {
        sourceId,
        sourceTitle,
        settings: stored.settings,
        seed: usedSeed,
        stats,
        createdAt,
      },
    })
    if (songId === null) return null
    const next = { ...stored, keptAs: songId }
    if (draft.value === kept) draft.value = { ...kept, stored: next }
    if (draft.value?.stored.createdAt === createdAt) await drafts.save(next)
    return songId
  }

  /** A kept song deleted from the library can be kept again. */
  function forget(songId: string): void {
    const now = draft.value
    if (now?.stored.keptAs === songId)
      draft.value = { ...now, stored: { ...now.stored, keptAs: null } }
  }

  /** Takes over how a song was made: its settings and its seed, locked. */
  function adopt(generation: Pick<Generation, 'settings' | 'seed'>): void {
    settings.value = readGeneratorSettings(generation.settings)
    seed.value = generation.seed
    seedLocked.value = true
  }

  return {
    settings,
    seed,
    seedLocked,
    playWhenReady,
    autoKeep,
    showing,
    source,
    draft,
    comparable,
    generating,
    error,
    activePreset,
    set,
    isDefault,
    reset,
    restore,
    applyPreset,
    setSeed,
    loadDraft,
    generate,
    stop,
    keep,
    forget,
    adopt,
  }
})

/** A file name any system takes. */
export function draftFileName(draft: Pick<StoredDraft, 'sourceTitle' | 'seed'>): string {
  const title = draft.sourceTitle.replace(/[\\/:*?"<>|]/g, '').trim() || 'song'
  return `${title} (generated ${draft.seed}).mid`
}
