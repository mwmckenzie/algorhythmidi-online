import type { DeviceClass } from '../settings/DeviceClass'
import type { PlayerSettings } from '../settings/PlayerSettings'
import type { SettingKey } from '../settings/SettingKey'
import { readSetting } from '../settings/settingValues'
import { V16_LOOK_DEFAULTS } from '../settings/V16_LOOK_DEFAULTS'
import { BUILT_IN_LOOKS } from './BUILT_IN_LOOKS'
import { currentLook } from './currentLook'
import type { Look } from './Look'
import type { LookEdits } from './LookEdits'
import type { LooksState } from './LooksState'
import { LOOK_KEYS } from './LOOK_KEYS'
import { allLooks, lookValue, sameSettingValue } from './lookValues'
import { uniqueLookName } from './uniqueLookName'

/**
 * Look editing (fix(m9), brief decisions 121 and 135), pure: what's on screen is always the
 * picked look, with its changes, under the pins. A change goes to the pin, else to the picked
 * built-in's edits, else into the picked saved look; nothing is a draft. Every function returns
 * a new state and leaves the one given alone.
 */

type Values = Readonly<Partial<Record<SettingKey, unknown>>>

/** A look's copy of a colour set: editing the set would otherwise mark every look using it. */
const COMPARED = LOOK_KEYS.filter((key) => key !== 'notes.paletteSaved')

const BUILT_INS = new Map(BUILT_IN_LOOKS.map((look) => [look.id, look]))

/**
 * What Reset to original goes back to: a built-in's shipped values (even when `look` has its
 * edits on top), a saved look's first ones.
 */
export function originalValues(look: Look): Values {
  if (look.builtIn) return BUILT_INS.get(look.id)?.values ?? look.values
  return look.original ?? look.values
}

/**
 * A look as it's shown: with its changes, the pins written in as its own values. What the
 * screen, playlists, Copy look and Export use.
 */
export function shownLook(look: Look, state: Pick<LooksState, 'edits' | 'pins'>): Look {
  const current = currentLook(look, state.edits)
  const pins = state.pins ?? {}
  if (Object.keys(pins).length === 0) return current
  return { ...current, values: { ...current.values, ...pins } }
}

/**
 * True when a look (with its changes) differs from its original: "⟨Name⟩ · edited". Pins don't
 * count: they're not the look's.
 */
export function isEdited(
  look: Look,
  edits: LookEdits = {},
  device: DeviceClass = 'desktop',
): boolean {
  const current = currentLook(look, edits)
  const original = { ...look, values: originalValues(look) }
  return COMPARED.some(
    (key) =>
      !sameSettingValue(key, lookValue(current, key, device), lookValue(original, key, device)),
  )
}

/**
 * Saves changed settings where they belong: a pinned one into its pin; others into the picked
 * look — a built-in's edits (a value back at the shipped one drops out), or a saved look's
 * values (with `updatedAt`). With no look picked, only pins change.
 */
export function writeLookValues(
  state: LooksState,
  values: ReadonlyMap<SettingKey, unknown>,
  device: DeviceClass = 'desktop',
  now = new Date().toISOString(),
): LooksState {
  const pins: Partial<Record<SettingKey, unknown>> = { ...state.pins }
  const own = new Map<SettingKey, unknown>()
  for (const [key, value] of values) {
    if (key in pins) pins[key] = value
    else own.set(key, value)
  }
  const next: LooksState = { ...state, pins }
  if (own.size === 0) return next
  const builtIn = builtInOf(state)
  if (builtIn !== undefined) {
    const edits: Partial<Record<SettingKey, unknown>> = { ...state.edits?.[builtIn.id] }
    for (const [key, value] of own) {
      if (sameSettingValue(key, value, lookValue(builtIn, key, device))) delete edits[key]
      else edits[key] = value
    }
    return { ...next, edits: withEntry(state.edits, builtIn.id, edits) }
  }
  return {
    ...next,
    saved: state.saved.map((look) =>
      look.id === state.active
        ? { ...look, updatedAt: now, values: { ...look.values, ...Object.fromEntries(own) } }
        : look,
    ),
  }
}

