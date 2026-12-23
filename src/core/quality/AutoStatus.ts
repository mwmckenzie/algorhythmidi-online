import type { QualityLevel } from '../settings/QualityLevel'

/** Where Auto stands on this device (milestone 11 Phase 3b), for the Device tab's lines. */
export interface AutoStatus {
  /** The probe's pick, or the start level until it has said. */
  readonly probed: QualityLevel
  /** The level drawn now: the probed one, or below it after the governor stepped down. */
  readonly current: QualityLevel
  /** The probe is running. */
  readonly checking: boolean
}
