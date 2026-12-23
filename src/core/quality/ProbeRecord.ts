import type { QualityLevel } from '../settings/QualityLevel'
import type { ProbeMeasure } from './ProbeMeasure'

/** Auto's probe result, stored per device (local storage, never in a backup). */
export interface ProbeRecord {
  readonly version: 1
  /** The renderer string it was measured on: another GPU means no result. */
  readonly gpu: string
  readonly level: QualityLevel
  /** ISO 8601. */
  readonly at: string
  readonly rule: string
  readonly measured: readonly ProbeMeasure[]
}
