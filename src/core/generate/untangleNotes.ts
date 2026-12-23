import type { OutNote } from './OutNote'

/**
 * One key can't be struck while it is held: on each channel a note ends where the next of its
 * pitch begins, and of two struck together the longer stays. In order of start.
 */
export function untangleNotes(notes: readonly OutNote[]): OutNote[] {
  const sorted = notes
    .filter((n) => n.end > n.start && n.midi >= 0 && n.midi <= 127)
    .sort((a, b) => a.start - b.start || a.channel - b.channel || a.midi - b.midi || b.end - a.end)
  const out: OutNote[] = []
  const held = new Map<number, number>()
  for (const note of sorted) {
    const key = note.channel * 128 + note.midi
    const at = held.get(key)
    const before = at === undefined ? undefined : out[at]
    if (at !== undefined && before !== undefined) {
      if (before.start === note.start) continue
      if (before.end > note.start) out[at] = { ...before, end: note.start }
    }
    held.set(key, out.length)
    out.push(note)
  }
  return out
}
