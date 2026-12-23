import type { GeneratorSettings } from './GeneratorSettings'

type DynamicsSettings = Pick<
  GeneratorSettings,
  'velocityWindow' | 'diceCount' | 'diceSize' | 'velocityBias' | 'velocityFloor' | 'velocityCeiling'
>

/** A part's loudness, note by note: a running average, a roll of the dice, and the limits. */
export function shapeVelocities(
  velocities: readonly number[],
  settings: DynamicsSettings,
  random: () => number,
): number[] {
  const { velocityWindow, diceCount, diceSize, velocityBias } = settings
  // Set the wrong way round, the limits still mean the same range.
  const floor = Math.min(settings.velocityFloor, settings.velocityCeiling)
  const ceiling = Math.max(settings.velocityFloor, settings.velocityCeiling)
  let sum = 0
  return velocities.map((velocity, i) => {
    sum += velocity
    if (i >= velocityWindow) sum -= velocities[i - velocityWindow] as number
    // Centred, so the dice vary loudness without changing it on the whole.
    let roll = -(diceCount * (diceSize + 1)) / 2
    for (let d = 0; d < diceCount; d++) roll += 1 + Math.floor(random() * diceSize)
    const value = Math.round(sum / Math.min(i + 1, velocityWindow) + roll + velocityBias)
    return Math.min(ceiling, Math.max(floor, value))
  })
}
