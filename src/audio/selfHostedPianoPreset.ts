import { pianoToPreset, type SmplrPreset } from 'smplr'

import { sampleFileName } from './sampleFileName'

/** Release time in seconds for a note's natural end (smplr's SplendidGrandPiano default). */
const DECAY_SEC = 0.5

/**
 * smplr's Splendid Grand Piano preset, pointed at our self-hosted copy. Its `samples.map`
 * sends each sample name to the URL-safe file name the fetch script saved it under.
 */
export function selfHostedPianoPreset(baseUrl: string): SmplrPreset {
  const preset = pianoToPreset({ baseUrl, decayTime: DECAY_SEC, detune: 0 })
  const map: Record<string, string> = {}
  for (const group of preset.groups) {
    for (const region of group.regions) map[region.sample] = sampleFileName(region.sample)
  }
  return { ...preset, samples: { ...preset.samples, map } }
}
