import type { SmplrPreset } from 'smplr'

/** Middle C: the centre when no song says otherwise. */
const MIDDLE_C = 60

/**
 * The order samples load in (milestone 14), lowest first: those whose pitch lies inside the
 * song's key range, nearest its middle first, then outward from its edges. Without a range, from
 * middle C outward. `range` is read at every call, so a song chosen mid-load reorders what's left.
 */
export function sampleRank(
  preset: SmplrPreset,
  range: () => { readonly low: number; readonly high: number } | null,
): (sample: string) => number {
  const pitch = new Map<string, number>()
  for (const g of preset.groups) {
    for (const r of g.regions) if (!pitch.has(r.sample)) pitch.set(r.sample, r.pitch ?? MIDDLE_C)
  }
  return (sample) => {
    const p = pitch.get(sample) ?? MIDDLE_C
    const keys = range() ?? { low: MIDDLE_C, high: MIDDLE_C }
    const middle = (keys.low + keys.high) / 2
    if (p >= keys.low && p <= keys.high) return Math.abs(p - middle)
    // After every sample inside: the range's half-width, plus how far outside the sample is.
    const outside = p < keys.low ? keys.low - p : p - keys.high
    return (keys.high - keys.low) / 2 + 1 + outside
  }
}
