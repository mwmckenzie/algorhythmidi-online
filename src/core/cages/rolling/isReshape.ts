import type { HandWindow } from './HandWindow'

/**
 * Whether going from position `a` to `b` is the hand spreading or closing in place, not moving
 * (milestone 11.5): its centre stays exactly, both edges spreading or closing alike (a
 * half-semitone shift a group would let the hand walk without moving). Reaching beyond the
 * position is the cage stretching (reachWindow), not a change of position.
 */
export function isReshape(a: HandWindow, b: HandWindow): boolean {
  return a.lo + a.hi === b.lo + b.hi
}
