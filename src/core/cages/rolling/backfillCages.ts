import type { Hand } from '../../hands/Hand'
import type { HandMove } from './HandMove'
import type { HandPosition } from './HandPosition'
import type { HandRest } from './HandRest'
import { handRests } from './handRests'
import { OUTLINE_RULES } from './OUTLINE_RULES'
import type { PlannerNote } from './PlannerNote'

/** The longest a move ribbon lasts, in beats (review round 6): it covers only the travel. */
export const RIBBON_BEATS = 1 / 2

const HANDS: readonly Hand[] = ['right', 'left']

/**
 * No disappearing cages, always anticipate (milestone 11.5, review round 6, point 1). A cage
 * ends when its hand releases its last note there (the planner's move start); from then on the
 * hand is travelling or at its next position:
 * - a move with less than OUTLINE_RULES.minRibbonBeats free has no ribbon: the old cage lasts
 *   until the new one starts, so the outlines meet;
 * - otherwise its ribbon starts at the release and lasts at most RIBBON_BEATS, and the next
 *   cage is backfilled from the ribbon's end to its first note;
 * - each hand's first cage is backfilled to `from` (the song's or loop's start: seen in the
 *   pre-roll).
 * So a hand's cages leave no gap between its first note and its last. Rests are found again
 * over the cages as drawn: a backfilled wait of a beat or more is drawn in the rest tint.
 */
export function backfillCages(
  positions: readonly HandPosition[],
  moves: readonly HandMove[],
  notes: Readonly<Record<Hand, readonly PlannerNote[]>>,
  beat: (tick: number) => number,
  from: number,
): {
  readonly positions: HandPosition[]
  readonly moves: HandMove[]
  readonly rests: HandRest[]
} {
  const outPositions: HandPosition[] = []
  const outMoves: HandMove[] = []
  const rests: HandRest[] = []
  for (const hand of HANDS) {
    const mine = positions.filter((p) => p.hand === hand).sort((a, b) => a.start - b.start)
    const handMoves = moves.filter((m) => m.hand === hand).sort((a, b) => a.start - b.start)
    const starts = new Map<HandPosition, number>()
    const ends = new Map<HandPosition, number>()
    for (const m of handMoves) {
      const before = mine.find((p) => p.end === m.start)
      const after = mine.find((p) => p.start === m.end)
      const free = m.end - m.start
      if (free < beat(m.end) * OUTLINE_RULES.minRibbonBeats) {
        if (before !== undefined) ends.set(before, m.end)
        outMoves.push({ ...m, start: m.end })
        continue
      }
      const ribbonEnd = m.start + Math.min(free, beat(m.start) * RIBBON_BEATS)
      if (after !== undefined) starts.set(after, ribbonEnd)
      outMoves.push({ ...m, end: ribbonEnd })
    }
    const first = mine[0]
    if (first !== undefined && from < first.start) starts.set(first, from)
    const cages: HandPosition[] = []
    for (const p of mine) {
      const start = starts.get(p) ?? p.start
      const end = ends.get(p) ?? p.end
      // A sloped piece (a glide) keeps its slope: the wait before it is a flat piece of its own.
      if (start < p.start && p.toLo !== undefined) {
        const { toLo: _lo, toHi: _hi, ...flat } = p
        cages.push({ ...flat, start, end: p.start }, { ...p, end })
      } else cages.push({ ...p, start, end })
    }
    outPositions.push(...cages)
    rests.push(...handRests(hand, notes[hand], cages, beat, from))
  }
  return { positions: outPositions, moves: outMoves, rests }
}
