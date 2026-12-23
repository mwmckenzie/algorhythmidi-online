import { describe, expect, it } from 'vitest'

import { CAGE_PACKING } from './CAGE_PACKING'
import type { CageQuad } from './cageQuads'
import { packCageQuads } from './packCageQuads'

const quad = (over: Partial<CageQuad> = {}): CageQuad => ({
  x0: 1,
  x1: 2,
  x0End: 3,
  x1End: 4,
  inner: [5, 6, 7, 8],
  kind: 'ribbon',
  startTick: 100,
  endTick: 200,
  openStart: true,
  openEnd: false,
  spanStart: 90,
  spanEnd: 210,
  carried: true,
  deck: -1,
  ...over,
})

describe('packCageQuads', () => {
  it('packs each attribute where the cage layer reads it', () => {
    const { count, data, ticks } = packCageQuads([quad({ startGap: [-3, 3], inset: [1, 0, 1, 0] })])
    expect(count).toBe(1)
    expect(data.length).toBe(CAGE_PACKING.stride)
    const at = (name: string) => {
      const a = CAGE_PACKING.attributes.find((x) => x.name === name)
      return a === undefined ? [] : [...data.subarray(a.offset, a.offset + a.size)]
    }
    expect(at('aRect')).toEqual([1, 2, 100, 200])
    expect(at('aRectEnd')).toEqual([3, 4])
    expect(at('aInner')).toEqual([5, 6, 7, 8])
    // The start's gap as given; a closed end has none (both at BIG).
    expect(at('aEdges')).toEqual([-3, 3, 1e4, 1e4])
    expect(at('aInset')).toEqual([1, 0, 1, 0])
    expect(at('aSpan')).toEqual([90, 210])
    expect(at('aKind')).toEqual([1, -1, 1])
    expect([...ticks]).toEqual([100, 200, 90, 210])
  })

  it('opens a whole end without a gap, and leaves no inset at zero', () => {
    const { data } = packCageQuads([quad({ openEnd: true, kind: 'shared', carried: false })])
    expect([...data.subarray(10, 14)]).toEqual([-1e4, 1e4, -1e4, 1e4])
    expect([...data.subarray(14, 18)]).toEqual([0, 0, 0, 0])
    expect([...data.subarray(20, 23)]).toEqual([0, -1, 2])
  })

  it('sorts by start, stably', () => {
    const { ticks } = packCageQuads([
      quad({ startTick: 300, spanStart: 1 }),
      quad({ startTick: 100, spanStart: 2 }),
      quad({ startTick: 300, spanStart: 3 }),
    ])
    const starts = [0, 1, 2].map((i) => [ticks[i * 4], ticks[i * 4 + 2]])
    expect(starts).toEqual([
      [100, 2],
      [300, 1],
      [300, 3],
    ])
  })

  it('keeps unrounded ticks beside the buffer’s 32-bit ones', () => {
    const { data, ticks } = packCageQuads([quad({ startTick: 16_777_217.5 })])
    expect(ticks[0]).toBe(16_777_217.5)
    expect(data[2]).toBe(Math.fround(16_777_217.5))
  })
})
