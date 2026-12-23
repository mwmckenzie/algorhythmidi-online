import type { ColourSetMerge } from '@/core/color/ColourSetMerge'
import { EMPTY_COLOUR_SETS } from '@/core/color/EMPTY_COLOUR_SETS'
import type { NoteColourSets } from '@/core/color/NoteColourSets'
import { assignmentHandOf } from '@/core/hands/assignmentHandOf'
import type { CachedHands } from '@/core/hands/CachedHands'
import { channelHandOf } from '@/core/hands/channelHandOf'
import { computeVoiceStats } from '@/core/hands/computeVoiceStats'
import { defaultHands } from '@/core/hands/defaultHands'
import type { DetectedHands } from '@/core/hands/DetectedHands'
import { DETECTOR_VERSION } from '@/core/hands/DETECTOR_VERSION'
import { extractNotes } from '@/core/hands/extractNotes'
import { handsHash } from '@/core/hands/handsHash'
import type { HandOf } from '@/core/hands/HandOf'
import type { HandSettings } from '@/core/hands/HandSettings'
import { resolveSongHands } from '@/core/hands/resolveSongHands'
import { rolesFromChannels } from '@/core/hands/rolesFromChannels'
import { SPLIT_ALGORITHMS } from '@/core/hands/SPLIT_ALGORITHMS'
import { summariseHands } from '@/core/hands/summariseHands'
import { voiceId } from '@/core/hands/voiceId'
import { buildEntries } from '@/core/library/buildEntries'
import { computeSongFacts } from '@/core/library/computeSongFacts'
import { guessSongMetadata } from '@/core/library/guessSongMetadata'
import type { LibraryEntry } from '@/core/library/LibraryEntry'
import { normalizeTags } from '@/core/library/normalizeTags'
import type { SongManifest } from '@/core/library/SongManifest'
import type { SongMetaFields } from '@/core/library/SongMetaFields'
import { validateUpload } from '@/core/library/validateUpload'
import { readMidiFile } from '@/core/midi/readMidiFile'
import { importMidi } from '@/core/song/importMidi'
import { parseMidi } from '@/core/song/parseMidi'
import { readMidiText } from '@/core/song/readMidiText'
import { sha256Hex } from '@/core/song/sha256Hex'
import type { Song } from '@/core/song/Song'
import type { MeterOverride } from '@/core/timing/MeterOverride'

import type { BundledSongs } from './BundledSongs'
import type { HandDetails } from './HandDetails'
import type { ImportReport } from './ImportReport'
import type { LastOpened } from './LastOpened'
import type { OpenedSong } from './OpenedSong'
import type { AlgorhythmidiDb } from './AlgorhythmidiDb'
import type { GeneratedUpload } from './GeneratedUpload'
import type { StoredGeneration } from './StoredGeneration'
import type { UploadFile } from './UploadFile'
import type { UploadResult } from './UploadResult'
import { factsFailureKey, refreshStaleFacts } from './refreshStaleFacts'
import type { LookEdits } from '@/core/looks/LookEdits'
import type { LookPins } from '@/core/looks/LookPins'
import { writeAtOnce } from './writeAtOnce'

/** appState key: the DETECTOR_VERSION whose background pass has finished. */
const HANDS_PASS_KEY = 'handsPass'
const LAST_OPENED_KEY = 'lastOpened'

/**
 * The song library: bundled songs plus uploads, with metadata edits, meter overrides and hand
 * assignments. Plain TS over Dexie; the UI wraps it in a store.
 */
export class Library {
  private manifestPromise: Promise<SongManifest> | null = null
  private persistenceRequested = false
  /**
   * The last opened entry as this page knows it, so the bar can be noted as the page is being
   * left, when there is no time to read it first.
   */
  private opened: LastOpened | null = null

  constructor(
    private readonly db: AlgorhythmidiDb,
    private readonly bundled: BundledSongs,
    private readonly storage: { requestPersistence(): Promise<boolean | null> },
  ) {}

  manifest(): Promise<SongManifest> {
    this.manifestPromise ??= this.bundled.manifest().catch((e: unknown) => {
      this.manifestPromise = null
      throw e
    })
    return this.manifestPromise
  }

