import type { YouPlay } from '@/core/play/YouPlay'
import type { HandMix } from '@/core/practice/HandMix'

import type { MetronomeMode } from './MetronomeMode'

export interface AudioSettings {
  /** 0–1. */
  readonly master: number
  readonly hands: HandMix
  /** The hands the player plays themselves: silent in the song (milestone 17). */
  readonly youPlay: YouPlay
  /** Gain for pre-roll notes in 'quiet' mode, 0–1 (default 0.25). */
  readonly quietLevel: number
  readonly metronome: { readonly mode: MetronomeMode; readonly volume: number }
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  master: 0.8,
  hands: { right: { volume: 1, audio: 'on' }, left: { volume: 1, audio: 'on' } },
  youPlay: 'none',
  quietLevel: 0.25,
  metronome: { mode: 'off', volume: 0.6 },
}
