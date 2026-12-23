import { CAGE_PACKING } from './CAGE_PACKING'
import type { CageQuad } from './cageQuads'
import type { PackedCages } from './PackedCages'

/** Beyond any x on the highway: an end's gap from -BIG to BIG is all of it (CageLayer's). */
const BIG = 1e4

const KIND = { cage: 0, ribbon: 1, shared: 2 } as const

/**
 * Quads as a cage layer's instance buffer (milestone 15), in time order (a stable sort: what
 * culling windows need). Pure and free of Three.js, so the cages worker packs Rolling's.
 */
export function packCageQuads(quads: readonly CageQuad[]): PackedCages {
  const sorted = [...quads].sort((a, b) => a.startTick - b.startTick)
  const { stride, tickStride } = CAGE_PACKING
  const data = new Float32Array(sorted.length * stride)
  const ticks = new Float64Array(sorted.length * tickStride)
  sorted.forEach((q, i) => {
    const o = i * stride
    data.set([q.x0, q.x1, q.startTick, q.endTick, q.x0End, q.x1End], o)
    data.set(q.inner, o + 6)
    data.set([...gap(q.startGap, q.openStart), ...gap(q.endGap, q.openEnd)], o + 10)
    data.set(q.inset ?? [0, 0, 0, 0], o + 14)
    data.set([q.spanStart, q.spanEnd, q.carried ? 1 : 0, q.deck, KIND[q.kind]], o + 18)
    ticks.set([q.startTick, q.endTick, q.spanStart, q.spanEnd], i * tickStride)
  })
  return { count: sorted.length, data, ticks }
}

/** An end's x range with no border: all of it when open, none when closed. */
function gap(range: readonly [number, number] | undefined, open: boolean): readonly number[] {
  return range ?? (open ? [-BIG, BIG] : [BIG, BIG])
}