/**
 * Reset to original: a built-in without its edits; a saved look back to its original values
 * (with `updatedAt`). Pins aren't the look's, so they stay.
 */
export function resetToOriginal(
  state: LooksState,
  id: string,
  now = new Date().toISOString(),
): LooksState {
  if (state.saved.some((look) => look.id === id)) {
    return {
      ...state,
      saved: state.saved.map((look) =>
        look.id === id ? { ...look, updatedAt: now, values: originalValues(look) } : look,
      ),
    }
  }
  return { ...state, edits: withEntry(state.edits, id, {}) }
}

/** Pins settings at these values, for every look. */
export function pinValues(state: LooksState, values: ReadonlyMap<SettingKey, unknown>): LooksState {
  return { ...state, pins: { ...state.pins, ...Object.fromEntries(values) } }
}

/** Unpins settings: each look's own value for them shows again. */
export function unpinKeys(state: LooksState, keys: readonly SettingKey[]): LooksState {
  const pins: Partial<Record<SettingKey, unknown>> = { ...state.pins }
  for (const key of keys) delete pins[key]
  return { ...state, pins }
}

/**
 * Makes the state agree with what's on screen, so nothing on screen changes (at load: a change
 * whose database write didn't finish, and the fix(m9) upgrade's "keep what's on screen"):
 * pinned settings take the screen's value; the others are written into the picked look.
 */
export function adoptScreen(
  state: LooksState,
  screen: PlayerSettings,
  device: DeviceClass = 'desktop',
  now = new Date().toISOString(),
): LooksState {
  const picked = pickedLook(state)
  const pins = Object.fromEntries(
    Object.keys(state.pins ?? {}).map((key) => [key, readSetting(screen, key as SettingKey)]),
  )
  const pinned: LooksState = { ...state, pins }
  if (picked === undefined) return pinned
  const current = currentLook(picked, state.edits)
  const differ = new Map(
    LOOK_KEYS.filter((key) => !(key in pins))
      .map((key) => [key, readSetting(screen, key)] as const)
      .filter(([key, value]) => !sameSettingValue(key, value, lookValue(current, key, device))),
  )
  if (differ.size === 0) return pinned
  return writeLookValues(pinned, differ, device, now)
}

/**
 * A saved look from before fix(m9): the keys whose default changed then, if it lacks them, at
 * the old default (it was drawn so), and its values as they are now become its original.
 */
export function withOriginal(look: Look): Look {
  if (look.builtIn || look.original !== undefined) return look
  const values: Partial<Record<SettingKey, unknown>> = { ...look.values }
  for (const [key, value] of Object.entries(V16_LOOK_DEFAULTS)) {
    if (!(key in values)) values[key as SettingKey] = value
  }
  return { ...look, values, original: values }
}

/**
 * Saved looks named like a built-in (a "Default" from before fix(m9) made Default a built-in)
 * become "Name (2)", as an import would.
 */
export function withFreeNames(saved: readonly Look[]): readonly Look[] {
  const builtIn = new Set(BUILT_IN_LOOKS.map((look) => look.name.toLowerCase()))
  const names = new Set([...builtIn, ...saved.map((look) => look.name.toLowerCase())])
  return saved.map((look) => {
    if (!builtIn.has(look.name.toLowerCase())) return look
    const name = uniqueLookName(look.name, names)
    names.add(name.toLowerCase())
    return { ...look, name }
  })
}

/** The picked look as stored (a built-in without its edits), if it exists. */
function pickedLook(state: LooksState): Look | undefined {
  return state.saved.find((look) => look.id === state.active) ?? builtInOf(state)
}

function builtInOf(state: LooksState): Look | undefined {
  return state.active === null ? undefined : BUILT_INS.get(state.active)
}

/** Edits with one built-in's entry replaced; an empty one is removed. */
function withEntry(edits: LookEdits = {}, id: string, entry: Values): LookEdits {
  const others: Record<string, Values> = { ...edits }
  delete others[id]
  return Object.keys(entry).length === 0 ? others : { ...others, [id]: entry }
}

/** Every look as it's shown (with its changes, pins written in): what playlists use. */
export function shownLooks(state: LooksState): readonly Look[] {
  return allLooks(state).map((look) => shownLook(look, state))
}