  async entries(): Promise<LibraryEntry[]> {
    const [manifest, uploads, meta, overrides, hands, detections] = await Promise.all([
      this.manifest(),
      this.db.uploads.orderBy('addedAt').toArray(),
      this.db.songMeta.toArray(),
      this.db.meterOverrides.toArray(),
      this.db.handAssignments.toArray(),
      this.db.handDetections.toArray(),
    ])
    return buildEntries(
      manifest,
      uploads,
      new Map(meta.map((m) => [m.songId, m.edit])),
      new Map(overrides.map((o) => [o.songId, o.override])),
      new Map(hands.map((h) => [h.songId, h])),
      new Map(detections.map((d) => [d.songId, d])),
    )
  }

  /**
   * Brings uploads' stored facts up to FACTS_VERSION in the background, one file at a time;
   * `onRefreshed` runs after each save (see refreshStaleFacts).
   */
  refreshStaleFacts(onRefreshed?: (songId: string) => void | Promise<void>) {
    return refreshStaleFacts(this.db, onRefreshed)
  }

  async entry(songId: string): Promise<LibraryEntry | null> {
    return (await this.entries()).find((e) => e.songId === songId) ?? null
  }

  async openSong(songId: string): Promise<OpenedSong> {
    const entry = await this.entry(songId)
    if (entry === null) throw new Error('Song not found in the library')
    const bytes = await this.fileBytes(entry)
    // A song's id is its file's hash, worked out when it entered the library: not again on open.
    const parsed = parseMidi(bytes, { fileName: entry.fileName })
    // A bundled song's first-bar offset travels with the song, so every bar map built from it
    // (player, cages, details) numbers bars as the score does.
    const song: Song =
      entry.barOneStartTick === null
        ? { id: songId, ...parsed }
        : { id: songId, ...parsed, barOneStartTick: entry.barOneStartTick }
    return {
      entry,
      song,
      handOf: await this.handOf(songId, song, bytes),
      override: entry.override,
    }
  }

  /** A song's MIDI file. */
  async songBytes(songId: string): Promise<Uint8Array> {
    const entry = await this.entry(songId)
    if (entry === null) throw new Error('Song not found in the library')
    return this.fileBytes(entry)
  }

  private async fileBytes(entry: LibraryEntry): Promise<Uint8Array> {
    if (entry.source === 'bundled') return this.bundled.bytes(entry.fileName)
    const upload = await this.db.uploads.get(entry.songId)
    return new Uint8Array(upload?.bytes ?? new ArrayBuffer(0))
  }

  /**
   * Every note's hand. Reads the stored, resolved hands: a split only runs here when the user's
   * hands were resolved by an older version of the methods.
   */
  private async handOf(songId: string, song: Song, bytes: Uint8Array): Promise<HandOf> {
    const row = await this.db.handAssignments.get(songId)
    if (row !== undefined) {
      const current =
        row.resolved.hash === handsHash(row.settings)
          ? assignmentHandOf(song.noteIds, row.resolved.hands)
          : null
      if (current !== null) return current
      const resolved = resolveSongHands(bytes, row.settings)
      await this.db.handAssignments.put({ ...row, resolved })
      const fresh = assignmentHandOf(song.noteIds, resolved.hands)
      if (fresh !== null) return fresh
    }
    const detected = await this.db.handDetections.get(songId)
    return (
      (detected === undefined ? null : assignmentHandOf(song.noteIds, detected.resolved.hands)) ??
      channelHandOf(defaultHands(song.channels))
    )
  }

  /** A song's hands in full: voices, the settings in effect and detection's reasons. */
  async handDetails(songId: string): Promise<HandDetails> {
    const bytes = await this.songBytes(songId)
    const song = parseMidi(bytes, { fileName: '' })
    const [row, detected, entry] = await Promise.all([
      this.db.handAssignments.get(songId),
      this.db.handDetections.get(songId),
      this.entry(songId),
    ])
    if (entry === null) throw new Error('Song not found in the library')
    let voices = detected?.voices
    if (voices === undefined) {
      const file = readMidiFile(bytes)
      voices = computeVoiceStats(file, extractNotes(file))
    }
    const settings =
      row !== undefined
        ? row.settings
        : (detected?.settings ?? {
            roles: rolesFromChannels(voices, defaultHands(song.channels)),
            algorithm: SPLIT_ALGORITHMS[0].id,
            params: {},
            flips: {},
          })
    return {
      hands: entry.hands,
      voices,
      settings,
      detected: detected?.settings ?? null,
      guesses: detected?.guesses ?? [],
    }
  }

