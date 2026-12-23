import type { SmplrRegion } from 'smplr'

/**
 * Regions that cover every key from 0 to 127, each sample stretched over its neighbours up to the
 * midpoint with the next, as smplr's own piano preset spreads them. `samples` in pitch order.
 */
export function spreadRegions(
  samples: readonly { readonly pitch: number; readonly sample: string }[],
): SmplrRegion[] {
  return samples.map(({ pitch, sample }, i) => {
    const previous = samples[i - 1]
    const next = samples[i + 1]
    const low = previous === undefined ? 0 : Math.floor((previous.pitch + pitch) / 2) + 1
    const high = next === undefined ? 127 : Math.floor((pitch + next.pitch) / 2)
    return { sample, pitch, keyRange: [low, high] }
  })
}
