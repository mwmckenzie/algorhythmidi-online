// @vitest-environment node
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { DEFAULT_GENERATOR_SETTINGS } from '../generate/readGeneratorSettings'
import { buildArchive } from './buildArchive'
import { planImport } from './planImport'
import { readArchive } from './readArchive'

const LOOKS = {
  format: 'pianomeister-look',
  version: 8,
  looks: [{ id: 'l1', name: 'Synth', createdAt: '2026-11-22T10:00:00.000Z', settings: {} }],
} as const

const hands = [
  {
    songId: 'u1',
    settings: {
      roles: { '0:0': 'left' as const },
      algorithm: 'beam',
      params: { reach: 14 },
      flips: { '0:1': 'R' as const },
    },
    resolved: { hash: 'h', hands: 'LR', summary: { right: 1, left: 1, lowest: 40, highest: 60 } },
  },
]
const generations = [
  {
    songId: 'u2',
    sourceId: 'u1',
    sourceTitle: 'Song',
    settings: { ...DEFAULT_GENERATOR_SETTINGS, maxMinutes: 5 },
    seed: 42,
    stats: {
      steps: 100,
      notes: 120,
      bars: 12,
      seconds: 30,
      iterations: 300,
      backtracks: 20,
      jumps: 3,
      match: 0.7,
      freedom: 0.4,
      finished: 'length' as const,
    },
    createdAt: 5,
  },
]

const override = { timeSignature: { numerator: 3, denominator: 4 }, barOneStartTick: 240 }

const archive = () =>
  buildArchive({
    uploads: [
      { songId: 'u1', fileName: 'song.mid', addedAt: 1000, bytes: new Uint8Array([1, 2, 3]) },
      {
        songId: 'u2',
        fileName: 'Song.mid',
        addedAt: 2000,
        bytes: new Uint8Array([4, 5]),
        title: 'Kept · 42',
        composer: 'Me',
      },
    ],
    meta: new Map([
      ['u1', { title: 'Mine', tags: ['exam'] }],
      ['bundled', { composer: 'Bach' }],
    ]),
    overrides: new Map([['u1', override]]),
    hands,
    generations,
    looks: LOOKS,
    exportedAt: new Date('2026-11-16T10:00:00Z'),
  })

const zipWith = (json: unknown) => zipSync({ 'library.json': strToU8(JSON.stringify(json)) })

