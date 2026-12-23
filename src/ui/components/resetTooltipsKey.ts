import type { InjectionKey } from 'vue'

/**
 * False where reset icons show no tooltip (Playback options, milestone 11 Phase 1d: a tooltip
 * at a row's edge would cover the row above or the row's value). They keep their accessible name.
 */
export const resetTooltipsKey: InjectionKey<boolean> = Symbol('resetTooltips')
