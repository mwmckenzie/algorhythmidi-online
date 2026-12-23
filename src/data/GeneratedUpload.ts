import type { Generation } from '@/core/generate/Generation'
import type { Hand } from '@/core/hands/Hand'

/** A generated song to keep in the library. */
export interface GeneratedUpload {
  readonly bytes: Uint8Array
  readonly fileName: string
  readonly title: string
  readonly composer: string
  /** Whose hand each channel is. */
  readonly hands: Readonly<Record<number, Hand>>
  readonly generation: Generation
}
