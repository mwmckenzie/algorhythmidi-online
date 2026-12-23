import type { QualityLevel } from './QualityLevel'

/**
 * What the Quality select holds (milestone 11 Phase 3b): a level, or Auto, which picks the level
 * for this device (the probe) and steps down when playback stutters (the governor).
 */
export type QualityChoice = 'auto' | QualityLevel
