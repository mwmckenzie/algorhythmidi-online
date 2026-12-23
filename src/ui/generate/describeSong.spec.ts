import { describe, expect, it } from 'vitest'

import type { GeneratorStats } from '@/core/generate/GeneratedSong'
import { readGeneratorSettings } from '@/core/generate/readGeneratorSettings'

import { describeSong } from './describeSong'

const base: GeneratorStats = {
  steps: 100,
  notes: 120,
  bars: 12,
  seconds: 30,
  iterations: 300,
  backtracks: 20,
  jumps: 3,
  finished: 'length',
}
const describeWith = (change: Partial<GeneratorStats>, order = 2) =>
  describeSong({ ...base, ...change }, readGeneratorSettings({ order }))

describe('describeSong', () => {
  it('tags the percentages by level', () => {
    const tags = (match: number, freedom: number) =>
      describeWith({ match, freedom }).readings.map((r) => `${r.percent} ${r.tag}`)
    expect(tags(0.9, 0.1)).toEqual(['90 Close', '10 Tight'])
    expect(tags(0.5, 0.3)).toEqual(['50 Blended', '30 Some room'])
    expect(tags(0.1, 0.7)).toEqual(['10 Fresh', '70 Open'])
    // The tag goes by the number shown.
    expect(tags(0.746, 0.496)).toEqual(['75 Close', '50 Open'])
  })

  it('gives a tip only where a setting would help', () => {
    expect(describeWith({ match: 0.9, freedom: 0.3 }).tip).toContain('down to 1')
    expect(describeWith({ match: 0.9, freedom: 0.3 }, 1).tip).toBeNull()
    expect(describeWith({ match: 0.5, freedom: 0.3 }).tip).toBeNull()
    expect(describeWith({ match: 0.1, freedom: 0.7 }, 1).tip).toContain('up to 2')
    expect(describeWith({ match: 0.1, freedom: 0.1 }, 1).tip).toBeNull()
    expect(describeWith({ match: 0.9, freedom: 0.3, finished: 'effort' }).tip).toContain('effort')
  })

  it('describes a song stored before the readings were measured', () => {
    const song = describeWith({})
    expect(song.readings).toEqual([])
    expect(song.tip).toBeNull()
    expect(song.headline).toBe('Ready to play')
  })
})
