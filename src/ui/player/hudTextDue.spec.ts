// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { hudTextDue } from './hudTextDue'

describe('hudTextDue', () => {
  it('while playing, at most 12 times a second', () => {
    expect(hudTextDue(1000, 1000 - 16.7, true)).toBe(false)
    expect(hudTextDue(1000, 1000 - 70, true)).toBe(false)
    expect(hudTextDue(1000, 1000 - 80, true)).toBe(true)
  })

  it.each([60, 120, 144])('a second of frames at %i Hz is due 12 times', (hz) => {
    let last = -Infinity
    let due = 0
    for (let frame = 0; frame < hz; frame++) {
      const now = frame * (1000 / hz)
      if (hudTextDue(now, last, true)) {
        due++
        last = now
      }
    }
    expect(due).toBeGreaterThanOrEqual(11)
    expect(due).toBeLessThanOrEqual(13)
  })

  it('paused or stopped, always (a seek shows at once)', () => {
    expect(hudTextDue(1000, 999, false)).toBe(true)
  })
})
