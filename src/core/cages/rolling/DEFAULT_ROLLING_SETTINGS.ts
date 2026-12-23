import type { RollingSettings } from './RollingSettings'

/** The spec's defaults: a five-finger position on white keys, an octave's stretch. */
export const DEFAULT_ROLLING_SETTINGS: RollingSettings = {
  comfortSpan: 7,
  maxStretch: 12,
  balance: 0.5,
  minWidth: 5,
}
