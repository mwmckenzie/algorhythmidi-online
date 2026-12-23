// @vitest-environment node
import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { detectSongHands } from '@/core/hands/detectSongHands'
import type { HandSettings } from '@/core/hands/HandSettings'
import * as resolver from '@/core/hands/resolveSongHands'
import { computeSongFacts } from '@/core/library/computeSongFacts'
import type { SongManifest } from '@/core/library/SongManifest'
import { writeMidiFile } from '@/core/midi/writeMidiFile'
import { importMidi } from '@/core/song/importMidi'
import { demoCombined } from '@/core/testing/handDemos'
import { readFixture } from '@/core/testing/readFixture'

import type { BundledSongs } from './BundledSongs'
import { Library } from './Library'
import { AlgorhythmidiDb } from './AlgorhythmidiDb'

// The old bundled Minuet (a test fixture since milestone 12): its hands are on channels 0 and 1,
// which is what these channel-map cases need.
const oldMinuet = readFixture('minuet-in-g.mid')
const bundled: BundledSongs = {
  manifest: async (): Promise<SongManifest> => {
    const song = await importMidi(oldMinuet, { fileName: 'minuet-in-g.mid' })
    const facts = computeSongFacts(song)
    return {
      version: 1,
      songs: [
        {
          id: song.id,
          fileName: 'minuet-in-g.mid',
          title: 'Minuet in G',
          composer: '',
          tags: [],
          facts,
        },
      ],
    }
  },
  bytes: async () => oldMinuet,
}

let db: AlgorhythmidiDb
let library: Library
let count = 0

beforeEach(() => {
  db = new AlgorhythmidiDb(`hands-${count++}`)
  library = new Library(db, bundled, { requestPersistence: async () => true })
})

afterEach(async () => {
  vi.restoreAllMocks()
  await db.delete()
})

const minuet = async () => (await library.entries())[0]?.songId ?? ''

async function uploadCombined(): Promise<string> {
  const bytes = writeMidiFile(demoCombined())
  const [result] = await library.upload([
    { name: 'x.mid', size: bytes.byteLength, arrayBuffer: async () => bytes.slice().buffer },
  ])
  if (result?.outcome !== 'added') throw new Error('upload failed')
  return result.songId
}

const detect = async (songId: string) => {
  const detected = detectSongHands(await library.songBytes(songId), 'beam')
  await library.saveDetection(songId, detected)
  return detected
}

/** Notes per hand as the player gets them. */
async function heard(songId: string) {
  const { song, handOf } = await library.openSong(songId)
  const hands = song.notes.map(handOf)
  const of = (hand: string | null) => hands.filter((h) => h === hand).length
  return { right: of('right'), left: of('left'), hidden: of(null) }
}

async function setHands(songId: string, change: Partial<HandSettings>) {
  const { settings } = await library.handDetails(songId)
  const next = { ...settings, ...change }
  await library.setHands(
    songId,
    next,
    resolver.resolveSongHands(await library.songBytes(songId), next),
  )
}

describe('hands of a song', () => {
  it('are the default map until detected, then detected, then the player’s', async () => {
    const id = await uploadCombined()
    const all = (await library.openSong(id)).song.notes.length
    expect(await heard(id)).toEqual({ right: all, left: 0, hidden: 0 })
    expect((await library.entry(id))?.hands.source).toBe('default')

    const detected = await detect(id)
    const split = await heard(id)
    expect(split.right).toBeGreaterThan(20)
    expect(split.left).toBeGreaterThan(20)
    expect((await library.entry(id))?.hands).toEqual({
      source: 'detected',
      confidence: detected.confidence,
      summary: detected.resolved.summary,
    })

    await setHands(id, { roles: { '1:3': 'left' } })
    expect(await heard(id)).toEqual({ right: 0, left: all, hidden: 0 })
    expect((await library.entry(id))?.hands.source).toBe('user')
    // Detecting again changes nothing.
    await detect(id)
    expect(await heard(id)).toEqual({ right: 0, left: all, hidden: 0 })
  })

  it('keep flips, and hidden voices hidden', async () => {
    const id = await uploadCombined()
    await detect(id)
    const before = await heard(id)
    const { song, handOf } = await library.openSong(id)
    const first = song.notes.find((n) => handOf(n) === 'right')
    await setHands(id, { flips: { [first?.id ?? '']: 'L' } })
    expect(await heard(id)).toEqual({ ...before, right: before.right - 1, left: before.left + 1 })
    await setHands(id, { roles: { '1:3': 'hidden' } })
    expect((await heard(id)).hidden).toBe(song.notes.length)
  })

  it('are read from the cache; only a stale hash resolves again', async () => {
    const id = await uploadCombined()
    await detect(id)
    await setHands(id, { algorithm: 'fixed' })
    const expected = await heard(id)
    const resolve = vi.spyOn(resolver, 'resolveSongHands')
    await heard(id)
    expect(resolve).not.toHaveBeenCalled()
    const row = await db.handAssignments.get(id)
    if (row === undefined) throw new Error('no row')
    await db.handAssignments.put({
      ...row,
      resolved: { ...row.resolved, hash: 'old', hands: '---' },
    })
    expect(await heard(id)).toEqual(expected)
    expect(resolve).toHaveBeenCalledTimes(1)
    expect(await db.handAssignments.get(id)).toEqual(row)
  })

  it('go with a deleted upload', async () => {
    const id = await uploadCombined()
    const detected = await detect(id)
    await setHands(id, {})
    await library.deleteUpload(id)
    expect(await db.handDetections.count()).toBe(0)
    expect(await db.handAssignments.count()).toBe(0)
    expect(await library.saveDetection(id, detected)).toBe(false)
    expect(await db.handDetections.count()).toBe(0)
  })

  it('survive a backup, flips included', async () => {
    const id = await uploadCombined()
    await detect(id)
    await setHands(id, { flips: { '1:4': 'R' }, params: { reach: 14 } })
    const row = await db.handAssignments.get(id)
    const zip = await library.exportArchive()
    await db.handAssignments.clear()
    await library.deleteUpload(id)
    await library.importArchive(zip)
    expect(await db.handAssignments.get(id)).toEqual(row)
    expect((await library.entry(id))?.hands.source).toBe('user')
  })
})

describe('the background pass', () => {
  it('covers every song once, and after a detector change only older detections', async () => {
    const all = (await library.entries()).map((e) => e.songId)
    expect(await library.songsToDetect()).toEqual(all)
    const first = await detect(all[0] ?? '')
    expect(await library.songsToDetect()).toEqual(all.slice(1))
    await library.finishHandsPass()
    expect(await library.songsToDetect()).toEqual([])
    // An older pass: only what an older detector found is done again.
    await db.appState.put({ key: 'handsPass', value: '0.5' })
    await db.handDetections.put({ songId: all[0] ?? '', ...first, detectorVersion: 0 })
    expect(await library.songsToDetect()).toEqual([all[0]])
  })

  it('knows a song detected since its list was made, so the pass can skip it', async () => {
    const id = await minuet()
    expect(await library.isDetected(id)).toBe(false)
    const first = await detect(id)
    expect(await library.isDetected(id)).toBe(true)
    await db.handDetections.put({ songId: id, ...first, detectorVersion: 0 })
    expect(await library.isDetected(id)).toBe(false)
  })
})
