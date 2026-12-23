import type { BundledSource } from './BundledSource'
import { BUNDLED_LICENCES } from './BUNDLED_LICENCES'

export interface SourceRow {
  readonly label: string
  readonly text: string
  /** A link for the text, when there is one. */
  readonly href: string | null
}

const SITES: Record<BundledSource['from'], string> = {
  mutopia: 'The Mutopia Project',
  'piano-midi': 'Classical Piano Midi Page (piano-midi.de)',
  pdmx: 'MuseScore, via the PDMX dataset',
  ours: 'Made for PianoMeister',
}

/** The song details' Source rows: licence, attribution, where from, edition, changes. */
export function bundledSourceRows(source: BundledSource): SourceRow[] {
  const rows: SourceRow[] = [
    {
      label: 'Licence',
      text: BUNDLED_LICENCES[source.licence] ?? source.licence,
      href: source.licenceUrl === '' ? null : source.licenceUrl,
    },
  ]
  if (source.attribution !== '') {
    rows.push({ label: 'Attribution', text: source.attribution, href: null })
  }
  rows.push({
    label: 'From',
    text: SITES[source.from],
    href: source.url === '' ? null : source.url,
  })
  if (source.edition !== null) rows.push({ label: 'Edition', text: source.edition, href: null })
  if (source.changes !== null) rows.push({ label: 'Changes', text: source.changes, href: null })
  return rows
}
