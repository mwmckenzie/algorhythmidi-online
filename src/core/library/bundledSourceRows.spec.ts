// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { bundledSourceRows } from './bundledSourceRows'

const pianoMidi = {
  from: 'piano-midi' as const,
  url: 'http://www.piano-midi.de/beeth.htm',
  licence: 'CC-BY-SA-3.0-DE',
  licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/de/',
  attribution: 'Bernd Krueger, http://www.piano-midi.de',
  edition: null,
  changes: 'The coda’s bass theme moved to “Piano left”.',
}

describe('bundledSourceRows', () => {
  it('lists the licence by name with its link, the attribution, the site and the changes', () => {
    expect(bundledSourceRows(pianoMidi)).toEqual([
      { label: 'Licence', text: 'CC BY-SA 3.0 DE', href: pianoMidi.licenceUrl },
      { label: 'Attribution', text: 'Bernd Krueger, http://www.piano-midi.de', href: null },
      { label: 'From', text: 'Classical Piano Midi Page (piano-midi.de)', href: pianoMidi.url },
      { label: 'Changes', text: pianoMidi.changes, href: null },
    ])
  })

  it('shows an edition, leaves out an empty attribution, and links nothing for our own file', () => {
    const ours = {
      from: 'ours' as const,
      url: '',
      licence: 'CC0-1.0',
      licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      attribution: '',
      edition: 'Bach-Gesellschaft Ausgabe, vol. 43 (1894)',
      changes: null,
    }
    expect(bundledSourceRows(ours)).toEqual([
      { label: 'Licence', text: 'CC0 1.0', href: ours.licenceUrl },
      { label: 'From', text: 'Made for PianoMeister', href: null },
      { label: 'Edition', text: 'Bach-Gesellschaft Ausgabe, vol. 43 (1894)', href: null },
    ])
  })

  it('shows an unknown licence id as it is', () => {
    expect(bundledSourceRows({ ...pianoMidi, licence: 'X-1' })[0]?.text).toBe('X-1')
  })
})
