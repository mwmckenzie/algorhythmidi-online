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
  /** Share of the steps with more than one way on, 0–1: low means it mostly copied. */
  readonly choice: number
  readonly finished: FinishReason
}

/** What the generator wrote: a MIDI file, whose hand each channel is, and how it went. */
export interface GeneratedSong {
  readonly bytes: Uint8Array
  readonly hands: Readonly<Record<number, Hand>>
  readonly stats: GeneratorStats
}
