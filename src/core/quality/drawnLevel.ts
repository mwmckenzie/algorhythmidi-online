import type { QualityChoice } from '../settings/QualityChoice'
import type { QualityLevel } from '../settings/QualityLevel'

/**
 * The level a choice draws at: a level is itself; Auto is the level Auto is at (`auto`), High
 * until the probe has said.
 */
export const drawnLevel = (choice: QualityChoice, auto: QualityLevel = 'high'): QualityLevel =>
  choice === 'auto' ? auto : choice
