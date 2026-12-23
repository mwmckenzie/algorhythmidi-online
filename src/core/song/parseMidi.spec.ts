// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { buildSmf, ev } from '../testing/buildSmf'
import { parseMidiReference } from '../testing/parseMidiReference'
import { synthFixtures } from '../testing/synthFixtures'
import { parseMidi } from './parseMidi'

/** Every .mid in a folder of the repository. */
function folder(path: string): [string, Uint8Array][] {
  const url = new URL(`../../../${path}/`, import.meta.url)
  return readdirSync(url)
    .filter((f) => f.endsWith('.mid'))
    .map((f) => [`${path}/${f}`, new Uint8Array(readFileSync(new URL(f, url)))])
}

const synthetic = Object.entries(synthFixtures).map(([name, build]): [string, Uint8Array] => [
  `synthFixtures.${name}`,
  build(),
])

/** Cases the fixtures may not cover: where tempo and meter come from, and in which order. */
const edges: [string, Uint8Array][] = [
  [
    'two tempos at one tick, a meter in a format 0 file',
    buildSmf({
      format: 0,
      ppq: 96,
      tracks: [
        [
          ev.trackName(0, '  Padded name  '),
          ev.tempo(0, 500_000),
          ev.tempo(0, 600_000),
          ev.timeSignature(0, 6, 8),
          ev.noteOn(0, 0, 60),
          ev.timeSignature(288, 3, 4),
          ev.noteOff(500, 0, 60),
        ],
      ],
    }),
  ],
  [
    'tempo only in a later track, after its notes',
    buildSmf({
      format: 1,
      ppq: 480,
      tracks: [
        [ev.trackName(0, 'Piano'), ev.noteOn(0, 0, 60), ev.noteOff(960, 0, 60)],
        [ev.noteOn(0, 1, 48), ev.tempo(480, 400_000), ev.noteOff(1920, 1, 48)],
      ],
    }),
  ],
  [
    'no tempo, no meter, a pedal in two tracks',
    buildSmf({
      format: 1,
      ppq: 240,
      tracks: [
        [ev.cc(240, 0, 64, 127), ev.cc(720, 0, 64, 0)],
        [ev.noteOn(0, 0, 60), ev.cc(240, 0, 64, 0), ev.noteOff(480, 0, 60)],
      ],
    }),
  ],
  [
    'a conductor track named twice',
    buildSmf({
      format: 1,
      ppq: 480,
      tracks: [
        [ev.trackName(0, 'First'), ev.trackName(0, 'Second'), ev.tempo(0, 500_000)],
        [ev.trackName(0, 'Piano'), ev.noteOn(0, 0, 60), ev.noteOff(480, 0, 60)],
      ],
    }),
  ],
]

const files = [...folder('public/songs'), ...folder('test-fixtures/midi'), ...synthetic, ...edges]

describe('parseMidi: one read, the same result as the @tonejs/midi parser', () => {
  it('covers every bundled song and fixture', () => {
    expect(files.filter(([n]) => n.startsWith('public/songs')).length).toBe(45)
    expect(files.filter(([n]) => n.startsWith('test-fixtures')).length).toBe(5)
  })

  it.each(files)('%s', (name, bytes) => {
    const fileName = name.split('/').pop() ?? name
    expect(parseMidi(bytes, { fileName })).toEqual(parseMidiReference(bytes, { fileName }))
  })
})
