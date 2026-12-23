// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { mergeLookEdits } from './mergeLookEdits'

describe('mergeLookEdits (backup 1.7, the colour sets’ rule; edits from fix(m9))', () => {
  it('takes a backup’s edits only for built-ins not changed here', () => {
    expect(
      mergeLookEdits(
        { 'builtin:study': { 'lines.nowGlow': 1 } },
        {
          'builtin:study': { 'lines.nowGlow': 3 },
          'builtin:neon': { 'render.bloomStrength': 0.5 },
        },
      ),
    ).toEqual({
      'builtin:study': { 'lines.nowGlow': 1 },
      'builtin:neon': { 'render.bloomStrength': 0.5 },
    })
  })

  it('an empty entry here counts as not changed', () => {
    expect(
      mergeLookEdits({ 'builtin:study': {} }, { 'builtin:study': { 'lines.nowGlow': 3 } }),
    ).toEqual({ 'builtin:study': { 'lines.nowGlow': 3 } })
  })
})
