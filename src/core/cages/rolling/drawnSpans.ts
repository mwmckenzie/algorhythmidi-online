import type { Hand } from '../../hands/Hand'
import type { CageSpan } from './CageSpan'
import type { RollingCages } from './RollingCages'

/**
 * One hand's cage as drawn (milestone 11.5, review round 2): its positions, with the time of
 * each reach drawn at the reach's keys instead, in time order. The stats are taken from this,
 * so they match the drawing.
 */
export function drawnSpans(cages: RollingCages, hand: Hand): CageSpan[] {
  const reaches = cages.reaches.filter((r) => r.hand === hand)
  const out: CageSpan[] = []
  for (const p of cages.positions.filter((q) => q.hand === hand)) {
    const inside = reaches.filter((r) => r.start < p.end && r.end > p.start)
    // A glide piece keeps its slope; its rare reaches are drawn over it.
    if (p.toLo !== undefined || inside.length === 0) {
      out.push(p)
      out.push(...inside.filter(() => p.toLo !== undefined))
      continue
    }
    let at = p.start
    for (const r of inside.sort((a, b) => a.start - b.start)) {
      const from = Math.max(r.start, p.start)
      const to = Math.min(r.end, p.end)
      if (from > at) out.push({ lo: p.lo, hi: p.hi, start: at, end: from })
      out.push({ lo: r.lo, hi: r.hi, start: from, end: to })
      at = to
    }
    if (at < p.end) out.push({ lo: p.lo, hi: p.hi, start: at, end: p.end })
  }
  return out.sort((a, b) => a.start - b.start)
}
