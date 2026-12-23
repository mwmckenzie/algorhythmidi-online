import type { GeneratorKey, GeneratorSettings } from './GeneratorSettings'

/** What a style leaves as you set it: how long, how high and fast, and which part leads. */
export const PRESETS_KEEP: readonly GeneratorKey[] = [
  'blockCount',
  'maxMinutes',
  'maxBars',
  'transpose',
  'tempoScale',
  'partsBy',
  'leadHand',
  'leadChannel',
]

export interface GeneratorPreset {
  readonly id: string
  readonly name: string
  readonly hint: string
  /** What differs from the defaults. */
  readonly settings: Partial<GeneratorSettings>
}

/** Starting points. Classic is the defaults: the Unity app's recipe. */
export const GENERATOR_PRESETS: readonly GeneratorPreset[] = [
  { id: 'classic', name: 'Classic', hint: 'The original recipe', settings: {} },
  {
    id: 'faithful',
    name: 'Faithful',
    hint: 'Long stretches of the source, joined smoothly',
    settings: {
      order: 4,
      start: 'opening',
      weightPower: 1,
      syncCheck: 'always',
      syncBars: 1,
      beatAlignment: 80,
      accompaniment: 'original',
    },
  },
  {
    id: 'remix',
    name: 'Remix',
    hint: 'Familiar bits in a new order',
    settings: {
      weightPower: 0.8,
      surprise: 15,
      matchLengths: false,
      matchGrid: '32',
      syncCheck: 'always',
      syncBars: 1,
      beatAlignment: 60,
      accompaniment: 'together',
    },
  },
  {
    id: 'wild',
    name: 'Wild',
    hint: 'Short memory, few rules',
    settings: {
      order: 1,
      weightPower: 0.3,
      mutation: 30,
      repeatDecay: 0.4,
      matchLengths: false,
      matchGrid: '16',
      syncCheck: 'never',
      diceCount: 3,
      diceSize: 16,
    },
  },
]
