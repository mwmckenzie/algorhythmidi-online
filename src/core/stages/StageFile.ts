import type { StageFileEntry } from './StageFileEntry'

/** A `.pmstage.json` file (milestone 11.6): one or more stages, at a settings version. */
export interface StageFile {
  readonly format: 'pianomeister-stage'
  readonly version: number
  readonly stages: readonly StageFileEntry[]
}
