/**
 * Where a bundled song's file comes from and on what terms (milestone 12, spec rule 4): shown in
 * the song details and listed in docs/CREDITS.md. Filled in by hand in the manifest.
 */
export interface BundledSource {
  /** `ours`: typeset or arranged for PianoMeister (CC0). */
  readonly from: 'mutopia' | 'piano-midi' | 'pdmx' | 'ours'
  /** The piece's page at the source (empty for ours). */
  readonly url: string
  /** SPDX id where one exists ("CC0-1.0", "CC-BY-SA-3.0-DE"); "PD-Mutopia" for Mutopia's dedication. */
  readonly licence: string
  readonly licenceUrl: string
  /** As the licence asks, e.g. "Bernd Krueger, http://www.piano-midi.de". Empty when none is asked. */
  readonly attribution: string
  /** The edition the score was typeset from, where that applies. */
  readonly edition: string | null
  /** What we changed in the file (BY-SA asks for it), or null for none. */
  readonly changes: string | null
}
