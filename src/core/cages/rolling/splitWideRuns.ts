import { candidateWindows } from './candidateWindows'
import type { HandWindow } from './HandWindow'
import type { OnsetGroup } from './OnsetGroup'
import { reachWindow } from './reachWindow'
import { ROLLING_COSTS } from './ROLLING_COSTS'
import type { RollingSettings } from './RollingSettings'
import { stateCost } from './stateCost'
import { transitionKind } from './transitionKind'

/**
 * The octave ceiling (milestone 11.5, review round 5, rule 3) on a hand's planned windows: a
 * stretch between moves where the hand stays or reshapes may cover at most the maximum stretch
 * (or the widest chord in it), however it reaches. The search weighs each group against the
 * last only, so a position can reach down for a bar and up for the next with no move drawn;
 * such a stretch is cut into the fewest parts that each fit, cut where the hand is freest and
 * the music jumps, and each part gets the position that plays it best: a move the player sees,
 * landing where it covers what follows. A glide follows its notes and isn't capped.
 */
export function splitWideRuns(
  groups: readonly OnsetGroup[],
  windows: readonly HandWindow[],
  settings: RollingSettings,
): HandWindow[] {
  const out = [...windows]
  const stays = (k: number) => {
    const kind = transitionKind(
      out[k - 1] as HandWindow,
      out[k] as HandWindow,
      (groups[k] as OnsetGroup).sinceBeats,
    )
    return kind === 'same' || kind === 'reshape'
  }
  const span = (g: OnsetGroup) => g.high - g.low
  let i = 0
  while (i < groups.length) {
    let j = i
    while (j + 1 < groups.length && stays(j + 1)) j++
    split(i, j)
    i = j + 1
  }
  return out

  function split(first: number, last: number): void {
    let lo = Infinity
    let hi = -Infinity
    let widest = 0
    for (let k = first; k <= last; k++) {
      const reach = reachWindow(out[k] as HandWindow, groups[k] as OnsetGroup)
      lo = Math.min(lo, reach.lo)
      hi = Math.max(hi, reach.hi)
      widest = Math.max(widest, span(groups[k] as OnsetGroup))
    }
    if (hi - lo <= Math.max(settings.maxStretch, widest)) return
    // The fewest parts whose notes each fit, cutting where the hand is freest.
    const n = last - first + 1
    const best = new Float64Array(n + 1).fill(Infinity)
    const from = new Int32Array(n + 1)
    best[0] = 0
    for (let b = 1; b <= n; b++) {
      let low = Infinity
      let high = -Infinity
      let wide = 0
      for (let a = b; a >= 1; a--) {
        const g = groups[first + a - 1] as OnsetGroup
        low = Math.min(low, g.low)
        high = Math.max(high, g.high)
        wide = Math.max(wide, span(g))
        if (high - low > Math.max(settings.maxStretch, wide)) break
        const free = Math.min(1, g.freeBeats / ROLLING_COSTS.freeFullBeats)
        // Where the music jumps, so the new cage arrives with its phrase, not a note late.
        const before = groups[first + a - 2]
        const jump =
          before === undefined
            ? 0
            : Math.min(1, Math.abs(g.low + g.high - before.low - before.high) / 24)
        const cut = a === 1 ? 0 : 1 + 0.5 * (1 - free) + 0.25 * (1 - jump)
        const c = (best[a - 1] as number) + cut
        if (c < (best[b] as number)) {
          best[b] = c
          from[b] = a - 1
        }
      }
    }
    const parts: [number, number][] = []
    for (let b = n; b > 0; b = from[b] as number)
      parts.unshift([first + (from[b] as number), first + b - 1])
    let previous: HandWindow | undefined = out[first - 1]
    for (const [a, b] of parts) {
      const part = groups.slice(a, b + 1)
      const keys = {
        low: Math.min(...part.map((g) => g.low)),
        high: Math.max(...part.map((g) => g.high)),
      }
      // Never the same centre as the part before: that would be a reshape, not a move.
      const options = candidateWindows(keys, settings).filter(
        (w) => a === first || previous === undefined || w.lo + w.hi !== previous.lo + previous.hi,
      )
      let pick: HandWindow | undefined
      let cost = Infinity
      for (const w of options) {
        let c = 0
        for (let k = a; k <= b; k++) {
          c += stateCost(w, groups[k] as OnsetGroup, groups[k + 1], settings)
        }
        if (c < cost) {
          cost = c
          pick = w
        }
      }
      if (pick === undefined) continue
      for (let k = a; k <= b; k++) out[k] = pick
      previous = pick
    }
  }
}
