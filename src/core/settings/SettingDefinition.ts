import type { SavedColours } from '../color/SavedColours'
import type { NoteColourSetId } from './NoteColourSetId'
import type { PlayerSettings } from './PlayerSettings'
import type { SettingHome } from './SettingHome'

/**
 * How a number is shown: `mm` = world units × 23.5 (one white key is 23.5 mm), `percent` =
 * × 100, `wholePercent` = the number itself with "%", `seconds` = "2.5 s". The stored value is always the raw number.
 */
export type SettingUnit =
  'none' | 'mm' | 'percent' | 'wholePercent' | 'deg' | 'beats' | 'times' | 'px' | 'seconds' | 'ms'

interface BaseSetting<V> {
  readonly label: string
  readonly default: V
  /** The default on a tablet, where it differs (brief decision 110). */
  readonly tabletDefault?: V
  readonly home: SettingHome
  /** Subheading inside its section; consecutive settings with the same group share it. */
  readonly group?: string
  /** Hidden while it has no effect (e.g. edge size with square edges). */
  readonly visible?: (settings: PlayerSettings) => boolean
  /** Shown but disabled while it has no effect (e.g. the idle delay with hiding off). */
  readonly enabled?: (settings: PlayerSettings) => boolean
  /**
   * Why it's disabled, shown beside the greyed-out control; required with `enabled`. A function
   * names the root cause when one reason implies another (names off, not just "not on notes").
   */
  readonly disabledHint?: string | ((settings: PlayerSettings) => string)
  /**
   * A note under an enabled control while another setting limits what it does (e.g. Size at
   * softest above Size at loudest); null when nothing limits it.
   */
  readonly limitHint?: (settings: PlayerSettings) => string | null
}

export interface NumberSetting extends BaseSetting<number> {
  readonly kind: 'number'
  readonly min: number
  readonly max: number
  /** The slider's step: 5× finer than `coarseStep` (milestone 11 Phase 1d; see withFineSteps). */
  readonly step: number
  /** The step before Phase 1d: Shift+arrow moves by it, and a log slider's first stop is it. */
  readonly coarseStep?: number
  /** Only whole steps make sense (counts, beats, font px): the step isn't made finer. */
  readonly whole?: boolean
  readonly unit: SettingUnit
  /** Decimals shown, in the shown unit (mm included); enough for the step. */
  readonly digits: number
  /** Log sliders spend the travel per ratio (perceptual settings; see logSlider). */
  readonly scale?: 'log'
}

export interface BooleanSetting extends BaseSetting<boolean> {
  readonly kind: 'boolean'
}

export interface ChoiceSetting<V extends string> extends BaseSetting<V> {
  readonly kind: 'choice'
  /** `hint`: a short line under the option in a select's list (the quality levels). */
  readonly options: readonly { readonly value: V; readonly label: string; readonly hint?: string }[]
  /** Segmented buttons (default) or a drop-down select. */
  readonly control?: 'segmented' | 'select'
}

/** A #RRGGBB colour. */
export interface ColorSetting extends BaseSetting<string> {
  readonly kind: 'color'
}

/** A note colour set: a built-in one, or a custom one whether or not it exists here. */
export interface ColourSetSetting extends BaseSetting<NoteColourSetId> {
  readonly kind: 'colourSet'
}

/** The copy of a custom set's colours that travels with a look; never shown or counted itself. */
export interface SavedColoursSetting extends BaseSetting<SavedColours | null> {
  readonly kind: 'savedColours'
}

/** The definition matching a value type (non-distributive, so unions stay one choice). */
export type SettingDefinition<V> = [V] extends [number]
  ? NumberSetting
  : [V] extends [boolean]
    ? BooleanSetting
    : [V] extends [NoteColourSetId]
      ? ColourSetSetting
      : [V] extends [string]
        ? string extends V
          ? ColorSetting
          : ChoiceSetting<V>
        : [V] extends [SavedColours | null]
          ? SavedColoursSetting
          : never

export type AnySettingDefinition =
  | NumberSetting
  | BooleanSetting
  | ChoiceSetting<string>
  | ColorSetting
  | ColourSetSetting
  | SavedColoursSetting
