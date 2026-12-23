import type { SettingKey } from '../settings/SettingKey'

/**
 * A named, complete playfield setup (brief decision 121). `values` holds look keys
 * (LOOK_KEYS); a key it lacks (an older look, or one written by hand) takes the device's
 * default when the look is applied, so the same look always gives the same picture. Built-in
 * looks ship with the app: their changes are kept apart (LookEdits), and they can't be renamed
 * or deleted. A saved look's changes are saved into `values` as they're made (fix(m9)).
 */
export interface Look {
  /** A UUID; built-ins have fixed ids (`builtin:classic`). Playlists refer to looks by id. */
  readonly id: string
  readonly name: string
  readonly builtIn: boolean
  /** ISO 8601. */
  readonly createdAt: string
  /** ISO 8601. */
  readonly updatedAt: string
  readonly values: Readonly<Partial<Record<SettingKey, unknown>>>
  /**
   * A saved look's values when it was made (from the look it was saved from, or as imported):
   * what Reset to original goes back to, and what "edited" compares with (fix(m9)). Built-ins
   * don't have one: their `values` are the original. Missing on a look from before fix(m9) until
   * it's read.
   */
  readonly original?: Readonly<Partial<Record<SettingKey, unknown>>>
}
