import { defaultHands } from '../hands/defaultHands'
import type { DetectedHands } from '../hands/DetectedHands'
import type { SongHands } from '../hands/SongHands'
import { summariseHandNotes } from '../hands/summariseHandNotes'
import type { SongFacts } from './SongFacts'
import type { SongHandsRow } from './SongHandsRow'

/** The hands in effect, for lists: the user's, else the detection, else the default map. */
export function songHands(
  facts: Pick<SongFacts, 'channels'>,
  row: SongHandsRow | undefined,
  detected: DetectedHands | undefined,
): SongHands {
  const confidence = detected?.confidence ?? null
  const { channels } = facts
  if (row !== undefined) return { source: 'user', confidence, summary: row.resolved.summary }
  if (detected !== undefined) {
    return { source: 'detected', confidence, summary: detected.resolved.summary }
  }
  const summary =
    channels === undefined ? null : summariseHandNotes(channels, defaultHands(channels))
  return { source: 'default', confidence: null, summary }
}