describe('library archive', () => {
  it('round-trips uploads, metadata and meter overrides', () => {
    const { document, uploads } = readArchive(archive())
    expect(document.version).toBe('1.0')
    expect(document.looks).toEqual(LOOKS)
    expect(document.exportedAt).toBe('2026-11-16T10:00:00.000Z')
    // Same file name twice (case-insensitively): the second gets a suffix.
    expect(document.uploads.map((u) => u.path)).toEqual(['uploads/song.mid', 'uploads/Song-2.mid'])
    expect(uploads).toEqual([
      { fileName: 'song.mid', addedAt: 1000, bytes: new Uint8Array([1, 2, 3]) },
      {
        fileName: 'Song.mid',
        addedAt: 2000,
        bytes: new Uint8Array([4, 5]),
        title: 'Kept · 42',
        composer: 'Me',
      },
    ])
    expect(document.meta).toEqual({
      u1: { title: 'Mine', tags: ['exam'] },
      bundled: { composer: 'Bach' },
    })
    expect(document.meterOverrides).toEqual({ u1: override })
  })

  it('carries the stages and the built-in look overrides', () => {
    const stages = {
      format: 'pianomeister-stage' as const,
      version: 13,
      stages: [{ id: 's1', name: 'Sofa', createdAt: '2026-12-10T10:00:00.000Z', settings: {} }],
    }
    const zip = buildArchive({
      uploads: [],
      meta: new Map(),
      overrides: new Map(),
      hands: [],
      generations: [],
      looks: LOOKS,
      stages,
      lookOverrides: { 'builtin:study': { 'lines.nowGlow': 2 }, mine: { 'lines.nowGlow': 1 } },
      exportedAt: new Date('2026-12-10T10:00:00Z'),
    })
    const { document } = readArchive(zip)
    expect(document.stages).toEqual(stages)
    // Read back like stored overrides: built-ins only.
    expect(document.lookOverrides).toEqual({ 'builtin:study': { 'lines.nowGlow': 2 } })
    // A backup without them reads as having none.
    const old = readArchive(
      zipWith({ format: 'algorhythmidi-library', version: '1.0', uploads: [] }),
    )
    expect(old.document.stages).toBeUndefined()
    expect(old.document.lookOverrides).toBeUndefined()
  })

  it('round-trips hands and how generated songs were made; malformed ones are dropped', () => {
    const { document } = readArchive(archive())
    expect(document.hands).toEqual(hands)
    expect(document.generations).toEqual(generations)
    const damaged = readArchive(
      zipWith({
        format: 'algorhythmidi-library',
        version: '1.0',
        hands: [...hands, { songId: 'x' }, { ...hands[0], songId: 'y', resolved: null }],
        generations: [...generations, { songId: 'x' }, 'junk'],
      }),
    ).document
    expect(damaged.hands).toEqual(hands)
    expect(damaged.generations).toEqual(generations)
  })

  it("reads PianoMeister's backups: songs, details and the first profile's hands", () => {
    const [mine] = hands
    const { document } = readArchive(
      zipWith({
        format: 'pianomeister-library',
        version: '1.8',
        uploads: [],
        meta: { b: { title: 'Air' } },
        practice: {
          profiles: [{ id: 'p1' }, { id: 'p2' }],
          bookmarks: [{ id: 'b1' }],
          handAssignments: [
            { ...mine, profileId: 'p1' },
            { ...mine, profileId: 'p2', settings: { ...mine?.settings, flips: {} } },
            { profileId: 'p1', songId: 'old', hands: { right: [0], left: [1] } },
          ],
        },
      }),
    )
    expect(document.meta).toEqual({ b: { title: 'Air' } })
    expect(document.hands).toEqual(hands)
    expect(document.generations).toEqual([])
  })

  it('rejects files that are not library exports', () => {
    expect(() => readArchive(new Uint8Array([1, 2, 3]))).toThrow(/Not a zip/)
    expect(() => readArchive(zipSync({ 'x.txt': strToU8('hi') }))).toThrow(/no library.json/)
    expect(() => readArchive(zipWith({ format: 'other', version: '1.0' }))).toThrow(
      /Not an Algorhythmidi/,
    )
  })

  it('accepts newer minor versions and rejects other major versions', () => {
    expect(
      readArchive(zipWith({ format: 'algorhythmidi-library', version: '1.7' })).document.uploads,
    ).toEqual([])
    expect(() => readArchive(zipWith({ format: 'algorhythmidi-library', version: '2.0' }))).toThrow(
      /Unsupported library export version 2.0/,
    )
  })

  it('drops malformed entries instead of failing', () => {
    const { document, uploads } = readArchive(
      zipWith({
        format: 'algorhythmidi-library',
        version: '1.0',
        uploads: [
          { songId: 'x', fileName: 'x.mid', addedAt: 1, path: 'uploads/missing.mid' },
          'junk',
        ],
        meta: { a: { title: 5 }, b: { tags: ['ok'] } },
        meterOverrides: {
          a: { timeSignature: { numerator: 3, denominator: 5 }, barOneStartTick: 0 },
        },
      }),
    )
    expect(uploads).toEqual([])
    expect(document.meta).toEqual({ b: { tags: ['ok'] } })
    expect(document.meterOverrides).toEqual({})
  })
})

describe('planImport', () => {
  const { document } = readArchive(archive())

  it('applies everything to an empty library once the uploads are in', () => {
    const plan = planImport(document, {
      songIds: new Set(['u1', 'u2', 'bundled']),
      metaIds: new Set(),
      overrideIds: new Set(),
    })
    expect(plan.setMeta).toEqual([
      ['u1', { title: 'Mine', tags: ['exam'] }],
      ['bundled', { composer: 'Bach' }],
    ])
    expect(plan.setOverrides).toEqual([['u1', override]])
    expect(plan).toMatchObject({
      metaApplied: 2,
      metaKept: 0,
      overridesApplied: 1,
      unknownSongs: 0,
    })
  })

  it('keeps local edits and skips songs that are not in the library', () => {
    const plan = planImport(document, {
      songIds: new Set(['u1']),
      metaIds: new Set(['u1']),
      overrideIds: new Set(['u1']),
    })
    expect(plan.setMeta).toEqual([])
    expect(plan.setOverrides).toEqual([])
    expect(plan).toMatchObject({ metaKept: 1, overridesKept: 1, unknownSongs: 1 })
  })
})
