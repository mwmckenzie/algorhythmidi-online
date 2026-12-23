import type { Stage } from './Stage'

/** What reading a stage file gave: the stages to add, or why there are none. */
export type StageFileResult =
  | {
      readonly ok: true
      readonly stages: readonly Stage[]
      /** Stages already here (backup import only). */
      readonly skipped: number
      /** Each file stage's id → its id here (references to it follow, e.g. playlists). */
      readonly idMap: ReadonlyMap<string, string>
    }
  | { readonly ok: false; readonly error: 'notStageFile' | 'newer' | 'empty' }
