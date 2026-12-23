/**
 * How much of a new song is passages lifted from the source, 0–1: the share of its steps in a run
 * of at least `passage` steps that the source has in the same order. Shorter runs don't count:
 * the chain only ever writes steps that followed each other in the source.
 */
export function matchToSource(
  made: readonly string[],
  source: readonly string[],
  passage: number,
): number {
  if (made.length === 0) return 0
  const places = new Map<string, number[]>()
  source.forEach((key, i) => {
    const found = places.get(key)
    if (found === undefined) places.set(key, [i])
    else found.push(i)
  })
  /** By place in the source: how long the run is that ends there and at the step before. */
  let runs = new Map<number, number>()
  const longest = made.map((key) => {
    const next = new Map<number, number>()
    let most = 0
    for (const at of places.get(key) ?? []) {
      const run = (runs.get(at - 1) ?? 0) + 1
      next.set(at, run)
      most = Math.max(most, run)
    }
    runs = next
    return most
  })
  let copied = 0
  /** Backwards: how many more steps belong to a passage ending later on. */
  let left = 0
  for (let i = longest.length - 1; i >= 0; i--) {
    const run = longest[i] as number
    if (run >= passage) left = Math.max(left, run)
    if (left > 0) {
      copied++
      left--
    }
  }
  return copied / made.length
}
