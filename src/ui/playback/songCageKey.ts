import type { LoadedSong } from './LoadedSong'

/**
 * What a song's rolling plan depends on, as a key (milestone 15): its file (Song.id, a hash of
 * its bytes), each note's hand (r, l, or - when hidden) and the meter override. Not the look,
 * the quality or the position: a song loaded again with the same hands has the same plan.
 */
export function songCageKey(loaded: LoadedSong): string {
  const hands = new Map<string, string>()
  for (const n of loaded.notes) hands.set(n.id, n.hand === 'right' ? 'r' : 'l')
  let marks = ''
  for (const n of loaded.song.notes) marks += hands.get(n.id) ?? '-'
  return [loaded.song.id, marks, JSON.stringify(loaded.override ?? null)].join('|')
}
