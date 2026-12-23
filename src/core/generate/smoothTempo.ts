/**
 * How much a step this far away counts, by distance as a share of the radius: the Unity app's
 * nine-step kernel (0.1 … 1 … 0.4), which leans on what is coming.
 */
const BEFORE = [1, 0.66, 0.5, 0.33, 0.1]
const AFTER = [1, 0.9, 0.7, 0.5, 0.4]

function kernel(offset: number, radius: number): number {
  const points = offset < 0 ? BEFORE : AFTER
  const at = (Math.abs(offset) / radius) * (points.length - 1)
  const low = Math.floor(at)
  const from = points[low] as number
  return from + ((points[low + 1] ?? from) - from) * (at - low)
}

/** Blends each step's tempo with those up to `radius` steps either side. */
export function smoothTempo(micros: readonly number[], radius: number): number[] {
  return micros.map((_, i) => {
    let sum = 0
    let total = 0
    for (let offset = -radius; offset <= radius; offset++) {
      const value = micros[i + offset]
      if (value === undefined) continue
      const weight = kernel(offset, radius)
      sum += value * weight
      total += weight
    }
    return sum / total
  })
}
