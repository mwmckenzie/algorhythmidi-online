import type { Generation } from '@/core/generate/Generation'

/** How a kept song (an upload) was made. */
export interface StoredGeneration extends Generation {
  readonly songId: string
}
