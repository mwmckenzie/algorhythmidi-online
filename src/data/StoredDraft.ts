import type { Generation } from '@/core/generate/Generation'
import type { Hand } from '@/core/hands/Hand'

/** The last song made and not kept, so it is still there after a reload. One row, `latest`. */
export interface StoredDraft extends Generation {
  readonly id: 'latest'
  readonly title: string
  readonly composer: string
  readonly hands: Readonly<Record<number, Hand>>
  readonly bytes: ArrayBuffer
  /** The song it was kept as; null while it isn't. */
  readonly keptAs: string | null
}
