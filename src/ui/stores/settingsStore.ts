import { defineStore } from 'pinia'
import { computed, shallowRef, watch } from 'vue'

import { addSet, removeSet } from '@/core/color/colourSetEdits'
import { EMPTY_COLOUR_SETS } from '@/core/color/EMPTY_COLOUR_SETS'
import { freeSetName } from '@/core/color/freeSetName'
import { isCustomSetId } from '@/core/color/isNoteColourSetId'
import type { NoteColourSets } from '@/core/color/NoteColourSets'
import type { SavedColours } from '@/core/color/SavedColours'
import { savedColoursOf } from '@/core/color/savedColoursOf'
import { DEFAULT_LOOK_ID } from '@/core/looks/DEFAULT_LOOK_ID'
import { EMPTY_LOOKS } from '@/core/looks/EMPTY_LOOKS'
import type { Look } from '@/core/looks/Look'
import {
  adoptScreen,
  originalValues,
  pinValues,
  resetToOriginal,
  shownLook,
  unpinKeys,
  withFreeNames,
  withOriginal,
  writeLookValues,
} from '@/core/looks/lookEditing'
import type { LookPins } from '@/core/looks/LookPins'
import { LOOK_KEYS } from '@/core/looks/LOOK_KEYS'
import {
  activeLook,
  captureLook,
  lookSettings,
  lookValue,
  nextLookName,
  sameSettingValue,
} from '@/core/looks/lookValues'
import { linkedLookKeys } from '@/core/looks/linkedLookKeys'
import { EMPTY_STAGES } from '@/core/stages/EMPTY_STAGES'
import { migrateLooksToStages } from '@/core/stages/migrateLooksToStages'
import type { Stage } from '@/core/stages/Stage'
import { STAGE_KEYS } from '@/core/stages/STAGE_KEYS'
import type { StagesState } from '@/core/stages/StagesState'
import type { LooksState } from '@/core/looks/LooksState'
import { withSavedColours } from '@/core/looks/withSavedColours'
import type { CustomSetId } from '@/core/settings/CustomSetId'
import type { NoteColourSetId } from '@/core/settings/NoteColourSetId'
import { autoAsDefaults } from '@/core/quality/autoAsDefaults'
import { defaultSettings } from '@/core/settings/DEFAULT_SETTINGS'
import { QUALITY_LEVELS, type QualityCost } from '@/core/settings/QUALITY_LEVELS'
import type { QualityLevel } from '@/core/settings/QualityLevel'
import type { DeviceClass } from '@/core/settings/DeviceClass'
import { applyShortcutEdit } from '@/core/commands/applyShortcutEdit'
import type { Binding } from '@/core/commands/Binding'
import type { CommandId } from '@/core/commands/CommandId'
import { formatBinding } from '@/core/commands/formatBinding'
import { metaKeyLabel } from '@/core/commands/metaKeyLabel'
import { effectiveBindings } from '@/core/commands/shortcutBindings'
import type { ShortcutEdit } from '@/core/commands/ShortcutEdit'
import type { ShortcutOverrides } from '@/core/commands/ShortcutOverrides'
import {
  loadColourSets,
  loadDeviceClass,
  loadLooks,
  loadStages,
  loadSettings,
  loadShortcuts,
  storedSettings,
} from '@/core/settings/loadSettings'
import type { PlayerSettings } from '@/core/settings/PlayerSettings'
import type { SettingGroup } from '@/core/settings/SettingGroup'
import {
  resetGroup as resetGroupValues,
  restoreValues,
  settingGroupKeys,
  type SettingValues,
} from '@/core/settings/settingGroups'
import type { SettingKey } from '@/core/settings/SettingKey'
import type { SettingValue } from '@/core/settings/SettingValue'
import { isDefaultValue, readSetting, withSetting } from '@/core/settings/settingValues'

import { Looks } from '@/data/Looks'
import { Stages } from '@/data/Stages'

import { appDatabase } from './appDatabase'
import { detectDeviceClass } from './detectDeviceClass'

const STORAGE_KEY = 'algorhythmidi.settings'

/** Under a listening overlay, what stays the user's own: the look's and the stage's keys. */
const OVERLAID = [...LOOK_KEYS, ...STAGE_KEYS]

/** Look settings, for "is this key a look's" (fix(m9)). */
const LOOK_KEY_SET: ReadonlySet<SettingKey> = new Set(LOOK_KEYS)

