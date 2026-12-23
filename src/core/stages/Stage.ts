import type { SettingKey } from '../settings/SettingKey'

/**
 * A named stage (milestone 11.6, brief decision 134): the camera, the look-ahead and the
 * keyboard, the same for every look. `values` holds stage keys (STAGE_KEYS); a key it lacks
 * takes the device's default when the stage is applied, so a stage is self-contained like a
 * look. Saved device-wide in the database; playlists refer to stages by id.
 */
export interface Stage {
  /** A UUID. */
  readonly id: string
  readonly name: string
  /** ISO 8601. */
  readonly createdAt: string
  /** ISO 8601. */
  readonly updatedAt: string
  readonly values: Readonly<Partial<Record<SettingKey, unknown>>>
}
