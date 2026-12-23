import type { Look } from './Look'
import type { LookEdits } from './LookEdits'
import type { LookPins } from './LookPins'

/**
 * Saved looks and the one picked (brief decision 121), device-wide: saved looks in the database,
 * the rest beside the settings. From fix(m9) a look is always picked (new players: Default);
 * null only in a store from before that, until it's read.
 */
export interface LooksState {
  readonly active: string | null
  readonly saved: readonly Look[]
  /** Changes to built-ins; none when missing. */
  readonly edits?: LookEdits
  /** Settings pinned for all looks; none when missing. */
  readonly pins?: LookPins
}
