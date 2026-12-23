/** An index chosen in proportion to its weight; any index alike when no weight is above 0. */
export function pickWeighted(weights: readonly number[], random: () => number): number {
  const total = weights.reduce((sum, w) => sum + w, 0)
  if (!(total > 0)) return Math.floor(random() * weights.length)
  let roll = random() * total
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i] as number
    if (roll < 0) return i
  }
  // Float dust: the last one that could be chosen.
  return weights.reduce((found, w, i) => (w > 0 ? i : found), 0)
}
