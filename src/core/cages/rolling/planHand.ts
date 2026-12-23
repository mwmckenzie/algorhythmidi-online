import { candidateWindows } from './candidateWindows'
import type { HandWindow } from './HandWindow'
import type { OnsetGroup } from './OnsetGroup'
import type { RollingSettings } from './RollingSettings'
import { stateCost } from './stateCost'
import { transitionCost } from './transitionCost'

/**
 * The cheapest window for each of one hand's groups (milestone 11.5, step 1): a Viterbi search
 * over the candidate windows, so each move goes where the whole passage ahead is cheapest, not
 * just the next note. Linear in the groups, times the (few dozen) candidates squared.
 */
export function planHand(
  groups: readonly OnsetGroup[],
  settings: RollingSettings,
): { readonly windows: readonly HandWindow[]; readonly cost: number } {
  if (groups.length === 0) return { windows: [], cost: 0 }
  const candidates = groups.map((g) => candidateWindows(g, settings))
  const back: Int32Array[] = []
  let costs = Float64Array.from(candidates[0] as HandWindow[], (w) =>
    stateCost(w, groups[0] as OnsetGroup, groups[1], settings),
  )
  for (let i = 1; i < groups.length; i++) {
    const group = groups[i] as OnsetGroup
    const before = candidates[i - 1] as HandWindow[]
    const here = candidates[i] as HandWindow[]
    const next = new Float64Array(here.length)
    const from = new Int32Array(here.length)
    here.forEach((window, k) => {
      let best = Infinity
      let bestFrom = 0
      for (let j = 0; j < before.length; j++) {
        const c =
          (costs[j] as number) +
          transitionCost(before[j] as HandWindow, window, group, settings, groups[i - 1])
        if (c < best) {
          best = c
          bestFrom = j
        }
      }
      next[k] = best + stateCost(window, group, groups[i + 1], settings)
      from[k] = bestFrom
    })
    back.push(from)
    costs = next
  }
  let at = 0
  for (let k = 1; k < costs.length; k++) if ((costs[k] as number) < (costs[at] as number)) at = k
  const cost = costs[at] as number
  const picked: number[] = [at]
  for (let i = back.length - 1; i >= 0; i--) {
    at = (back[i] as Int32Array)[at] as number
    picked.push(at)
  }
  picked.reverse()
  return { windows: picked.map((k, i) => (candidates[i] as HandWindow[])[k] as HandWindow), cost }
}
