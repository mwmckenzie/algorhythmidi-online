import type { CageOutline } from './CageOutline'
import type { CageSpan } from './CageSpan'
import type { OutlinePoint } from './OutlinePoint'

/** An edge's key at a tick, on the line through its points. */
const keyAt = (edge: readonly OutlinePoint[], tick: number): number => {
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1] as OutlinePoint
    const b = edge[i] as OutlinePoint
    if (tick <= b.tick) {
      return b.tick === a.tick
        ? b.key
        : a.key + ((b.key - a.key) * (tick - a.tick)) / (b.tick - a.tick)
    }
  }
  return (edge[edge.length - 1] as OutlinePoint).key
}

/**
 * An outline as spans (milestone 11.5): one per stretch between corners of either edge, sloped
 * where an edge slopes. For the stats and the containment check.
 */
export function outlineSpans(outline: CageOutline): CageSpan[] {
  const ticks = [...new Set([...outline.lo, ...outline.hi].map((p) => p.tick))].sort(
    (a, b) => a - b,
  )
  const out: CageSpan[] = []
  for (let i = 1; i < ticks.length; i++) {
    const start = ticks[i - 1] as number
    const end = ticks[i] as number
    // A step at a corner (two points at one tick) ends one span and starts the next.
    out.push({
      lo: keyAt(after(outline.lo, start), start),
      hi: keyAt(after(outline.hi, start), start),
      start,
      end,
      toLo: keyAt(outline.lo, end),
      toHi: keyAt(outline.hi, end),
    })
  }
  return out
}

/** The edge from the last corner at `tick` on (a step there takes its new value). */
function after(edge: readonly OutlinePoint[], tick: number): OutlinePoint[] {
  let i = edge.length - 1
  while (i > 0 && (edge[i] as OutlinePoint).tick > tick) i--
  return edge.slice(i)
}
