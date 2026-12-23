import type { SettingKey } from '../settings/SettingKey'

/**
 * Settings pinned for all looks (fix(m9), brief decision 135): one value, in every look, the
 * new ones too. A pin always wins: picking a look and Reset to original never change it.
 */
export type LookPins = Readonly<Partial<Record<SettingKey, unknown>>>
