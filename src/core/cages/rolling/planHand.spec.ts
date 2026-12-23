// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { mulberry32 } from '../../bench/mulberry32'
import { candidateWindows } from './candidateWindows'
import { DEFAULT_ROLLING_SETTINGS } from './DEFAULT_ROLLING_SETTINGS'
import type { HandWindow } from './HandWindow'
import type { OnsetGroup } from './OnsetGroup'
import { planCost } from './planCost'
import { planHand } from './planHand'

const group = (low: number, high: number, extra: Partial<OnsetGroup> = {}): OnsetGroup => ({
  tick: 0,
  low,
  high,
  onsets: [],
  held: [],
  released: [],
  holdBeats: 1,
  freeBeats: 0.25,
  sinceBeats: 2,
  ...extra,
})

describe('planHand', () => {
  it('finds the cheapest plan for its costs (brute force over every window sequence)', () => {
    const rand = mulberry32(3)
    // Small settings keep the brute force small: 5–7 wide windows.
    const settings = { ...DEFAULT_ROLLING_SETTINGS, comfortSpan: 5, maxStretch: 7 }
    for (let trial = 0; trial < 25; trial++) {
      const groups = Array.from({ length: 2 + Math.floor(rand() * 3) }, () => {
        const low = 55 + Math.floor(rand() * 14)
        return group(low, low + Math.floor(rand() * 6), {
          holdBeats: 0.5 + rand() * 3,
          freeBeats: rand() < 0.4 ? 0 : rand(),
          sinceBeats: rand() * 2,
        })
      })
      const options = groups.map((g) => candidateWindows(g, settings))
      let best = Infinity
      const walk = (i: number, picked: HandWindow[]) => {
        if (i === groups.length) {
          best = Math.min(best, planCost(picked, groups, settings))
          return
        }
        for (const w of options[i] as HandWindow[]) walk(i + 1, [...picked, w])
      }
      walk(0, [])
      const { windows, cost } = planHand(groups, settings)
      expect(cost).toBeCloseTo(best, 9)
      expect(planCost(windows, groups, settings)).toBeCloseTo(best, 9)
    }
  })

  it('plans nothing for no groups', () => {
    expect(planHand([], DEFAULT_ROLLING_SETTINGS)).toEqual({ windows: [], cost: 0 })
  })
})
