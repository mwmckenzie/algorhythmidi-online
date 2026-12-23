// @vitest-environment node
import 'fake-indexeddb/auto'

import { readFileSync } from 'node:fs'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SongManifest } from '@/core/library/SongManifest'
import type { GeneratorStats } from '@/core/generate/GeneratedSong'
import { generateSong } from '@/core/generate/generateSong'
import { DEFAULT_GENERATOR_SETTINGS } from '@/core/generate/readGeneratorSettings'
import { captureLook } from '@/core/looks/lookValues'
import { captureStage } from '@/core/stages/stageValues'
import { DEFAULT_SETTINGS } from '@/core/settings/DEFAULT_SETTINGS'
import { restoreValues } from '@/core/settings/settingGroups'
import { buildSmf, ev } from '@/core/testing/buildSmf'
import { readFixture } from '@/core/testing/readFixture'

import type { BundledSongs } from './BundledSongs'

import { Library } from './Library'

import { AlgorhythmidiDb } from './AlgorhythmidiDb'
import type { UploadFile } from './UploadFile'

const songsDir = new URL('../../public/songs/', import.meta.url)
const bundled: BundledSongs = {
  manifest: async () =>
    JSON.parse(readFileSync(new URL('manifest.json', songsDir), 'utf8')) as SongManifest,
  bytes: async (fileName) => new Uint8Array(readFileSync(new URL(fileName, songsDir))),
}

const file = (name: string, bytes: Uint8Array): UploadFile => ({
  name,
  size: bytes.byteLength,
  arrayBuffer: async () => bytes.slice().buffer,
})
const pedalDemo = () => file('pedal-demo.mid', readFixture('pedal-demo.mid'))

let db: AlgorhythmidiDb
let library: Library
let persistenceRequests: number
let dbCount = 0

beforeEach(() => {
  db = new AlgorhythmidiDb(`test-${dbCount++}`)
  persistenceRequests = 0
  library = new Library(db, bundled, {
    requestPersistence: async () => {
      persistenceRequests++
      return true
    },
  })
})

afterEach(async () => {
  await db.delete()
})

async function uploadPedalDemo(): Promise<string> {
  const [result] = await library.upload([pedalDemo()])
  if (result?.outcome !== 'added') throw new Error('upload failed')
  return result.songId
}

