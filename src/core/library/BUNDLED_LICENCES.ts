/**
 * The licences a bundled song may carry (milestone 12, spec rule 2), by the manifest's
 * `source.licence` id, with the name the song details show.
 */
export const BUNDLED_LICENCES: Readonly<Record<string, string>> = {
  'PD-Mutopia': 'Public domain',
  'CC0-1.0': 'CC0 1.0',
  'CC-BY-2.5': 'CC BY 2.5',
  'CC-BY-SA-2.5': 'CC BY-SA 2.5',
  'CC-BY-SA-3.0': 'CC BY-SA 3.0',
  'CC-BY-SA-3.0-DE': 'CC BY-SA 3.0 DE',
}
