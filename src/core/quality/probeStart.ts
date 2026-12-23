import { classifyGpu } from '../bench/classifyGpu'
import type { QualityLevel } from '../settings/QualityLevel'

/** Where Auto's probe starts on a device, from its renderer string (milestone 11 Phase 3b). */
export interface ProbeStart {
  /** The levels to try, best first; empty: `level` without probing. */
  readonly levels: readonly QualityLevel[]
  /** The level before (or without) a probe. */
  readonly level: QualityLevel
  /** Why, for the report. */
  readonly rule: string
}

const FROM_HIGH: readonly QualityLevel[] = ['high', 'balanced', 'lite', 'minimal']
const FROM_LITE: readonly QualityLevel[] = ['lite', 'minimal']

/**
 * A software renderer is Minimal without probing; a known weak GPU tries Lite, then Minimal;
 * anything else, an unknown one too, tries High down to Minimal. Ultra is only ever chosen by
 * hand.
 */
export function probeStart(renderer: string | null): ProbeStart {
  const { gpuClass, rule } = classifyGpu(renderer)
  if (gpuClass === 'software') return { levels: [], level: 'minimal', rule }
  if (gpuClass === 'weak') return { levels: FROM_LITE, level: 'lite', rule }
  return { levels: FROM_HIGH, level: 'high', rule }
}
