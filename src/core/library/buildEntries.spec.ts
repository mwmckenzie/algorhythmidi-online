// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { buildEntries } from './buildEntries'
import type { SongFacts } from './SongFacts'

const facts: SongFacts = {
  durationSeconds: 8,
  durationTicks: 7680,
  ppq: 480,
  bars: 4,
  timeSignatures: ['4/4', '3/4'],
  bpm: 120,
}

const manifest = {
  version: 1 as const,
  songs: [
    { id: 'b1', fileName: 'b1.mid', title: 'Bundled', composer: 'Bach', tags: ['baroque'], facts },
  ],
}
const uploads = [{ songId: 'u1', fileName: 'mine.mid', title: 'mine', addedAt: 1000, facts }]

describe('buildEntries', () => {
  it('lists bundled songs, then uploads, with their originals', () => {
    const [bundled, upload] = buildEntries(manifest, uploads, new Map(), new Map())
    expect(bundled).toMatchObject({
      songId: 'b1',
      source: 'bundled',
      title: 'Bundled',
      composer: 'Bach',
      tags: ['baroque'],
      edited: false,
      bars: 4,
      timeSignature: '4/4 → 3/4',
      addedAt: null,
      override: null,
    })
    expect(upload).toMatchObject({
      songId: 'u1',
      source: 'uploaded',
      title: 'mine',
      composer: '',
      tags: [],
      addedAt: 1000,
    })
  })

  it("carries a bundled song's source and first-bar offset; uploads have none", () => {
    const source = {
      from: 'piano-midi' as const,
      url: 'http://www.piano-midi.de/beeth.htm',
      licence: 'CC-BY-SA-3.0-DE',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/de/',
      attribution: 'Bernd Krueger, http://www.piano-midi.de',
      edition: null,
      changes: null,
    }
    const withSource = {
      version: 1 as const,
      songs: [{ ...manifest.songs[0]!, source, barOneStartTick: 960 }],
    }
    const [bundled, upload] = buildEntries(withSource, uploads, new Map(), new Map())
    expect(bundled?.bundledSource).toEqual(source)
    expect(bundled?.barOneStartTick).toBe(960)
    expect(upload?.bundledSource).toBeNull()
    expect(upload?.barOneStartTick).toBeNull()
    const [plain] = buildEntries(manifest, [], new Map(), new Map())
    expect(plain?.bundledSource).toBeNull()
    expect(plain?.barOneStartTick).toBeNull()
  })

  it('applies metadata edits and meter overrides', () => {
    const override = { timeSignature: { numerator: 3, denominator: 4 }, barOneStartTick: 0 }
    const [bundled] = buildEntries(
      manifest,
      [],
      new Map([['b1', { title: 'Renamed' }]]),
      new Map([['b1', override]]),
    )
    expect(bundled).toMatchObject({
      title: 'Renamed',
      composer: 'Bach',
      original: { title: 'Bundled' },
      edited: true,
      override,
      bars: 6,
      timeSignature: '3/4',
    })
  })

  it('uses the stored hands, else the default from the channels, else none', () => {
    const withChannels: SongFacts = {
      ...facts,
      channels: [
        { channel: 2, noteCount: 10, minPitch: 60, maxPitch: 80, averagePitch: 70 },
        { channel: 3, noteCount: 10, minPitch: 30, maxPitch: 50, averagePitch: 40 },
      ],
    }
    const songs = { version: 1 as const, songs: [{ ...manifest.songs[0]!, facts: withChannels }] }
    const [byChannels] = buildEntries(songs, [], new Map(), new Map())
    expect(byChannels?.hands).toEqual({
      source: 'default',
      confidence: null,
      summary: { right: 10, left: 10, lowest: 30, highest: 80 },
    })
    const summary = { right: 10, left: 0, lowest: 30, highest: 50 }
    const row = {
      songId: 'b1',
      settings: { roles: {}, algorithm: 'beam', params: {}, flips: {} },
      resolved: { hash: 'h', hands: '', summary },
    }
    const [byStore] = buildEntries(songs, [], new Map(), new Map(), new Map([['b1', row]]))
    expect(byStore?.hands).toMatchObject({ source: 'user', summary })
    const [oldFacts] = buildEntries(manifest, [], new Map(), new Map())
    expect(oldFacts?.hands).toEqual({ source: 'default', confidence: null, summary: null })
  })
})
