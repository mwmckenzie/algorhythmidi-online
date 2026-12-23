import type { KeyFit } from './KeyFit'

const A0 = 21
const C8 = 108
const OCTAVE = 12
/** At least two octaves show, so a one-octave piece still looks like a keyboard. */
const MIN_SPAN = 2 * OCTAVE

/**
 * The keyboard a phone held upright shows (milestone 13, rule 8): the song's notes in whole
 * octaves, from the C at or below its lowest note to the C at or above its highest, at least two
 * octaves, within the 88 keys. Null for a song without notes (the keyboard stays whole).
 */
export function fitOctaves(midis: Iterable<number>): KeyFit | null {
  let lowest = Infinity
  let highest = -Infinity
  for (const midi of midis) {
    if (midi < lowest) lowest = midi
    if (midi > highest) highest = midi
  }
  if (lowest === Infinity) return null
  let low = Math.floor(lowest / OCTAVE) * OCTAVE
  let high = Math.ceil(highest / OCTAVE) * OCTAVE
  while (high - low < MIN_SPAN) {
    if (high < C8) high += OCTAVE
    else low -= OCTAVE
  }
  return { low: Math.max(A0, low), high: Math.min(C8, high) }
}