/** How long a look's database write waits for more changes (a slider being dragged). */
const SAVE_DELAY_MS = 300

/** The picked stage and the saved stages (milestone 11.6). */
interface StagesList extends StagesState {
  readonly saved: readonly Stage[]
}

interface Stored {
  readonly settings: PlayerSettings
  readonly shortcuts: ShortcutOverrides
  /** The picked look, and saved looks not yet moved to the database. */
  readonly looks: LooksState
  readonly deviceClass: DeviceClass
  readonly noteColourSets: NoteColourSets
  /** The picked stage (milestone 11.6); saved stages live in the database. */
  readonly stages: StagesState
}

function read(): Stored {
  const detected = detectDeviceClass()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw === null ? null : JSON.parse(raw)
    const deviceClass = loadDeviceClass(parsed, detected)
    const settings = loadSettings(parsed, deviceClass)
    return {
      settings,
      shortcuts: loadShortcuts(parsed),
      looks:
        parsed === null ? NEW_PLAYER_LOOKS : withLookPicked(loadLooks(parsed), settings, parsed),
      deviceClass,
      noteColourSets: loadColourSets(parsed),
      stages: loadStages(parsed),
    }
  } catch {
    // Unreadable storage (private mode, corrupt JSON): fall back to defaults.
    return {
      settings: defaultSettings(detected),
      shortcuts: {},
      looks: NEW_PLAYER_LOOKS,
      deviceClass: detected,
      noteColourSets: EMPTY_COLOUR_SETS,
      stages: EMPTY_STAGES,
    }
  }
}

/** The settings version from which a look is always picked (fix(m9)). */
const LOOKS_ALWAYS_PICKED = 17

/** A new player starts with the Default look, whose values are the defaults (fix(m9)). */
const NEW_PLAYER_LOOKS: LooksState = { ...EMPTY_LOOKS, active: DEFAULT_LOOK_ID }

/**
 * A look is always picked from fix(m9). A store from before then with none (the list read
 * "Defaults" or "Custom") gets what's on screen as a saved look, "My look", picked, so nothing on
 * screen changes; it waits in localStorage until the database has it, as looks from before
 * milestone 9.1 did. A later store without one (the app never writes that) gets Default, and
 * what's on screen is adopted into it once the looks are read.
 */
function withLookPicked(looks: LooksState, settings: PlayerSettings, raw: unknown): LooksState {
  if (looks.active !== null) return looks
  const version = (raw as { version?: unknown } | null)?.version
  if (typeof version === 'number' && version >= LOOKS_ALWAYS_PICKED) {
    return { ...looks, active: DEFAULT_LOOK_ID }
  }
  const captured = captureLook(settings, crypto.randomUUID(), nextLookName(looks))
  const look: Look = { ...captured, original: captured.values }
  return { ...looks, active: look.id, saved: [...looks.saved, look] }
}

function write(stored: Stored): void {
  try {
    const { settings, shortcuts, looks, deviceClass, noteColourSets, stages } = stored
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        storedSettings(settings, shortcuts, looks, deviceClass, noteColourSets, stages),
      ),
    )
  } catch {
    // Storage full or blocked: settings still apply for this session.
  }
}

