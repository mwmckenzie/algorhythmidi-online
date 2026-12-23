import type { CachedHands } from '../hands/CachedHands'
import type { HandSettings } from '../hands/HandSettings'

/** The user's own hands for a song: having this row is what "user" means. */
export interface SongHandsRow {
  readonly songId: string
  readonly settings: HandSettings
  readonly resolved: CachedHands
}
