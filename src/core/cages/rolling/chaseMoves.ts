import type { Hand } from '../../hands/Hand'
import type { HandMove } from './HandMove'
import type { PlannerNote } from './PlannerNote'

/**
 * Moves that chase the notes (milestone 11.5, review round 5): a move followed by the hand's
 * next move within a bar, where one cage no wider than the maximum stretch could have covered
 * the notes on both sides of one of them: what the hand plays between the two moves, with
 * what it plays in the bar before the first or in the bar after the second. The planner should
 * arrive early and wide instead (target: near 0).
 */
export function chaseMoves(
  moves: readonly HandMove[],
  notes: Readonly<Record<Hand, readonly PlannerNote[]>>,
  bar: (tick: number) => number,
  maxStretch: number,
): number {
  let count = 0
  for (const hand of ['right', 'left'] as const) {
    const mine = moves.filter((m) => m.hand === hand).sort((a, b) => a.end - b.end)
    const keysIn = (from: number, to: number) =>
      notes[hand].filter((n) => n.startTick >= from && n.startTick < to).map((n) => n.midi)
    // Both sides played, and within one stretch together.
    const fits = (a: readonly number[], b: readonly number[]) =>
      a.length > 0 && b.length > 0 && Math.max(...a, ...b) - Math.min(...a, ...b) <= maxStretch
    for (let i = 1; i < mine.length; i++) {
      const a = mine[i - 1] as HandMove
      const b = mine[i] as HandMove
      if (b.end - a.end > bar(a.end)) continue
      const between = keysIn(a.end, b.end)
      const before = keysIn(a.end - bar(a.end), a.end)
      const after = keysIn(b.end, b.end + bar(b.end))
      if (fits(before, between) || fits(between, after)) count++
    }
  }
  return count
}
