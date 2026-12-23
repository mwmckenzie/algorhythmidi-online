import type { SourceNote } from './SourceNote'

/** A step: the notes that start together, and the time until the next ones do. */
export interface Block {
  /** Its place among its part's blocks. */
  readonly index: number
  readonly start: number
  readonly duration: number
  /** None for the wait before a part comes in. */
  readonly notes: readonly SourceNote[]
  /** Blocks with the same key are the same step to the chain. */
  readonly key: string
}
