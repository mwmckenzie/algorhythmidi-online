import { BUNDLED_LICENCES } from './BUNDLED_LICENCES'
import type { BundledSource } from './BundledSource'

const SITES: Record<BundledSource['from'], string> = {
  mutopia: 'the Mutopia Project',
  'piano-midi': 'the Classical Piano Midi Page',
  pdmx: 'MuseScore, via the PDMX dataset',
  ours: 'Made for PianoMeister',
}

/** A bundled song's line in docs/CREDITS.md, "Bundled songs" (spec rule 4). */
export function creditsLine(song: {
  readonly fileName: string
  readonly title: string
  readonly composer: string
  readonly source: BundledSource
}): string {
  const { source } = song
  const from = source.url === '' ? SITES[source.from] : `${SITES[source.from]}: <${source.url}>`
  const parts = [
    `- **${song.title}**, ${song.composer} (\`${song.fileName}\`).`,
    source.from === 'ours' ? `${from}.` : `From ${from}.`,
    `Licence: [${BUNDLED_LICENCES[source.licence] ?? source.licence}](${source.licenceUrl}).`,
  ]
  if (source.attribution !== '') parts.push(`Attribution: ${source.attribution}.`)
  if (source.edition !== null) parts.push(`Edition: ${source.edition}.`)
  if (source.changes !== null) parts.push(`Changes: ${source.changes}`)
  return parts.join(' ')
}
