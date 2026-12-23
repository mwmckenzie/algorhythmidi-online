import type { BundledSource } from './BundledSource'
import type { SongFacts } from './SongFacts'

/** One bundled song in public/songs/manifest.json. title/composer/tags are edited by hand. */
export interface ManifestSong {
  /** SHA-256 of the file bytes. */
  readonly id: string
  readonly fileName: string
  readonly title: string
  readonly composer: string
  readonly tags: readonly string[]
  readonly facts: SongFacts
  /** Where bar 1 starts on the file's own meter (Song.barOneStartTick); absent for tick 0. */
  readonly barOneStartTick?: number
  /** Edited by hand, like title, composer and tags; required for every song from milestone 12. */
  readonly source?: BundledSource
}
