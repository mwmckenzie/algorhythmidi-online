import type { CageOutline } from './CageOutline'
import type { HandMove } from './HandMove'
import type { OutlinePoint } from './OutlinePoint'

const first = (edge: readonly OutlinePoint[]) => (edge[0] as OutlinePoint).key
const last = (edge: readonly OutlinePoint[]) => (edge[edge.length - 1] as OutlinePoint).key

/**
 * The moves of the simplified drawing (milestone 11.5, review round 3): each ribbon joins the
 * outline it leaves, at its end, to the one it arrives in, at its start, so a note held into
 * the move (inside the old outline) or already sounding when it lands stays inside the cage.
 */
export function outlineMoves(
  outlines: readonly CageOutline[],
  moves: readonly HandMove[],
): HandMove[] {
  return moves.map((m) => {
    const from = outlines.find((o) => o.hand === m.hand && o.end === m.start)
    const to = outlines.find((o) => o.hand === m.hand && o.start === m.end)
    return {
      ...m,
      from: from === undefined ? m.from : { lo: last(from.lo), hi: last(from.hi) },
      to: to === undefined ? m.to : { lo: first(to.lo), hi: first(to.hi) },
    }
  })
}