  /** Saves the user's own hands: from now on detection doesn't decide this song's. */
  async setHands(songId: string, settings: HandSettings, resolved: CachedHands): Promise<void> {
    await this.db.handAssignments.put({ songId, settings, resolved })
  }

  /** Stores what detection found, unless the song is gone. Never touches the user's hands. */
  async saveDetection(songId: string, detected: DetectedHands): Promise<boolean> {
    if ((await this.entry(songId)) === null) return false
    await this.db.handDetections.put({ songId, ...detected })
    return true
  }

  /** True when the song has a detection from the current detector (the pass can skip it). */
  async isDetected(songId: string): Promise<boolean> {
    const detected = await this.db.handDetections.get(songId)
    return detected !== undefined && detected.detectorVersion >= DETECTOR_VERSION
  }

  /**
   * Songs the background pass should detect: on its first run every song without a current
   * detection; after a detector change only songs detected by an older version.
   */
  async songsToDetect(): Promise<string[]> {
    const [entries, detections, done] = await Promise.all([
      this.entries(),
      this.db.handDetections.toArray(),
      this.db.appState.get(HANDS_PASS_KEY),
    ])
    const doneVersion = Number(done?.value ?? 0)
    if (doneVersion >= DETECTOR_VERSION) return []
    const versions = new Map(detections.map((d) => [d.songId, d.detectorVersion]))
    return entries
      .map((e) => e.songId)
      .filter((id) => {
        const version = versions.get(id)
        return version === undefined ? doneVersion === 0 : version < DETECTOR_VERSION
      })
  }

  async finishHandsPass(): Promise<void> {
    await this.db.appState.put({ key: HANDS_PASS_KEY, value: String(DETECTOR_VERSION) })
  }

  /** Validates, de-duplicates by content hash, parses and stores each file. */
  async upload(files: readonly UploadFile[]): Promise<UploadResult[]> {
    const entries = await this.entries()
    const titles = new Map(entries.map((e) => [e.songId, e.title]))
    const composers = libraryComposers(entries)
    const results: UploadResult[] = []
    for (const file of files) {
      const result = await this.addFile(file, titles, composers, Date.now())
      results.push(result)
      if (result.outcome === 'added') titles.set(result.songId, result.title)
    }
    if (results.some((r) => r.outcome === 'added') && !this.persistenceRequested) {
      this.persistenceRequested = true
      await this.storage.requestPersistence()
    }
    return results
  }

  /**
   * A fresh guess at an upload's title and composer from its file (brief decision 79), for
   * "Guess from file"; null for a bundled song or a missing upload. Nothing is saved.
   */
  async guessMeta(songId: string): Promise<Pick<SongMetaFields, 'title' | 'composer'> | null> {
    const upload = await this.db.uploads.get(songId)
    if (upload === undefined) return null
    const others = (await this.entries()).filter((e) => e.songId !== songId)
    const text = readMidiText(new Uint8Array(upload.bytes))
    return guessSongMetadata({ fileName: upload.fileName, text }, libraryComposers(others))
  }

  /** Saves the fields that differ from the original; none differing removes the edit. */
  async setMeta(songId: string, fields: SongMetaFields): Promise<void> {
    const entry = await this.entry(songId)
    if (entry === null) return
    const tags = normalizeTags(fields.tags)
    const edit: { title?: string; composer?: string; tags?: string[] } = {}
    const title = fields.title.trim()
    // An empty title isn't useful; keep the original instead.
    if (title !== '' && title !== entry.original.title) edit.title = title
    if (fields.composer.trim() !== entry.original.composer) edit.composer = fields.composer.trim()
    if (tags.join('\n') !== entry.original.tags.join('\n')) edit.tags = tags
    if (Object.keys(edit).length === 0) await this.db.songMeta.delete(songId)
    else await this.db.songMeta.put({ songId, edit })
  }

  async resetMeta(songId: string): Promise<void> {
    await this.db.songMeta.delete(songId)
  }

  async setOverride(songId: string, override: MeterOverride): Promise<void> {
    await this.db.meterOverrides.put({ songId, override })
  }

  async clearOverride(songId: string): Promise<void> {
    await this.db.meterOverrides.delete(songId)
  }

