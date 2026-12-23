import type { Block } from './Block'
import { last } from './last'
import type { SourceNote } from './SourceNote'

export interface BlockOptions {
  /** Timing is rounded to this many ticks before comparing; 1 compares exactly. */
  readonly grid: number
  readonly matchLengths: boolean
  /** Notes starting within this many ticks of a block's first are in it. */
  readonly chordTicks: number
  /** Music before the part's first note, from this tick: an empty block waits through it. */
  readonly from?: number
}

/** Cuts a part's notes (in order of start) into blocks. */
export function buildBlocks(notes: readonly SourceNote[], options: BlockOptions): Block[] {
  const groups: { start: number; notes: SourceNote[] }[] = []
  const first = notes[0]
  if (first === undefined) return []
  if (options.from !== undefined && options.from < first.start) {
    groups.push({ start: options.from, notes: [] })
  }
  for (const note of notes) {
    const group = last(groups)
    if (
      group !== undefined &&
      group.notes.length > 0 &&
      note.start - group.start <= options.chordTicks
    )
      group.notes.push(note)
    else groups.push({ start: note.start, notes: [note] })
  }
  return groups.map((group, index) => {
    const next = groups[index + 1]
    const end = next?.start ?? Math.max(...group.notes.map((n) => n.start + n.length))
    const duration = end - group.start
    return {
      index,
      start: group.start,
      duration,
      notes: group.notes,
      key: keyOf(group.notes, duration, options),
    }
  })
}

function keyOf(notes: readonly SourceNote[], duration: number, options: BlockOptions): string {
  const round = (ticks: number) => Math.max(1, Math.round(ticks / options.grid))
  const names = notes.map((n) =>
    options.matchLengths ? `${n.midi}:${round(n.length)}` : String(n.midi),
  )
  return `${round(duration)}|${names.sort().join(' ')}`
}
