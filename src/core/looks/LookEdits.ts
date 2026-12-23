import type { SettingKey } from '../settings/SettingKey'

/**
 * Changes to built-in looks (fix(m9), brief decision 121): built-in id → look key → value. The
 * built-ins themselves never change; a setting put back to its shipped value drops out, and
 * Reset to original clears a look's entry. Kept beside the settings, and in backups as
 * `lookOverrides` (the name from milestone 11.6, when "Set for all looks" filled it).
 */
export type LookEdits = Readonly<Record<string, Readonly<Partial<Record<SettingKey, unknown>>>>>
