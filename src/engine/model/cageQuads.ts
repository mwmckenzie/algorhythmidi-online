import type { CageRegion } from './CageRegion'
import { keyLayout } from './keyLayout'
import { KEYBOARD } from './KEYBOARD'

/**
 * One cage instance in highway coordinates: x in world units, time in ticks. Its sides may
 * slope (a rolling outline's slices and move ribbons, milestone 11.5): `x0`/`x1` at the start,
 * `x0End`/`x1End` at the end.
 */
export interface CageQuad {
  readonly x0: number
  readonly x1: number
  readonly x0End: number
  readonly x1End: number
  /**
   * The comfortable position inside a rolling outline, at the start and the end (x0, x1, x0End,
   * x1End): a soft tint, the rest of the outline lighter. Beyond the quad's sides when the
   * whole quad is the position (By bar, ribbons).
   */
  readonly inner: readonly [number, number, number, number]
  /** A cage, a move ribbon, or keys both hands share (a neutral hatch). */
  readonly kind: 'cage' | 'ribbon' | 'shared'
  readonly startTick: number
  readonly endTick: number
  readonly openStart: boolean
  readonly openEnd: boolean
  /**
   * Where only part of an end has a border (milestone 11.5, review round 5): the x range of
   * the start (or end) with none; outside it the end is closed, whatever openStart says. A step
   * in a rolling outline draws its border along the step only; an outline meeting the one
   * before it leaves out the boundary that one's end already draws.
   */
  readonly startGap?: readonly [number, number]
  readonly endGap?: readonly [number, number]
  /**
   * Borders inset onto the cage's own side (1) instead of centred on the edge (0): its left
   * side, right side, start and end. Where two hands' rolling cages touch (review round 6),
   * so both borders show.
   */
  readonly inset?: readonly [number, number, number, number]
  readonly spanStart: number
  readonly spanEnd: number
  readonly carried: boolean
  readonly deck: number
}

/** How far beyond a quad its tint reaches when all of it is the position (past the soft edge). */
const WIDE = 2

/**
 * Regions as highway quads (brief decision 115). A key range spans from the left edge of its
 * lowest key's lane to the right edge of its highest key's lane — a black key's lane is its own
 * width, so a range starting or ending on a black key is that much narrower. Empty, reversed or
 * off-keyboard regions are dropped; key ranges are clamped to the 88 keys.
 */
export function cageQuads(regions: readonly CageRegion[]): readonly CageQuad[] {
  const keys = keyLayout()
  const out: CageQuad[] = []
  for (const r of regions) {
    if (!(r.endTick > r.startTick)) continue
    let x0 = 0
    let x1: number = KEYBOARD.width
    if (r.lowMidi !== null || r.highMidi !== null) {
      const low = Math.max(KEYBOARD.lowest, r.lowMidi ?? KEYBOARD.lowest)
      const high = Math.min(KEYBOARD.highest, r.highMidi ?? KEYBOARD.highest)
      if (high < low) continue
      const lowKey = keys[low - KEYBOARD.lowest]
      const highKey = keys[high - KEYBOARD.lowest]
      if (lowKey === undefined || highKey === undefined) continue
      x0 = lowKey.x
      x1 = highKey.x + highKey.width
    }
    out.push({
      x0,
      x1,
      x0End: x0,
      x1End: x1,
      inner: [x0 - WIDE, x1 + WIDE, x0 - WIDE, x1 + WIDE],
      kind: 'cage',
      startTick: r.startTick,
      endTick: r.endTick,
      openStart: r.openStart ?? false,
      openEnd: r.openEnd ?? false,
      spanStart: r.spanStart ?? r.startTick,
      spanEnd: r.spanEnd ?? r.endTick,
      carried: r.carried ?? false,
      // No deck (the pedal cage): never faded by a playlist crossfade.
      deck: r.deck ?? -1,
    })
  }
  return out
}
