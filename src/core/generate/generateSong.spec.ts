import { readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import type { Hand } from '../hands/Hand'
import { parseMidi } from '../song/parseMidi'
import type { Song } from '../song/Song'
import { GENERATOR_PRESETS } from './GENERATOR_PRESETS'
import type { GeneratorSettings } from './GeneratorSettings'
import type { GeneratorSource } from './GeneratorSource'
import { generateSong } from './generateSong'
import { readGeneratorSettings } from './readGeneratorSettings'

const SONGS = 'public/songs'
const files = readdirSync(SONGS).filter((f) => f.endsWith('.mid'))

/** Hands by channel, or by middle C for a song on one channel. */
function load(fileName: string): GeneratorSource {
  const bytes = new Uint8Array(readFileSync(`${SONGS}/${fileName}`))
  const song: Song = { id: fileName, ...parseMidi(bytes, { fileName }) }
  const first = song.channels[0]?.channel
  const hands = song.notes.map((n): Hand => {
    if (song.channels.length === 1) return n.midi >= 60 ? 'right' : 'left'
    return n.channel === first ? 'right' : 'left'
  })
  return { song, hands, override: null }
}
const read = (bytes: Uint8Array) => parseMidi(bytes, { fileName: 'out.mid' })
const settings = (change: Partial<GeneratorSettings>) =>
  readGeneratorSettings({ blockCount: 400, ...change })

describe('generateSong', () => {
  it.each(files)('writes a playable song from %s', (fileName) => {
    const source = load(fileName)
    const pitches = new Set(source.song.notes.map((n) => n.midi))
    for (const preset of GENERATOR_PRESETS) {
      const made = generateSong(source, settings(preset.settings), 7)
      const song = read(made.bytes)
      expect(song.notes.length).toBe(made.stats.notes)
      expect(song.notes.every((n) => pitches.has(n.midi))).toBe(true)
      expect(song.notes.every((n) => n.velocity >= 25 && n.velocity <= 127)).toBe(true)
      expect(song.durationSeconds).toBeCloseTo(made.stats.seconds, 1)
      expect(song.timeSignatureEvents[0]?.tick).toBe(0)
      expect(made.stats.steps).toBeGreaterThan(50)
    }
  })

  it('gives the same song for the same seed, and another for another', () => {
    const source = load('mozart-sonata-k545-1.mid')
    const one = generateSong(source, settings({}), 1).bytes
    expect(generateSong(source, settings({}), 1).bytes).toEqual(one)
    expect(generateSong(source, settings({}), 2).bytes).not.toEqual(one)
  })

  it('leaves the notes alone when only the dynamics change', () => {
    const source = load('mozart-sonata-k545-1.mid')
    const notes = (change: Partial<GeneratorSettings>) =>
      read(generateSong(source, settings(change), 3).bytes).notes.map((n) => [n.startTick, n.midi])
    expect(notes({ diceCount: 0, velocityWindow: 12 })).toEqual(notes({}))
  })

  it('replays the source when it remembers everything and starts at the opening', () => {
    const source = load('bach-invention-8.mid')
    const made = read(
      generateSong(
        source,
        settings({ order: 8, start: 'opening', accompaniment: 'original', blockCount: 50 }),
        5,
      ).bytes,
    )
    const pitches = (song: Pick<Song, 'notes'>) => song.notes.slice(0, 12).map((n) => n.midi)
    expect(pitches(made)).toEqual(pitches(source.song))
  })

  it('measures more freedom and less of the source with a shorter memory', () => {
    const source = load('mozart-sonata-k545-1.mid')
    const stats = (order: number) => generateSong(source, settings({ order }), 1).stats
    const [short, long] = [stats(1), stats(4)]
    expect(short.freedom).toBeGreaterThan(long.freedom as number)
    expect(short.match).toBeLessThan(long.match as number)
  })

  it('stops at the most bars, on the bar line', () => {
    const source = load('bach-minuet-in-g-anh-116.mid')
    const made = generateSong(source, settings({ maxBars: 16, blockCount: 5000 }), 1)
    expect(made.stats.bars).toBe(16)
    expect(made.stats.finished).toBe('bars')
    expect(read(made.bytes).durationTicks).toBeLessThanOrEqual(16 * 3 * source.song.ppq)
  })

  it('writes the chosen time signature', () => {
    const made = generateSong(
      load('minuet-in-g.mid'),
      settings({ meterMode: 'fixed', meterBeats: 5, meterUnit: '8' }),
      1,
    )
    expect(read(made.bytes).timeSignatureEvents).toEqual([
      { tick: 0, numerator: 5, denominator: 8 },
    ])
  })

  it('never crosses the line-up bars when told always to', () => {
    const source = load('bach-minuet-in-g-anh-116.mid')
    const made = generateSong(
      source,
      settings({ syncCheck: 'always', syncBars: 1, keepDownbeat: true, order: 1 }),
      4,
    )
    // Every bar line then has a note of the lead part on it.
    const bar = source.song.ppq * 3
    const starts = new Set(
      read(made.bytes)
        .notes.filter((n) => n.channel === 0)
        .map((n) => n.startTick),
    )
    for (let b = 1; b < made.stats.bars; b++) expect(starts.has(b * bar)).toBe(true)
  })

  it('leaves out hidden notes, and says so when none are left', () => {
    const source = load('minuet-in-g.mid')
    const hidden = { ...source, hands: source.hands.map(() => null) }
    expect(() => generateSong(hidden, settings({}), 1)).toThrow('no notes to learn from')
  })
})
