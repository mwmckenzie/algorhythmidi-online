// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { edgeAt } from './edgeAt'

const edge = [
  { tick: 0, key: 60 },
  { tick: 100, key: 60 },
  { tick: 200, key: 64 },
  { tick: 200, key: 66 },
  { tick: 300, key: 66 },
]

describe('edgeAt', () => {
  it('reads an edge on the line through its points, its nearest end beyond them', () => {
    expect([edgeAt(edge, -5), edgeAt(edge, 50), edgeAt(edge, 150), edgeAt(edge, 400)]).toEqual([
      60, 60, 62, 66,
    ])
  })

  it('takes a step’s value before it, or after it with `after`', () => {
    expect([edgeAt(edge, 200), edgeAt(edge, 200, true)]).toEqual([64, 66])
  })
})
