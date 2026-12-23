// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { parseMidi } from '../../song/parseMidi'
import { readFixture } from '../../testing/readFixture'
import { BarMap } from '../../timing/BarMap'
import { TempoMap } from '../../timing/TempoMap'
import { DEFAULT_ROLLING_SETTINGS } from './DEFAULT_ROLLING_SETTINGS'
import { planRollingCages } from './planRollingCages'
import { planSongCages } from './planSongCages'

describe('planSongCages', () => {
  it('plans from plain data exactly as from the song (what the worker gets)', () => {
    const song = parseMidi(readFixture('minuet-in-g.mid'), {
      fileName: 'minuet-in-g.mid',
    })
    const handOf = (n: { channel: number }): 'right' | 'left' =>
      n.channel % 2 === 0 ? 'right' : 'left'
    const direct = planRollingCages(
      song.notes,
      handOf,
      { tempoMap: new TempoMap(song.ppq, song.tempoEvents), barMap: BarMap.fromSong(song, null) },
      DEFAULT_ROLLING_SETTINGS,
    )
    const plain = planSongCages(
      structuredClone({
        notes: song.notes.map((n) => ({
          id: n.id,
          midi: n.midi,
          startTick: n.startTick,
          endTick: n.endTick,
          hand: handOf(n),
        })),
        ppq: song.ppq,
        tempoEvents: song.tempoEvents,
        timeSignatureEvents: song.timeSignatureEvents,
        durationTicks: song.durationTicks,
        override: null,
        settings: DEFAULT_ROLLING_SETTINGS,
      }),
    )
    expect(plain.outlines.length).toBeGreaterThan(0)
    expect(structuredClone(plain)).toEqual(structuredClone(direct))
  })
})
