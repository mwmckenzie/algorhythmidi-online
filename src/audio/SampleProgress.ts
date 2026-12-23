import type { SampleStage } from './SampleStage'

/** The piano's loading for the status line: the stage, and the files of its current pass. */
export interface SampleProgress {
  readonly stage: SampleStage
  readonly loaded: number
  readonly total: number
}
