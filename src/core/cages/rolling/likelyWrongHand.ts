import type { Hand } from '../../hands/Hand'
import type { HandPosition } from './HandPosition'
import type { HandRest } from './HandRest'
import type { OnsetGroup } from './OnsetGroup'
import type { RollingSettings } from './RollingSettings'

/** The keys a position covers at `tick` (a glide segment's, in between). */
function keysAt(p: HandPosition, tick: number): { lo: number; hi: number } {
  const f = p.end > p.start ? (tick - p.start) / (p.end - p.start) : 0
  return {
    lo: Math.round(p.lo + ((p.toLo ?? p.lo) - p.lo) * f),
    hi: Math.round(p.hi + ((p.toHi ?? p.hi) - p.hi) * f),
  }
}

/**
 * Notes likely in the wrong hand (milestone 11.5, review round 2): an onset that forces its
 * hand beyond the maximum stretch, the one nearest the other hand, when without it the hand
 * fits and the other hand, playing (not resting) there, could take it within its comfortable
 * span. Their ids, for the stats and Review hands' uncertain marks; detection isn't changed.
 */
export function likelyWrongHand(
  groups: Readonly<Record<Hand, readonly OnsetGroup[]>>,
  positions: readonly HandPosition[],
  rests: readonly HandRest[],
  settings: RollingSettings,
): string[] {
  const out: string[] = []
  for (const hand of ['right', 'left'] as const) {
    const other = hand === 'right' ? 'left' : 'right'
    for (const g of groups[hand]) {
      const pitches = g.onsets.map((n) => n.midi)
      if (Math.max(...pitches) - Math.min(...pitches) <= settings.maxStretch) continue
      // The onset nearest the other hand: the right hand's lowest, the left hand's highest.
      const sorted = [...g.onsets].sort((a, b) => a.midi - b.midi)
      const note = hand === 'right' ? sorted[0] : sorted[sorted.length - 1]
      const rest = hand === 'right' ? sorted.slice(1) : sorted.slice(0, -1)
      if (note?.id === undefined || rest.length === 0) continue
      const keys = rest.map((n) => n.midi)
      if (Math.max(...keys) - Math.min(...keys) > settings.maxStretch) continue
      const tick = g.tick
      const resting = rests.some((r) => r.hand === other && r.start <= tick && tick < r.end)
      const there = positions.find((p) => p.hand === other && p.start <= tick && tick < p.end)
      if (resting || there === undefined) continue
      const k = keysAt(there, tick)
      if (Math.max(k.hi, note.midi) - Math.min(k.lo, note.midi) <= settings.comfortSpan) {
        out.push(note.id)
      }
    }
  }
  return out
}
