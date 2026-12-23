/**
 * How open a choice between ways on is, 0–1: the entropy of the odds in bits, where one bit (a
 * coin flip) is already as free as it needs to be. So a rare extra way on never lowers it, as
 * measuring against the most the number of ways allows would.
 */
export function choiceFreedom(weights: readonly number[], evenChance = 0): number {
  if (weights.length < 2) return 0
  const total = weights.reduce((sum, w) => sum + w, 0)
  const even = 1 / weights.length
  let bits = 0
  for (const w of weights) {
    // As pickWeighted does it: nothing above 0 leaves them all alike.
    const own = total > 0 ? w / total : even
    // `evenChance` of the time the weights are ignored (the Mutation setting).
    const odds = own * (1 - evenChance) + even * evenChance
    if (odds > 0) bits -= odds * Math.log2(odds)
  }
  return Math.min(1, bits)
}