  /** Removes an upload with everything stored about it. */
  async deleteUpload(songId: string): Promise<void> {
    const { db } = this
    await db.transaction(
      'rw',
      [
        db.uploads,
        db.songMeta,
        db.meterOverrides,
        db.handAssignments,
        db.handDetections,
        db.generations,
        db.appState,
        db.drafts,
      ],
      async () => {
        for (const table of [
          db.uploads,
          db.songMeta,
          db.meterOverrides,
          db.handAssignments,
          db.handDetections,
          db.generations,
        ])
          await table.delete(songId)
        const last = await db.appState.get(LAST_OPENED_KEY)
        if (last !== undefined && parseLastOpened(last.value)?.songId === songId)
          await db.appState.delete(LAST_OPENED_KEY)
        await db.appState.delete(factsFailureKey(songId))
        // The draft it was kept from can be kept again.
        await db.drafts.toCollection().modify((draft, ref) => {
          if (draft.keptAs === songId) ref.value = { ...draft, keptAs: null }
        })
      },
    )
    if (this.opened?.songId === songId) this.opened = null
  }

  /**
   * Keeps a generated song as an upload, tagged Generated, with its hands (known, so not left to
   * detection) and how it was made. Returns its song id; keeping the same song twice is one song.
   */
  async addGenerated(song: GeneratedUpload): Promise<string> {
    const { bytes, fileName, title, composer, generation } = song
    const parsed = await importMidi(bytes, { fileName })
    const songId = parsed.id
    const voices = [
      ...new Map(parsed.notes.map((n) => [voiceId(n), { id: voiceId(n), channel: n.channel }])),
    ].map(([, voice]) => voice)
    const channels = (hand: 'right' | 'left') =>
      parsed.channels.map((c) => c.channel).filter((c) => (song.hands[c] ?? 'right') === hand)
    const settings: HandSettings = {
      roles: rolesFromChannels(voices, { right: channels('right'), left: channels('left') }),
      algorithm: SPLIT_ALGORITHMS[0].id,
      params: {},
      flips: {},
    }
    const { db } = this
    await db.transaction(
      'rw',
      [db.uploads, db.songMeta, db.handAssignments, db.generations],
      async () => {
        if ((await db.uploads.get(songId)) !== undefined) return
        await db.uploads.put({
          songId,
          fileName,
          title,
          composer,
          addedAt: generation.createdAt,
          facts: computeSongFacts(parsed),
          bytes: bytes.slice().buffer,
        })
        await db.songMeta.put({ songId, edit: { tags: ['Generated'] } })
        await db.handAssignments.put({
          songId,
          settings,
          resolved: wholeVoiceHands(parsed, settings),
        })
        await db.generations.put({ songId, ...generation })
      },
    )
    if (!this.persistenceRequested) {
      this.persistenceRequested = true
      await this.storage.requestPersistence()
    }
    return songId
  }

  /** How a kept song was made; null for any other song. */
  async generation(songId: string): Promise<StoredGeneration | null> {
    return (await this.db.generations.get(songId)) ?? null
  }

  async setLastOpened(songId: string, bar: number | null = null): Promise<void> {
    await this.writeLastOpened({ songId, ...(bar === null ? {} : { bar }) })
  }

  /** Where playback stopped in the last opened song; nothing without one. */
  async setStoppedBar(bar: number): Promise<void> {
    const last = this.opened ?? (await this.readLastOpened())
    if (last === null || last.bar === bar) return
    await this.writeLastOpened({ ...last, bar })
  }

  private async writeLastOpened(value: LastOpened): Promise<void> {
    this.opened = value
    await writeAtOnce(this.db, [
      { table: this.db.appState, put: { key: LAST_OPENED_KEY, value: JSON.stringify(value) } },
    ])
  }

  private async readLastOpened(): Promise<LastOpened | null> {
    const row = await this.db.appState.get(LAST_OPENED_KEY)
    return row === undefined ? null : parseLastOpened(row.value)
  }

  /** What opens on start: the last opened song if it is still here, else the first bundled one. */
  async startEntry(): Promise<LastOpened> {
    const [last, entries] = await Promise.all([this.readLastOpened(), this.entries()])
    if (last !== null && entries.some((e) => e.songId === last.songId)) return last
    const first = entries.find((e) => e.source === 'bundled') ?? entries[0]
    if (first === undefined) throw new Error('The library is empty')
    return { songId: first.songId }
  }