describe('Library', () => {
  it('lists the bundled songs from the manifest', async () => {
    const entries = await library.entries()
    const manifest = await bundled.manifest()
    expect(entries).toHaveLength(45)
    expect(entries.every((e) => e.source === 'bundled')).toBe(true)
    expect(entries.map((e) => e.title)).toEqual(manifest.songs.map((s) => s.title))
    // The first-run default stays first (decision 27); Invention 1 left in milestone 12.
    expect(entries[0]?.title).toBe('Minuet in G')
    expect(entries.map((e) => e.title)).toContain('Canon in D')
    expect(entries.map((e) => e.title)).not.toContain('Invention No. 1 in C major, BWV 772')
  })

  it('uploads a MIDI file and lists it after the bundled songs', async () => {
    const [result] = await library.upload([pedalDemo()])
    expect(result).toMatchObject({
      outcome: 'added',
      fileName: 'pedal-demo.mid',
      title: 'Pedal demo',
    })
    const entries = await library.entries()
    expect(entries[45]).toMatchObject({
      source: 'uploaded',
      fileName: 'pedal-demo.mid',
      title: 'Pedal demo',
      bars: 8,
      timeSignature: '4/4',
    })
    expect(entries[45]?.addedAt).toBeGreaterThan(0)
    expect(persistenceRequests).toBe(1)
  })

  it("guesses a new upload's title and composer, in the library's spelling", async () => {
    const bytes = buildSmf({
      format: 1,
      ppq: 480,
      tracks: [[ev.trackName(0, 'Piano'), ev.noteOn(0, 0, 60), ev.noteOff(480, 0, 60)]],
    })
    const [result] = await library.upload([file('Bach_Invention_No.8_bwv_779_TwoHands.mid', bytes)])
    if (result?.outcome !== 'added') throw new Error('upload failed')
    expect(await library.entry(result.songId)).toMatchObject({
      title: 'Invention No. 8 BWV 779',
      composer: 'Johann Sebastian Bach',
      original: { title: 'Invention No. 8 BWV 779', composer: 'Johann Sebastian Bach' },
      edited: false,
    })
    // "Guess from file" guesses afresh and saves nothing.
    await library.setMeta(result.songId, { title: 'Mine', composer: '', tags: [] })
    expect(await library.guessMeta(result.songId)).toEqual({
      title: 'Invention No. 8 BWV 779',
      composer: 'Johann Sebastian Bach',
    })
    expect((await library.entry(result.songId))?.title).toBe('Mine')
    // Bundled songs have no file to guess from here.
    expect(await library.guessMeta((await library.entries())[0]?.songId ?? '')).toBeNull()
  })

  it('reports duplicates (of bundled songs, uploads, and within a batch) and rejections', async () => {
    const results = await library.upload([
      pedalDemo(),
      file('copy.mid', readFixture('pedal-demo.mid')),
      file('minuet copy.MID', await bundled.bytes('minuet-in-g.mid')),
      file('notes.txt', new Uint8Array([1])),
      file('bad.mid', new Uint8Array([1, 2, 3, 4])),
    ])
    expect(results.map((r) => r.outcome)).toEqual([
      'added',
      'duplicate',
      'duplicate',
      'rejected',
      'rejected',
    ])
    expect(results[1]).toMatchObject({ title: 'Pedal demo' })
    expect(results[2]).toMatchObject({ title: 'Minuet in G' })
    expect(results[3]).toMatchObject({ reason: expect.stringMatching(/not a MIDI file/) })
    expect(results[4]).toMatchObject({ reason: 'not a readable MIDI file' })
    expect(await library.upload([pedalDemo()])).toMatchObject([{ outcome: 'duplicate' }])
    expect(persistenceRequests).toBe(1)
  })

  it('stores only changed metadata fields, and resets to the original', async () => {
    const minuet = (await library.entries())[0]
    if (minuet === undefined) throw new Error('no songs')
    await library.setMeta(minuet.songId, {
      title: 'My Minuet',
      composer: minuet.composer,
      tags: [' baroque ', 'Exam', 'exam'],
    })
    expect(await library.entry(minuet.songId)).toMatchObject({
      title: 'My Minuet',
      composer: 'Christian Petzold (attrib. J.S. Bach)',
      tags: ['baroque', 'Exam'],
      edited: true,
    })
    expect((await db.songMeta.get(minuet.songId))?.edit).toEqual({
      title: 'My Minuet',
      tags: ['baroque', 'Exam'],
    })
    await library.setMeta(minuet.songId, { ...minuet.original })
    expect(await db.songMeta.get(minuet.songId)).toBeUndefined()
    await library.setMeta(minuet.songId, { ...minuet.original, title: 'X' })
    await library.resetMeta(minuet.songId)
    expect(await library.entry(minuet.songId)).toMatchObject({
      title: 'Minuet in G',
      edited: false,
    })
  })

  it('opens songs with their meter override', async () => {
    const id = await uploadPedalDemo()
    let opened = await library.openSong(id)
    expect(opened.song.notes.length).toBe(72)
    expect(opened.override).toBeNull()

    const override = { timeSignature: { numerator: 3, denominator: 4 }, barOneStartTick: 0 }
    await library.setOverride(id, override)
    opened = await library.openSong(id)
    expect(opened.override).toEqual(override)
    expect(opened.entry.bars).toBe(11)

    await library.clearOverride(id)
    opened = await library.openSong(id)
    expect(opened.override).toBeNull()

    const canon = (await library.entries()).find((e) => e.title === 'Canon in D')
    const bundledSong = await library.openSong(canon?.songId ?? '')
    expect(bundledSong.entry.title).toBe('Canon in D')
    expect(bundledSong.song.notes.length).toBe(1589)
  })

  it("gives a bundled song its manifest's first-bar offset, and uploads none", async () => {
    const real = await bundled.manifest()
    const [first, ...rest] = real.songs
    if (first === undefined) throw new Error('no bundled songs')
    const offset: BundledSongs = {
      manifest: async () => ({ ...real, songs: [{ ...first, barOneStartTick: 480 }, ...rest] }),
      bytes: bundled.bytes,
    }
    const withOffset = new Library(db, offset, { requestPersistence: async () => true })
    const opened = await withOffset.openSong(first.id)
    expect(opened.entry.barOneStartTick).toBe(480)
    expect(opened.song.barOneStartTick).toBe(480)

    const plain = await library.openSong(first.id)
    expect(plain.song.barOneStartTick).toBeUndefined()
    const upload = await library.openSong(await uploadPedalDemo())
    expect(upload.song.barOneStartTick).toBeUndefined()
  })

  it('deletes an upload with its metadata, override, hands and last-song pointer', async () => {
    const id = await uploadPedalDemo()
    await library.setMeta(id, { title: 'Pedal', composer: '', tags: [] })
    await library.setOverride(id, {
      timeSignature: { numerator: 3, denominator: 4 },
      barOneStartTick: 0,
    })
    await library.setHands(
      id,
      { roles: {}, algorithm: 'beam', params: {}, flips: {} },
      { hash: 'h', hands: '', summary: { right: 0, left: 0, lowest: null, highest: null } },
    )
    await library.setLastOpened(id, 3)
    expect(await library.startEntry()).toEqual({ songId: id, bar: 3 })

    await library.deleteUpload(id)
    expect(await library.entry(id)).toBeNull()
    expect(await db.songMeta.count()).toBe(0)
    expect(await db.meterOverrides.count()).toBe(0)
    expect(await db.handAssignments.count()).toBe(0)
    expect(await library.startEntry()).toEqual({ songId: (await library.entries())[0]?.songId })
  })

  it('starts with the first bundled song, then the last opened one', async () => {
    const entries = await library.entries()
    expect(await library.startEntry()).toEqual({ songId: entries[0]?.songId })
    await library.setLastOpened(entries[2]?.songId ?? '')
    expect((await library.startEntry()).songId).toBe(entries[2]?.songId)
    // Opened again where playback stopped: the bar stays known. Chosen anew, it goes.
    await library.setLastOpened(entries[2]?.songId ?? '', 26)
    expect((await library.startEntry()).bar).toBe(26)
    await library.setLastOpened(entries[2]?.songId ?? '')
    expect((await library.startEntry()).bar).toBeUndefined()
    await library.setLastOpened('no-such-song')
    expect((await library.startEntry()).songId).toBe(entries[0]?.songId)
  })

  it('notes the stopped bar in the same step, so a page being left keeps it', async () => {
    const entries = await library.entries()
    const songId = entries[2]?.songId ?? ''
    await library.setLastOpened(songId)
    const commit = vi.spyOn(IDBTransaction.prototype, 'commit')
    const noted = library.setStoppedBar(12)
    expect(commit).toHaveBeenCalledTimes(1)
    await noted
    commit.mockRestore()
    expect(await library.startEntry()).toEqual({ songId, bar: 12 })
  })

  it('exports and re-imports uploads with metadata and overrides', async () => {
    const id = await uploadPedalDemo()
    const minuetId = (await library.entries())[0]?.songId ?? ''
    const override = { timeSignature: { numerator: 3, denominator: 4 }, barOneStartTick: 0 }
    await library.setMeta(id, { title: 'Pedal study', composer: 'Me', tags: ['exam'] })
    await library.setMeta(minuetId, { title: 'Minuet', composer: '', tags: [] })
    await library.setOverride(id, override)
    const addedAt = (await library.entry(id))?.addedAt
    const zip = await library.exportArchive()

    await library.deleteUpload(id)
    await library.resetMeta(minuetId)
    const report = await library.importArchive(zip)
    expect(report.uploads).toMatchObject([{ outcome: 'added', songId: id }])
    expect(report).toMatchObject({ metaApplied: 2, metaKept: 0, overridesApplied: 1 })
    expect(await library.entry(id)).toMatchObject({
      title: 'Pedal study',
      composer: 'Me',
      tags: ['exam'],
      override,
      addedAt,
    })
    expect((await library.entry(minuetId))?.title).toBe('Minuet')

    // Again: everything is already there, so local edits win.
    await library.setMeta(id, { title: 'Changed locally', composer: 'Me', tags: ['exam'] })
    const again = await library.importArchive(zip)
    expect(again.uploads).toMatchObject([{ outcome: 'duplicate' }])
    expect(again).toMatchObject({ metaApplied: 0, metaKept: 2, overridesKept: 1 })
    expect((await library.entry(id))?.title).toBe('Changed locally')
  })

  it('backs up saved looks: identical ones are skipped, changed ones added, nothing overwritten', async () => {
    const look = captureLook(DEFAULT_SETTINGS, 'look-a', 'Synth', '2026-11-22T10:00:00.000Z')
    await db.looks.put(look)
    const zip = await library.exportArchive()
    // Restoring onto the same device: the look is already here.
    const same = await library.importArchive(zip)
    expect(same.looksAdded).toBe(0)
    // Changed here since the backup: the backup's version comes back beside it.
    await db.looks.put({ ...look, values: { ...look.values, 'lines.nowGlow': 2 } })
    const changed = await library.importArchive(zip, undefined, () => 'new-id')
    expect(changed.looksAdded).toBe(1)
    const looks = await db.looks.orderBy('createdAt').toArray()
    expect(looks.map((l) => [l.id, l.name])).toEqual([
      ['look-a', 'Synth'],
      ['new-id', 'Synth (2)'],
    ])
    expect(looks[0]?.values['lines.nowGlow']).toBe(2)
  })

  it('backs up stages and look overrides (milestone 11.6): identical stages skipped, nothing overwritten', async () => {
    const stage = captureStage(DEFAULT_SETTINGS, 'stage-a', 'Sofa', '2026-12-10T10:00:00.000Z')
    await db.stages.put(stage)
    const zip = await library.exportArchive(undefined, undefined, {
      'builtin:study': { 'lines.nowGlow': 2 },
    })
    const same = await library.importArchive(zip)
    expect(same.stagesAdded).toBe(0)
    expect(same.lookOverrides).toEqual({ 'builtin:study': { 'lines.nowGlow': 2 } })
    await db.stages.put({ ...stage, values: { ...stage.values, 'camera.tiltDeg': 70 } })
    const changed = await library.importArchive(zip, undefined, () => 'new-stage')
    expect(changed.stagesAdded).toBe(1)
    const stages = (await db.stages.toArray()).sort((a, b) => a.name.localeCompare(b.name))
    expect(stages.map((s) => [s.id, s.name])).toEqual([
      ['stage-a', 'Sofa'],
      ['new-stage', 'Sofa (2)'],
    ])
    expect(stages[0]?.values['camera.tiltDeg']).toBe(70)
  })

  it('backs up colour sets: nothing local is overwritten and looks follow a set that moved', async () => {
    const twelve = (hex: string) => Array.from({ length: 12 }, () => hex)
    const sets = {
      overrides: { warm: { 0: '#000001' } },
      custom: [{ id: 'custom-a' as const, name: 'Recital', colours: twelve('#111111') }],
    }
    const look = captureLook(
      restoreValues(DEFAULT_SETTINGS, new Map([['notes.palette', 'custom-a']])),
      'look-a',
      'Mine',
      '2026-11-22T10:00:00.000Z',
    )
    await db.looks.put(look)
    const zip = await library.exportArchive(new Date(), sets)
    const run = async (local: typeof sets) => library.importArchive(zip, local, () => 'new')

    // Same device: nothing to add.
    const same = await run(sets)
    expect(same.colourSets).toMatchObject({ added: [], overrides: {} })
    expect(same.looksAdded).toBe(0)

    // The set was edited here since: the backup's comes back beside it, and so does its look.
    const edited = await run({
      overrides: { warm: { 0: '#000002' } },
      custom: [{ ...sets.custom[0]!, colours: twelve('#222222') }],
    })
    expect(edited.colourSets).toMatchObject({
      added: [{ id: 'custom-new', name: 'Recital 2', colours: twelve('#111111') }],
      overrides: {},
    })
    const looks = await db.looks.toArray()
    expect(looks.map((l) => l.values['notes.palette'])).toEqual(['custom-a', 'custom-new'])

    // A fresh device takes everything, and the look carries its own copy.
    await db.looks.clear()
    const fresh = await run({ overrides: {} as typeof sets.overrides, custom: [] })
    expect(fresh.colourSets).toMatchObject({ added: sets.custom, overrides: sets.overrides })
    expect((await db.looks.get('look-a'))?.values['notes.paletteSaved']).toEqual({
      name: 'Recital',
      colours: twelve('#111111'),
    })
  })

  it('rejects an archive that is not a library export', async () => {
    await expect(library.importArchive(new Uint8Array([1, 2, 3]))).rejects.toThrow(/Not a zip/)
  })

  describe('generated songs', () => {
    async function generated(seed = 7) {
      const { song, handOf, entry } = await library.openSong(
        (await library.entries())[0]?.songId ?? '',
      )
      const settings = { ...DEFAULT_GENERATOR_SETTINGS }
      const source = { song, hands: song.notes.map((n) => handOf(n)), override: null }
      const made = generateSong(source, settings, seed)
      const stats: GeneratorStats = made.stats
      return {
        bytes: made.bytes,
        fileName: `${entry.title} (generated ${seed}).mid`,
        title: `${entry.title} · ${seed}`,
        composer: entry.composer,
        hands: made.hands,
        generation: {
          sourceId: song.id,
          sourceTitle: entry.title,
          settings,
          seed,
          stats,
          createdAt: 1234,
        },
      }
    }

    it('are kept with their hands and how they were made, once', async () => {
      const made = await generated()
      const id = await library.addGenerated(made)
      expect(await library.entry(id)).toMatchObject({
        title: made.title,
        source: 'uploaded',
        tags: ['Generated'],
        addedAt: 1234,
        hands: { source: 'user' },
      })
      expect(await library.generation(id)).toEqual({ songId: id, ...made.generation })
      const { song, handOf } = await library.openSong(id)
      for (const note of song.notes) expect(handOf(note)).toBe(made.hands[note.channel])
      expect(await library.addGenerated(made)).toBe(id)
      expect(await library.entries()).toHaveLength(46)
      expect(await library.generation(made.generation.sourceId)).toBeNull()
    })

    it('come back from a backup as they were, and go with everything about them', async () => {
      const made = await generated()
      const id = await library.addGenerated(made)
      const before = await library.entry(id)
      const zip = await library.exportArchive()
      await library.deleteUpload(id)
      expect(await library.generation(id)).toBeNull()
      expect(await db.handAssignments.count()).toBe(0)
      await library.importArchive(zip)
      expect(await library.entry(id)).toEqual(before)
      expect(await library.generation(id)).toEqual({ songId: id, ...made.generation })
    })
  })
})
