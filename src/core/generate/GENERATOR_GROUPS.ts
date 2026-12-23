import type { GeneratorKey, GeneratorSettings } from './GeneratorSettings'

interface GeneratorGroup {
  readonly id: string
  readonly title: string
  readonly keys: readonly GeneratorKey[]
}

/** The panel's sections, in order: every setting is in exactly one. */
export const GENERATOR_GROUPS: readonly GeneratorGroup[] = [
  {
    id: 'length',
    title: 'Length',
    keys: ['blockCount', 'maxMinutes', 'maxBars', 'start', 'endOnBar'],
  },
  {
    id: 'chain',
    title: 'Chain',
    keys: [
      'order',
      'weightPower',
      'fallbackWeightPower',
      'surprise',
      'mutation',
      'repeatDecay',
      'backtrackLimit',
      'maxIterations',
    ],
  },
  { id: 'matching', title: 'Matching', keys: ['matchLengths', 'matchGrid', 'chordWindow'] },
  {
    id: 'bars',
    title: 'Time signature & bars',
    keys: [
      'meterMode',
      'meterBeats',
      'meterUnit',
      'meterOrder',
      'meterWeightPower',
      'syncCheck',
      'syncBars',
      'keepDownbeat',
      'beatAlignment',
      'meterMatch',
    ],
  },
  {
    id: 'parts',
    title: 'Parts',
    keys: [
      'partsBy',
      'leadHand',
      'leadChannel',
      'accompaniment',
      'accompanimentWeightPower',
      'accompanimentDensity',
      'transpose',
    ],
  },
  {
    id: 'dynamics',
    title: 'Dynamics',
    keys: [
      'velocityWindow',
      'diceCount',
      'diceSize',
      'velocityBias',
      'velocityFloor',
      'velocityCeiling',
    ],
  },
  {
    id: 'tempo',
    title: 'Tempo & pedal',
    keys: ['tempoMode', 'tempoSmoothing', 'tempoScale', 'pedalMode', 'pedalBars', 'pedalLift'],
  },
]

/** Settings that only mean something with others set a certain way; the rest always show. */
const SHOWN_WHEN: Partial<Record<GeneratorKey, (s: GeneratorSettings) => boolean>> = {
  meterBeats: (s) => s.meterMode === 'fixed',
  meterUnit: (s) => s.meterMode === 'fixed',
  meterOrder: (s) => s.meterMode === 'markov',
  meterWeightPower: (s) => s.meterMode === 'markov',
  syncBars: (s) => s.syncCheck !== 'never',
  leadHand: (s) => s.partsBy === 'hands',
  leadChannel: (s) => s.partsBy === 'channels',
  accompanimentWeightPower: (s) => s.accompaniment !== 'original',
  diceSize: (s) => s.diceCount > 0,
  tempoSmoothing: (s) => s.tempoMode === 'smooth',
  pedalBars: (s) => s.pedalMode === 'bars',
  pedalLift: (s) => s.pedalMode === 'bars',
}

export function isSettingShown(key: GeneratorKey, settings: GeneratorSettings): boolean {
  return SHOWN_WHEN[key]?.(settings) ?? true
}
