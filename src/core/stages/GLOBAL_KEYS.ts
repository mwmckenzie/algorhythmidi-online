import { COST_KEYS } from '../looks/COST_KEYS'
import type { SettingKey } from '../settings/SettingKey'
import { STAGE_KEYS } from './STAGE_KEYS'

/**
 * The global playfield settings (milestone 11.6, brief decision 134): the stage and this
 * device's render cost. Picking a look never changes them.
 */
export const GLOBAL_KEYS: ReadonlySet<SettingKey> = new Set<SettingKey>([
  ...STAGE_KEYS,
  ...COST_KEYS,
])
