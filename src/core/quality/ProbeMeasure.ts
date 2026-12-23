import type { QualityLevel } from '../settings/QualityLevel'

/** One level's probe: its frames' p90 (CPU and GPU, ms) against its budget. */
export interface ProbeMeasure {
  readonly level: QualityLevel
  readonly p90: number
  readonly budgetMs: number
  readonly frames: number
}
