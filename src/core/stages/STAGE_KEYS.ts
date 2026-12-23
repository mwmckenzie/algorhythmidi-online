import { settingGroupKeys } from '../settings/settingGroups'
import type { SettingKey } from '../settings/SettingKey'

/**
 * The stage (milestone 11.6, brief decision 134): the camera, the look-ahead and the keyboard,
 * the sidebar's Stage tab. The same for every look; saved in stages, never in looks.
 */
export const STAGE_KEYS: readonly SettingKey[] = settingGroupKeys({
  kind: 'sidebarTab',
  id: 'stage',
})
