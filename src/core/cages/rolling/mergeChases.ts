import { candidateWindows } from './candidateWindows'
import type { HandWindow } from './HandWindow'
import type { OnsetGroup } from './OnsetGroup'
import type { RollingSettings } from './RollingSettings'
import { stateCost } from './stateCost'
import { transitionCost } from './transitionCost'
import { transitionKind } from './transitionKind'

/** A move in a chase counts this many times an ordinary move against holding wide. */
const CHASE = 2

/** Groups `a` to `b` (inclusive) held in one window. */
interface Stay {
  a: number
  b: number
}

/**
 * Look ahead, don't chase (milestone 11.5, review round 5): where a hand moves and moves again
 * within a bar, and one cage no wider than the maximum stretch could hold what it plays on both
 * sides of one of those moves, that move goes: the two stays become one, in the position that
 * plays both best. So a move lands where it also covers what follows. A chasing move weighs
 * CHASE times an ordinary one against the extra holding, so the balance slider still decides
 * at its ends (prefer moving keeps them). Glides and stride jumps (`fixed`: round 3, stride is
 * played jumping) are left as they are.
 */
export function mergeChases(
  groups: readonly OnsetGroup[],
  windows: readonly HandWindow[],
  fixed: ReadonlySet<number>,
  settings: RollingSettings,
  bar: (tick: number) => number,
): HandWindow[] {
  const out = [...windows]
  const kind = (k: number) =>
    transitionKind(
      out[k - 1] as HandWindow,
      out[k] as HandWindow,
      (groups[k] as OnsetGroup).sinceBeats,
    )
  const tick = (k: number) => (groups[k] as OnsetGroup).tick
  for (let changed = true; changed;) {
    changed = false
    // The stays, and whether a move (not a glide) leads into each.
    const stays: Stay[] = []
    const moveInto: boolean[] = []
    for (let k = 0; k < groups.length; k++) {
      const how = k === 0 ? 'move' : kind(k)
      if (k > 0 && (how === 'same' || how === 'reshape')) (stays[stays.length - 1] as Stay).b = k
      else {
        stays.push({ a: k, b: k })
        moveInto.push(k > 0 && how === 'move')
      }
    }
    for (let s = 1; s < stays.length && !changed; s++) {
      if (!moveInto[s]) continue
      const at = tick((stays[s] as Stay).a)
      const before = s >= 2 && moveInto[s - 1] ? tick((stays[s - 1] as Stay).a) : -Infinity
      const after =
        s + 1 < stays.length && moveInto[s + 1] ? tick((stays[s + 1] as Stay).a) : Infinity
      // A chase: another move within a bar of this one.
      if (at - before > bar(before) && after - at > bar(at)) continue
      // Remove this move by holding the stays either side of it in one window.
      changed = merge(stays[s - 1] as Stay, stays[s] as Stay)
    }
  }
  return out

  function merge(x: Stay, y: Stay): boolean {
    let low = Infinity
    let high = -Infinity
    let widest = 0
    for (let k = x.a; k <= y.b; k++) {
      if (fixed.has(k)) return false
      const g = groups[k] as OnsetGroup
      low = Math.min(low, g.low)
      high = Math.max(high, g.high)
      widest = Math.max(widest, g.high - g.low)
    }
    if (high - low > Math.max(settings.maxStretch, widest)) return false
    const previous = out[x.a - 1]
    const next = out[y.b + 1]
    let pick: HandWindow | undefined
    let cost = Infinity
    for (const w of candidateWindows({ low, high }, settings)) {
      // Keep the moves either side moves: the same centre would make one a reshape and join
      // stays the ceiling hasn't checked together.
      const centre = w.lo + w.hi
      if (previous !== undefined && centre === previous.lo + previous.hi) continue
      if (next !== undefined && centre === next.lo + next.hi) continue
      let c = 0
      for (let k = x.a; k <= y.b; k++) {
        c += stateCost(w, groups[k] as OnsetGroup, groups[k + 1], settings)
      }
      if (c < cost) {
        cost = c
        pick = w
      }
    }
    if (pick === undefined) return false
    let before =
      CHASE *
      transitionCost(
        out[x.b] as HandWindow,
        out[y.a] as HandWindow,
        groups[y.a] as OnsetGroup,
        settings,
        groups[x.b],
      )
    for (let k = x.a; k <= y.b; k++) {
      before += stateCost(out[k] as HandWindow, groups[k] as OnsetGroup, groups[k + 1], settings)
    }
    if (cost > before) return false
    for (let k = x.a; k <= y.b; k++) out[k] = pick
    return true
  }
}
