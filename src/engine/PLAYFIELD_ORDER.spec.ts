import { describe, expect, it } from 'vitest'

import { PLAYFIELD_ORDER as O } from './PLAYFIELD_ORDER'

/** Brief decision 132, bottom to top; each group draws wholly before the next. */
const LAYERS = [
  ['surface'],
  ['blackLanes'],
  ['laneLines'],
  ['boundaryLines'],
  ['grid'],
  ['loopLines'],
  ['pedalCages'],
  ['leftHandCage'],
  ['rightHandCage'],
  ['whiteSustains', 'blackSustains', 'blackRidges'],
  ['whiteHeads', 'outline', 'blackHeads'],
  ['hitLine'],
  ['keys', 'lightCones', 'keyLabels'],
  ['smoke', 'particles', 'heldGlow'],
] as const satisfies readonly (readonly (keyof typeof O)[])[]

describe('PLAYFIELD_ORDER (brief decision 132)', () => {
  it('draws every layer after the ones under it', () => {
    const top = (group: readonly (keyof typeof O)[]) => Math.max(...group.map((key) => O[key]))
    const wrong = LAYERS.flatMap((group, i) =>
      i === 0 ? [] : group.filter((key) => O[key] <= top(LAYERS[i - 1] ?? [])),
    )
    expect(wrong).toEqual([])
  })

  it('draws the stencil masks before the cages they keep off the notes', () => {
    expect(O.noteMasks).toBeLessThan(O.pedalCages)
  })
})