  async exportArchive(
    now = new Date(),
    noteColourSets: NoteColourSets = EMPTY_COLOUR_SETS,
    lookOverrides: LookEdits = {},
    lookPins: LookPins = {},
  ): Promise<Uint8Array> {
    // Loaded on demand: the zip code is only needed for backups, not for playing.
    const [{ buildArchive }, { toLookFile }, { toStageFile }] = await Promise.all([
      import('@/core/library/buildArchive'),
      import('@/core/looks/toLookFile'),
      import('@/core/stages/toStageFile'),
    ])
    const [uploads, meta, overrides, hands, generations, looks, stages] = await Promise.all([
      this.db.uploads.orderBy('addedAt').toArray(),
      this.db.songMeta.toArray(),
      this.db.meterOverrides.toArray(),
      this.db.handAssignments.toArray(),
      this.db.generations.toArray(),
      this.db.looks.orderBy('createdAt').toArray(),
      this.db.stages.orderBy('createdAt').toArray(),
    ])
    return buildArchive({
      uploads: uploads.map((u) => ({ ...u, bytes: new Uint8Array(u.bytes) })),
      meta: new Map(meta.map((m) => [m.songId, m.edit])),
      overrides: new Map(overrides.map((o) => [o.songId, o.override])),
      hands,
      generations,
      looks: toLookFile(looks, noteColourSets),
      noteColourSets,
      stages: toStageFile(stages),
      lookOverrides,
      lookPins,
      exportedAt: now,
    })
  }

  /**
   * Adds a backup's songs and what describes them; nothing local is overwritten. Throws (with a
   * user-facing reason) when the file isn't a compatible library export.
   */
  async importArchive(
    bytes: Uint8Array,
    noteColourSets: NoteColourSets = EMPTY_COLOUR_SETS,
    newId: () => string = () => crypto.randomUUID(),
  ): Promise<ImportReport> {
    const [{ readArchive }, { planImport }, { mergeColourSets, applyColourSetMerge }] =
      await Promise.all([
        import('@/core/library/readArchive'),
        import('@/core/library/planImport'),
        import('@/core/color/mergeColourSets'),
      ])
    const archive = readArchive(bytes)
    // Colour sets first: the backup's looks follow any that get another id here.
    const colourSets = mergeColourSets(
      noteColourSets,
      archive.document.noteColourSets ?? EMPTY_COLOUR_SETS,
      newId,
    )
    const uploads = await this.upload(
      archive.uploads.map((u) => ({
        name: u.fileName,
        size: u.bytes.byteLength,
        arrayBuffer: async () => u.bytes.slice().buffer,
      })),
    )
    // Imported uploads keep their original date added, title and composer.
    for (const [i, result] of uploads.entries()) {
      const from = archive.uploads[i]
      if (result.outcome !== 'added' || from === undefined) continue
      const { addedAt, title, composer } = from
      await this.db.uploads.update(result.songId, {
        addedAt,
        ...(title === undefined ? {} : { title }),
        ...(composer === undefined ? {} : { composer }),
      })
    }
    const [entries, metaIds, overrideIds] = await Promise.all([
      this.entries(),
      this.db.songMeta.toCollection().primaryKeys(),
      this.db.meterOverrides.toCollection().primaryKeys(),
    ])
    const plan = planImport(archive.document, {
      songIds: new Set(entries.map((e) => e.songId)),
      metaIds: new Set(metaIds),
      overrideIds: new Set(overrideIds),
    })
    await this.db.songMeta.bulkPut(plan.setMeta.map(([songId, edit]) => ({ songId, edit })))
    await this.db.meterOverrides.bulkPut(
      plan.setOverrides.map(([songId, override]) => ({ songId, override })),
    )
    // Hands and origins, too, only where this library has none of its own.
    const songIds = new Set(entries.map((e) => e.songId))
    for (const [table, rows] of [
      [this.db.handAssignments, archive.document.hands],
      [this.db.generations, archive.document.generations],
    ] as const) {
      const have = new Set(await table.toCollection().primaryKeys())
      for (const row of rows)
        if (songIds.has(row.songId) && !have.has(row.songId)) await table.put(row as never)
    }
    return {
      uploads,
      looksAdded: await this.mergeLooks(archive.document.looks, newId, {
        sets: applyColourSetMerge(noteColourSets, colourSets),
        idMap: colourSets.idMap,
      }),
      colourSets,
      stagesAdded: await this.mergeStages(archive.document.stages, newId),
      lookOverrides: archive.document.lookOverrides ?? {},
      lookPins: archive.document.lookPins ?? {},
      metaApplied: plan.metaApplied,
      metaKept: plan.metaKept,
      overridesApplied: plan.overridesApplied,
      overridesKept: plan.overridesKept,
      unknownSongs: plan.unknownSongs,
    }
  }

