import type { Hand } from '../hands/Hand'
import type { FinishReason } from './writeLead'

export interface GeneratorStats {
  readonly steps: number
  readonly notes: number
  readonly bars: number
  readonly seconds: number
  readonly iterations: number
  readonly backtracks: number
  readonly jumps: number
  /**
   * How much of the lead part is passages lifted from the source, 0–1. The first songs were stored
   * without this and `freedom`.
   */
  readonly match?: number
  /** How open the lead part's choices were, 0–1: 1 is a coin flip or better at every step. */
  readonly freedom?: number
  readonly finished: FinishReason
}

/** What the generator wrote: a MIDI file, whose hand each channel is, and how it went. */
export interface GeneratedSong {
  readonly bytes: Uint8Array
  readonly hands: Readonly<Record<number, Hand>>
  readonly stats: GeneratorStats
}
