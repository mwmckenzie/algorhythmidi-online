// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { candidateWindows } from './candidateWindows'
import { DEFAULT_ROLLING_SETTINGS as S } from './DEFAULT_ROLLING_SETTINGS'
import { reachWindow } from './reachWindow'

describe('candidateWindows', () => {
  it('lists comfortable positions that reach the keys within the maximum stretch', () => {
    const group = { low: 60, high: 64 }
    const positions = candidateWindows(group, S)
    const widths = positions.map((w) => w.hi - w.lo)
    expect(Math.min(...widths)).toBe(5)
    expect(Math.max(...widths)).toBe(7)
    expect(positions.every((w) => reachWindow(w, group).hi - reachWindow(w, group).lo <= 12)).toBe(
      true,
    )
    // The one covering the keys exactly is among them.
    expect(positions).toContainEqual({ lo: 60, hi: 65 })
  })

  it('plays a chord wider than the stretch from inside its span, drawn at exactly its span', () => {
    const group = { low: 40, high: 60 }
    const positions = candidateWindows(group, S)
    expect(positions.length).toBeGreaterThan(0)
    expect(positions.every((w) => w.lo >= 40 && w.hi <= 60)).toBe(true)
    expect(positions.map((w) => reachWindow(w, group))).toContainEqual({ lo: 40, hi: 60 })
  })

  it('stays within the 88 keys', () => {
    const top = candidateWindows({ low: 108, high: 108 }, S)
    const bottom = candidateWindows({ low: 21, high: 21 }, S)
    expect([...top, ...bottom].every((w) => w.lo >= 21 && w.hi <= 108)).toBe(true)
    expect(top.length).toBeGreaterThan(0)
    expect(bottom.length).toBeGreaterThan(0)
  })
})