  /**
   * Adds the backup's saved looks (milestone 9.1): identical ones are skipped, the rest are
   * added beside the local ones under a new id or "Name (2)" when theirs is taken — nothing
   * local is overwritten. Returns how many were added.
   */
  private async mergeLooks(
    file: unknown,
    newId: () => string,
    colours: { readonly sets: NoteColourSets; readonly idMap: ColourSetMerge['idMap'] },
  ): Promise<number> {
    if (file === undefined) return 0
    const { readLookFile } = await import('@/core/looks/readLookFile')
    return this.db.transaction('rw', this.db.looks, async () => {
      const existing = await this.db.looks.toArray()
      const result = readLookFile(file, existing, newId, new Date().toISOString(), true, colours)
      if (!result.ok) return 0
      await this.db.looks.bulkAdd([...result.looks])
      return result.looks.length
    })
  }

  /**
   * Adds the backup's stages (milestone 11.6), as looks: identical ones are skipped, the rest
   * are added under a new id or "Name (2)" when theirs is taken. Returns how many were added.
   */
  private async mergeStages(file: unknown, newId: () => string): Promise<number> {
    if (file === undefined) return 0
    const { readStageFile } = await import('@/core/stages/readStageFile')
    return this.db.transaction('rw', this.db.stages, async () => {
      const existing = await this.db.stages.toArray()
      const result = readStageFile(file, existing, newId, new Date().toISOString(), true)
      if (!result.ok) return 0
      await this.db.stages.bulkAdd([...result.stages])
      return result.stages.length
    })
  }

  private async addFile(
    file: UploadFile,
    titles: ReadonlyMap<string, string>,
    composers: readonly string[],
    addedAt: number,
  ): Promise<UploadResult> {
    const fileName = file.name
    const invalid = validateUpload(file)
    if (invalid !== null) return { fileName, outcome: 'rejected', reason: invalid }
    const bytes = new Uint8Array(await file.arrayBuffer())
    const songId = await sha256Hex(bytes)
    const existing = titles.get(songId)
    if (existing !== undefined) return { fileName, outcome: 'duplicate', songId, title: existing }
    let song
    try {
      song = await importMidi(bytes, { fileName })
    } catch {
      return { fileName, outcome: 'rejected', reason: 'not a readable MIDI file' }
    }
    // The guess is the upload's original title and composer: "Reset to original" returns to it.
    const guess = guessSongMetadata({ fileName, text: readMidiText(bytes) }, composers)
    await this.db.uploads.put({
      songId,
      fileName,
      title: guess.title,
      composer: guess.composer,
      addedAt,
      facts: computeSongFacts(song),
      bytes: bytes.slice().buffer,
    })
    return { fileName, outcome: 'added', songId, title: guess.title }
  }
}

/** The hands of settings without Split voices or flips (a converted channel map). */
function wholeVoiceHands(
  song: Pick<Song, 'notes' | 'noteIds'>,
  settings: HandSettings,
): CachedHands {
  const byId = new Map(song.notes.map((n) => [n.id, n]))
  let hands = ''
  const pitches: { midi: number }[] = []
  for (const id of song.noteIds) {
    const note = byId.get(id)
    const role = note === undefined ? 'hidden' : settings.roles[voiceId(note)]
    hands += role === 'right' ? 'R' : role === 'left' ? 'L' : '-'
    pitches.push({ midi: note?.midi ?? 0 })
  }
  return { hash: handsHash(settings), hands, summary: summariseHands(pitches, hands) }
}

/** The composers already in the library, each once, for matching an upload's composer. */
function libraryComposers(entries: readonly LibraryEntry[]): string[] {
  return [...new Set(entries.map((e) => e.composer.trim()).filter((c) => c !== ''))]
}

function parseLastOpened(value: string): LastOpened | null {
  try {
    const parsed: unknown = JSON.parse(value)
    if (typeof parsed !== 'object' || parsed === null) return null
    const { songId, bar } = parsed as Record<string, unknown>
    if (typeof songId !== 'string') return null
    return {
      songId,
      ...(Number.isInteger(bar) && (bar as number) >= 0 ? { bar: bar as number } : {}),
    }
  } catch {
    return null
  }
}