/** What physical keys type on this keyboard (Chromium only; null elsewhere: US names). */
/** The platform's name for the Meta key, read once (decision 87). */
const META_LABEL = metaKeyLabel(
  (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform,
)

async function readLayoutMap(): Promise<ReadonlyMap<string, string> | null> {
  const keyboard = (
    navigator as Navigator & {
      keyboard?: { getLayoutMap?: () => Promise<ReadonlyMap<string, string>> }
    }
  ).keyboard
  try {
    return (await keyboard?.getLayoutMap?.()) ?? null
  } catch {
    return null
  }
}

/**
 * App settings, keyboard shortcut overrides and looks, device-wide. Settings, shortcuts and
 * the picked look persist to localStorage (versioned, read before the first frame); saved looks
 * live in the database (milestone 9.1) and arrive a moment after start. The value is immutable plain data: every change replaces it through `set`, which
 * applies the keyboard's cross-setting limits, so the engine can take it without unwrapping
 * proxies.
 */
export const useSettingsStore = defineStore('settings', () => {
  const stored = read()
  const settings = shallowRef<PlayerSettings>(stored.settings)
  const shortcuts = shallowRef<ShortcutOverrides>(stored.shortcuts)
  const looks = shallowRef<LooksState>(stored.looks)
  /** The player's note colour sets (milestone 10.6). */
  const noteColourSets = shallowRef<NoteColourSets>(stored.noteColourSets)
  /** The picked stage and the saved stages (milestone 11.6); saved ones arrive from the database. */
  const stages = shallowRef<StagesList>({ active: stored.stages.active, saved: [] })
  /** Saved looks from localStorage (before milestone 9.1) still waiting to move to the database. */
  let unmoved: readonly Look[] = stored.looks.saved
  /** The device class the defaults are for (brief decision 110); fixed once stored. */
  const deviceClass = stored.deviceClass
  const layoutMap = shallowRef<ReadonlyMap<string, string> | null>(null)
  void readLayoutMap().then((map) => (layoutMap.value = map))

  /**
   * The listening overlay (milestone 9.5): while a playlist plays, `settings` shows its look on
   * top of the user's own; the user's own look values wait here and are what's stored. App
   * settings changed meanwhile (not look keys) are the user's and stay when listening ends.
   */
  const overlayBase = shallowRef<PlayerSettings | null>(null)
  const overlayActive = computed(() => overlayBase.value !== null)

  /**
   * The user's own settings: under an overlay, its look and stage keys from before it (a
   * playlist's look and stage, and changes to either while listening, are temporary).
   */
  function ownSettings(): PlayerSettings {
    const base = overlayBase.value
    if (base === null) return settings.value
    return restoreValues(settings.value, new Map(OVERLAID.map((k) => [k, readSetting(base, k)])))
  }

  /** Shows `next` (the user's settings with a look applied) without storing it. */
  function setOverlay(next: PlayerSettings): void {
    if (overlayBase.value === null) overlayBase.value = settings.value
    settings.value = next
  }

  /** Ends the overlay: the user's own look values come back, exactly as they were. */
  function endOverlay(): void {
    if (overlayBase.value === null) return
    const own = ownSettings()
    overlayBase.value = null
    settings.value = own
  }

  /**
   * A benchmark run's settings (milestone 11): everything, device cost included, is the run's
   * until it ends; what is stored stays the user's.
   */
  const benchBase = shallowRef<PlayerSettings | null>(null)

  function setBench(next: PlayerSettings): void {
    benchBase.value ??= ownSettings()
    overlayBase.value = null
    settings.value = next
  }

  function endBench(): void {
    const base = benchBase.value
    if (base === null) return
    benchBase.value = null
    overlayBase.value = null
    settings.value = base
  }

  function persist(): void {
    write({
      settings: benchBase.value ?? ownSettings(),
      shortcuts: shortcuts.value,
      looks: {
        active: looks.value.active,
        saved: unmoved,
        edits: looks.value.edits ?? {},
        pins: looks.value.pins ?? {},
      },
      deviceClass,
      noteColourSets: noteColourSets.value,
      stages: { active: stages.value.active },
    })
  }
  watch([settings, shortcuts, looks, noteColourSets, stages], persist)

  let repository: Looks | null = null
  const savedLooks = (): Looks => (repository ??= new Looks(appDatabase()))

  let stageRepository: Stages | null = null
  const savedStages = (): Stages => (stageRepository ??= new Stages(appDatabase()))

  /**
   * Moves looks out of localStorage (only once the database has them); once per database, saved
   * looks give up their stages (milestone 11.6, the migration: what's on screen stays); then
   * lists looks and stages.
   */
  async function reloadLooks(): Promise<void> {
    try {
      if (unmoved.length > 0) {
        await savedLooks().adopt(unmoved)
        unmoved = []
        persist()
      }
      await savedStages().adoptFromLooks((all) =>
        migrateLooksToStages(all, ownSettings(), deviceClass, () => crypto.randomUUID()),
      )
      const [saved, savedStageList] = await Promise.all([savedLooks().list(), savedStages().list()])
      looks.value = { ...looks.value, saved }
      stages.value = { ...stages.value, saved: savedStageList }
      // fix(m9): looks from before it get their original; the state takes what's on screen (a
      // change whose write didn't finish, or the upgrade's "keep what's on screen").
      const fixed = withFreeNames(saved.map(withOriginal))
      setLooks(adoptScreen({ ...looks.value, saved: fixed }, ownSettings(), deviceClass))
    } catch (error) {
      // No database (private mode, blocked storage): looks stay as read for this session.
      console.error('Looks could not be loaded', error)
      looks.value = adoptScreen(looks.value, ownSettings(), deviceClass)
    }
  }
  void reloadLooks()

  /** Every command's keys in effect (brief decision 88). */
  const bindings = computed(() => effectiveBindings(shortcuts.value))

  /** Applies one Shortcuts-tab edit; returns the overrides before it, for Undo. */
  function editShortcuts(edit: ShortcutEdit): ShortcutOverrides {
    const { overrides, previous } = applyShortcutEdit(shortcuts.value, edit)
    shortcuts.value = overrides
    return previous
  }

  function restoreShortcuts(overrides: ShortcutOverrides): void {
    shortcuts.value = overrides
  }

  /** How a key is written in this app on this keyboard (decision 87). */
  function keyLabel(binding: Binding): string {
    return formatBinding(binding, layoutMap.value ?? undefined, META_LABEL)
  }

  /** A command's first key as a hint ("B"), or "" when it has none. */
  function shortcutLabel(id: CommandId): string {
    const first = bindings.value.get(id)?.[0]
    return first === undefined ? '' : keyLabel(first)
  }

  /**
   * Auto's level for the details (milestone 11 Phase 3b, set by the quality store): under Auto
   * a detail at that level's value counts as unchanged, and resetting one gives it that value.
   */
  const autoBase = shallowRef<QualityLevel>('high')
  const asSeen = () => autoAsDefaults(settings.value, autoBase.value)
  /** Under Auto, a level detail's own value at Auto's level; else null. */
  function autoDetail(key: SettingKey): unknown {
    const [section, field = ''] = key.split('.')
    const cost = QUALITY_LEVELS[autoBase.value].cost
    if (section !== 'render' || settings.value.render.quality !== 'auto' || !(field in cost)) {
      return null
    }
    return cost[field as keyof QualityCost]
  }

  function get<K extends SettingKey>(key: K): SettingValue<K> {
    return readSetting(settings.value, key)
  }

  function set<K extends SettingKey>(key: K, value: SettingValue<K>): void {
    commit(withSetting(settings.value, key, value))
  }

  /**
   * Puts settings on screen and saves the look settings among them where they belong (fix(m9),
   * autosave): a pinned one into its pin, the others into the picked look. Not while a playlist
   * or the benchmark shows its own look: changes there are temporary.
   */
  function commit(next: PlayerSettings): void {
    const before = settings.value
    settings.value = next
    if (overlayBase.value !== null || benchBase.value !== null) return
    const changed = new Map(
      LOOK_KEYS.filter(
        (key) =>
          JSON.stringify(readSetting(before, key)) !== JSON.stringify(readSetting(next, key)),
      ).map((key) => [key, readSetting(next, key)]),
    )
    if (changed.size === 0) return
    setLooks(writeLookValues(looks.value, changed, deviceClass), { soon: true })
  }

  /**
   * What a setting's reset goes back to: a look setting, the picked look's original value
   * (fix(m9)); any other, its default (Auto's level's for a detail under Auto).
   */
  function resetValue(key: SettingKey): unknown {
    const look = LOOK_KEY_SET.has(key) ? pickedOriginal() : null
    if (look !== null) return lookValue(look, key, deviceClass)
    return autoDetail(key) ?? readSetting(defaultSettings(deviceClass), key)
  }

  /** The picked look as it was made (its original values), or null without one. */
  function pickedOriginal(): Look | null {
    const look = activeLook(looks.value)
    return look === null ? null : { ...look, values: originalValues(look) }
  }

  function isDefault(key: SettingKey): boolean {
    if (LOOK_KEY_SET.has(key) && pickedOriginal() !== null) {
      return sameSettingValue(key, readSetting(settings.value, key), resetValue(key))
    }
    return isDefaultValue(key, readSetting(asSeen(), key), deviceClass)
  }

  function reset(key: SettingKey): void {
    commit(withSetting(settings.value, key, resetValue(key) as never))
  }

  /**
   * Resets a section, tab or the sidebar; returns the replaced values for Undo. Look settings go
   * back to the picked look's original, except pinned ones (a pin always wins; fix(m9)).
   */
  function resetGroup(group: SettingGroup): SettingValues {
    const { settings: reset, previous } = resetGroupValues(settings.value, group, deviceClass)
    let next = reset
    // Under Auto, a reset detail takes Auto's level's value, not High's (the default).
    if (next.render.quality === 'auto') {
      const cost = QUALITY_LEVELS[autoBase.value].cost
      const render: Record<string, unknown> = { ...next.render }
      for (const key of Object.keys(cost) as (keyof QualityCost)[]) {
        if (previous.has(`render.${key}` as SettingKey)) render[key] = cost[key]
      }
      next = { ...next, render: render as PlayerSettings['render'] }
    }
    const pins = looks.value.pins ?? {}
    const lookKeys = [...previous.keys()].filter((key) => LOOK_KEY_SET.has(key))
    next = restoreValues(
      next,
      new Map(
        lookKeys.map((key) => [key, key in pins ? previous.get(key) : resetValue(key)] as const),
      ),
    )
    commit(next)
    return previous
  }

  function restore(values: SettingValues): void {
    commit(restoreValues(settings.value, values))
  }

  function changedCount(group: SettingGroup): number {
    const pins = looks.value.pins ?? {}
    const changed = settingGroupKeys(group).filter((key) => !(key in pins) && !isDefault(key))
    return changed.length + changedSets(group)
  }

  /** Built-in colour sets changed by the player count in Appearance and its section. */
  function changedSets(group: SettingGroup): number {
    return resetsColourSets(group) ? Object.keys(noteColourSets.value.overrides).length : 0
  }

  /** Whether a group's reset also clears the changes to built-in colour sets. */
  function resetsColourSets(group: SettingGroup): boolean {
    return (
      (group.kind === 'tab' && group.id === 'appearance') ||
      (group.kind === 'section' && group.id === 'noteColours')
    )
  }

  function setColourSets(next: NoteColourSets): void {
    noteColourSets.value = next
  }

  /** Puts values on screen and, under a listening overlay, in the user's own settings too. */
  function restoreEverywhere(change: (notes: PlayerSettings['notes']) => SettingValues): void {
    const base = overlayBase.value
    if (base !== null) overlayBase.value = restoreValues(base, change(base.notes))
    commit(restoreValues(settings.value, change(settings.value.notes)))
  }

  /** Picks the set the playfield uses, with the copy its look carries. */
  function chooseColourSet(id: NoteColourSetId): void {
    const { paletteSaved } = settings.value.notes
    const saved = savedColoursOf(noteColourSets.value, id, paletteSaved)
    commit(
      restoreValues(
        settings.value,
        new Map<SettingKey, unknown>([
          ['notes.palette', id],
          ['notes.paletteSaved', saved],
        ]),
      ),
    )
  }

  /**
   * Deletes a custom set. Looks using it first take its colours as they are now (the set may have
   * changed since they were saved), so nothing changes colour.
   */
  function deleteColourSet(id: CustomSetId): void {
    const sets = noteColourSets.value
    restoreEverywhere((notes) =>
      notes.palette === id
        ? new Map([['notes.paletteSaved', savedColoursOf(sets, id, notes.paletteSaved)]])
        : new Map(),
    )
    setLooks({
      ...looks.value,
      saved: looks.value.saved.map((look) =>
        look.values['notes.palette'] === id ? withSavedColours(look, sets) : look,
      ),
    })
    noteColourSets.value = removeSet(sets, id)
  }

  /**
   * "Save as a set": the missing set on screen becomes a custom set again, under its own id so
   * every look that used it follows. If another saved look has other colours under that id, only
   * this look moves, to a new id.
   */
  function saveMissingSet(): void {
    const { palette, paletteSaved } = settings.value.notes
    if (!isCustomSetId(palette) || paletteSaved === null) return
    const sets = noteColourSets.value
    if (sets.custom.some((set) => set.id === palette)) return
    const { active } = looks.value
    const hexes = paletteSaved.colours.join()
    const copyOf = (look: Look) =>
      (look.values['notes.paletteSaved'] as SavedColours | null | undefined)?.colours.join()
    const uses = (look: Look) => look.values['notes.palette'] === palette
    const clash = looks.value.saved.some((look) => uses(look) && copyOf(look) !== hexes)
    const id: CustomSetId = clash ? `custom-${crypto.randomUUID()}` : palette
    noteColourSets.value = addSet(sets, {
      id,
      name: freeSetName(sets, paletteSaved.name),
      colours: paletteSaved.colours,
    })
    if (!clash) return
    restoreEverywhere((notes) =>
      notes.palette === palette && notes.paletteSaved?.colours.join() === hexes
        ? new Map([['notes.palette', id]])
        : new Map(),
    )
    setLooks({
      ...looks.value,
      saved: looks.value.saved.map((look) =>
        look.id === active && uses(look) && copyOf(look) === hexes
          ? { ...look, values: { ...look.values, 'notes.palette': id } }
          : look,
      ),
    })
  }

  /** Replaces settings wholesale (e.g. applying a look); the caller keeps what Undo needs. */
  function replace(next: PlayerSettings): void {
    settings.value = next
  }

  /** Saved looks waiting for their database write (autosave, fix(m9)), by id. */
  const pendingLooks = new Map<string, Look>()
  let pendingTimer: ReturnType<typeof setTimeout> | null = null

  function flushLooks(): void {
    if (pendingTimer !== null) clearTimeout(pendingTimer)
    pendingTimer = null
    const looksToWrite = [...pendingLooks.values()]
    pendingLooks.clear()
    for (const look of looksToWrite) {
      savedLooks()
        .put(look)
        .catch((error: unknown) => console.error('Look not saved', error))
    }
  }
  // Closing the tab mid-drag still writes; and a reload adopts what's on screen anyway.
  addEventListener('pagehide', flushLooks)

  /**
   * Replaces the looks state (pick, save, rename, delete, import, autosave, and Undo of each);
   * saved looks that changed are written to the database and removed ones deleted. A pick of a
   * look still being written waits for its write (fix(m9.1)): the pick is stored in localStorage
   * at once, so a reload before the database had the look left the pick pointing at nothing.
   * `soon` (autosave): the writes wait until changes stop for a moment.
   */
  function setLooks(next: LooksState, options: { readonly soon?: boolean } = {}): void {
    const before = new Map(looks.value.saved.map((look) => [look.id, look]))
    const after = new Set(next.saved.map((look) => look.id))
    const changed = next.saved.filter((look) => before.get(look.id) !== look)
    const removed = [...before.keys()].filter((id) => !after.has(id))
    for (const id of [...changed.map((look) => look.id), ...removed]) pendingLooks.delete(id)
    if (options.soon === true) {
      for (const look of changed) pendingLooks.set(look.id, look)
      if (pendingTimer !== null) clearTimeout(pendingTimer)
      pendingTimer = setTimeout(flushLooks, SAVE_DELAY_MS)
      looks.value = next
      void Promise.all(removed.map((id) => savedLooks().delete(id))).catch((error: unknown) =>
        console.error('Looks not saved', error),
      )
      return
    }
    const writes = [
      ...changed.map((look) => savedLooks().put(look)),
      ...removed.map((id) => savedLooks().delete(id)),
    ]
    const held = changed.some((look) => look.id === next.active && !before.has(look.id))
    const waiting = looks.value.active
    looks.value = held ? { ...next, active: waiting } : next
    void Promise.all(writes)
      .then(() => {
        // Unless something else was picked meanwhile.
        if (held && looks.value.active === waiting) {
          looks.value = { ...looks.value, active: next.active }
        }
      })
      .catch((error: unknown) => console.error('Looks not saved', error))
  }

  /** The screen a looks state gives: its picked look, with its changes, under the pins. */
  function screenOf(state: LooksState): PlayerSettings {
    const look = activeLook(state)
    if (look === null) return settings.value
    return lookSettings(settings.value, shownLook(look, state), deviceClass)
  }

  /** Replaces the looks state and shows it (a pick, a reset, an unpin, and Undo of each). */
  function showLooks(next: LooksState): void {
    setLooks(next)
    settings.value = screenOf(next)
  }

  /** Picks a look; returns what Undo needs (the look picked before). */
  function pickLook(id: string): string | null {
    const before = looks.value.active
    showLooks({ ...looks.value, active: id })
    return before
  }

  /**
   * Reset to original (fix(m9)): the look as it was made, pins kept; returns Undo, which puts the
   * look's changes back as they were (nothing else).
   */
  function resetLook(id: string): () => void {
    const before = looks.value
    showLooks(resetToOriginal(before, id))
    return () => {
      const now = looks.value
      const look = before.saved.find((l) => l.id === id)
      const edits: Record<string, LooksState['saved'][number]['values']> = { ...now.edits }
      const entry = before.edits?.[id]
      if (entry === undefined) delete edits[id]
      else edits[id] = entry
      showLooks({
        ...now,
        edits,
        saved: now.saved.map((l) => (l.id === id && look !== undefined ? look : l)),
      })
    }
  }

  /** The settings pinned for all looks (fix(m9)). */
  const pins = computed<LookPins>(() => looks.value.pins ?? {})

  /**
   * Pins a setting for all looks at its value on screen, with the settings that go with it (a
   * Custom colour's colour, Note colours' copy of a set); returns the keys pinned, for Undo.
   */
  function pin(key: SettingKey): readonly SettingKey[] {
    const now = settings.value
    const keys = linkedLookKeys(key, now).filter((k) => !(k in pins.value))
    const values = new Map<SettingKey, unknown>(keys.map((k) => [k, readSetting(now, k)]))
    // A custom set's copy as it is now, so the pin still has its colours if the set goes.
    if (values.has('notes.paletteSaved')) {
      values.set(
        'notes.paletteSaved',
        savedColoursOf(noteColourSets.value, now.notes.palette, now.notes.paletteSaved),
      )
    }
    setLooks(pinValues(looks.value, values))
    return keys
  }

  /**
   * Unpins settings (with those pinned with them): each look's own value shows again. Returns
   * the pins removed, for Undo (`addPins`).
   */
  function unpin(key: SettingKey): LookPins {
    const keys = linkedLookKeys(key, settings.value).filter((k) => k in pins.value)
    const removed = Object.fromEntries(keys.map((k) => [k, pins.value[k]]))
    showLooks(unpinKeys(looks.value, keys))
    return removed
  }

  /** Pins these settings at these values (Undo of an unpin; a backup's pins not pinned here). */
  function addPins(values: LookPins): void {
    const fresh = Object.entries(values).filter(([key]) => !(key in pins.value))
    if (fresh.length === 0) return
    showLooks(pinValues(looks.value, new Map(fresh as [SettingKey, unknown][])))
  }

  /** Undo of a pin: the settings stop being pinned; what's on screen stays the look's own. */
  function unpinKeysOnly(keys: readonly SettingKey[]): void {
    showLooks(unpinKeys(looks.value, keys))
  }

  /**
   * Replaces the stages state (pick, save, rename, delete, import, and Undo of each; milestone
   * 11.6); saved stages that changed are written to the database and removed ones deleted.
   */
  function setStages(next: StagesList): void {
    const before = new Map(stages.value.saved.map((stage) => [stage.id, stage]))
    const after = new Set(next.saved.map((stage) => stage.id))
    const changed = next.saved.filter((stage) => before.get(stage.id) !== stage)
    const writes = [
      ...changed.map((stage) => savedStages().put(stage)),
      ...[...before.keys()].filter((id) => !after.has(id)).map((id) => savedStages().delete(id)),
    ]
    // As setLooks: a pick of a stage still being written waits for its write.
    const held = changed.some((stage) => stage.id === next.active)
    const waiting = stages.value.active
    stages.value = held ? { ...next, active: waiting } : next
    void Promise.all(writes)
      .then(() => {
        if (held && stages.value.active === waiting) {
          stages.value = { ...stages.value, active: next.active }
        }
      })
      .catch((error: unknown) => console.error('Stages not saved', error))
  }

  /** A detached copy for the (non-reactive) engine. */
  function snapshot(): PlayerSettings {
    return structuredClone(settings.value)
  }

  return {
    settings,
    autoBase,
    shortcuts,
    looks,
    noteColourSets,
    setColourSets,
    resetsColourSets,
    chooseColourSet,
    deleteColourSet,
    saveMissingSet,
    deviceClass,
    bindings,
    get,
    set,
    isDefault,
    reset,
    resetGroup,
    restore,
    changedCount,
    replace,
    setLooks,
    showLooks,
    pickLook,
    resetLook,
    pins,
    pin,
    unpin,
    addPins,
    unpinKeysOnly,
    flushLooks,
    reloadLooks,
    stages,
    setStages,
    snapshot,
    overlayActive,
    ownSettings,
    setOverlay,
    endOverlay,
    setBench,
    endBench,
    editShortcuts,
    restoreShortcuts,
    keyLabel,
    shortcutLabel,
  }
})
