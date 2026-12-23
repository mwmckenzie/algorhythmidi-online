import type { GeneratorStats } from './GeneratedSong'
import type { GeneratorSettings } from './GeneratorSettings'

/** How a song was made: enough to make it again, or more like it. */
export interface Generation {
  readonly sourceId: string
  /** The source's title then, for when it is gone. */
  readonly sourceTitle: string
  readonly settings: GeneratorSettings
  readonly seed: number
  readonly stats: GeneratorStats
  /** Epoch ms. */
  readonly createdAt: number
}
