import type { InjectionKey } from 'vue'

import type { SettingKey } from '@/core/settings/SettingKey'

/**
 * Pinning for all looks (fix(m9), brief decision 135), provided by the playfield panel's Look
 * tab to its rows: look settings there show the pin beside their reset.
 */
export interface LookPinning {
  /** True while `key` is pinned: the icon is lit and the row says "All looks". */
  pinned(key: SettingKey): boolean
  /** Pins the value on screen for every look, or unpins it (a notice with Undo). */
  toggle(key: SettingKey): void
}

export const lookPinsKey: InjectionKey<LookPinning> = Symbol('lookPins')
