import { CAGE_PACKING } from './CAGE_PACKING'
import type { PackedCages } from './PackedCages'

/** One song's packed cages on a playlist timeline: its deck, its ticks, what it starts. */
export interface PackedPlacement {
  readonly cages: PackedCages
  readonly deck: number
  readonly toTick: (songTick: number) => number
  /** Whether a quad starting at this song tick is this placement's. */
  readonly starts: (songTick: number) => boolean
}

/**
 * Songs' packed cages placed on a playlist timeline (milestone 15: Rolling's arrive packed):
 * each instance kept that its placement starts, its ticks moved onto the timeline and its deck
 * set, then all in time order (stable: placements' own order where they start together).
 */
export function placePackedCages(parts: readonly PackedPlacement[]): PackedCages {
  const { stride, tickStride } = CAGE_PACKING
  const kept: { readonly part: PackedPlacement; readonly i: number; readonly start: number }[] = []
  for (const part of parts) {
    for (let i = 0; i < part.cages.count; i++) {
      const start = part.cages.ticks[i * tickStride] as number
      if (part.starts(start)) kept.push({ part, i, start: part.toTick(start) })
    }
  }
  kept.sort((a, b) => a.start - b.start)
  const data = new Float32Array(kept.length * stride)
  const ticks = new Float64Array(kept.length * tickStride)
  kept.forEach(({ part, i }, k) => {
    const from = part.cages
    data.set(from.data.subarray(i * stride, (i + 1) * stride), k * stride)
    for (let t = 0; t < tickStride; t++) {
      ticks[k * tickStride + t] = part.toTick(from.ticks[i * tickStride + t] as number)
    }
    const o = k * stride
    const moved = ticks.subarray(k * tickStride, (k + 1) * tickStride)
    data[o + CAGE_PACKING.startTick] = moved[0] as number
    data[o + CAGE_PACKING.endTick] = moved[1] as number
    data[o + CAGE_PACKING.spanStart] = moved[2] as number
    data[o + CAGE_PACKING.spanEnd] = moved[3] as number
    data[o + CAGE_PACKING.deck] = part.deck
  })
  return { count: kept.length, data, ticks }
}
