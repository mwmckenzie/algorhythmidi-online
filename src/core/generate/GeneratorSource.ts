import type { Hand } from '../hands/Hand'
import type { Song } from '../song/Song'
import type { MeterOverride } from '../timing/MeterOverride'

/** The song to learn from, with its hands and meter as set in the library. Plain data. */
export interface GeneratorSource {
  readonly song: Song
  /** The hand of each of `song.notes`; null for hidden notes, which are left out. */
  readonly hands: readonly (Hand | null)[]
  readonly override: MeterOverride | null
}
