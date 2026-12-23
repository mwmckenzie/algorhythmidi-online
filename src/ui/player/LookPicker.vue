<script setup lang="ts">
import { computed, ref } from 'vue'

import { DEFAULT_LOOK_ID } from '@/core/looks/DEFAULT_LOOK_ID'
import { isEdited, shownLook } from '@/core/looks/lookEditing'
import type { Look } from '@/core/looks/Look'
import { lookFileName } from '@/core/looks/lookFileName'
import {
  allLooks,
  captureLook,
  lookValue,
  nextLookName,
  sameSettingValue,
} from '@/core/looks/lookValues'
import type { SettingKey } from '@/core/settings/SettingKey'
import { toLookFile } from '@/core/looks/toLookFile'
import { withSavedColours } from '@/core/looks/withSavedColours'

import AppButton from '../components/AppButton.vue'
import { useFormFactor } from '../layout/useFormFactor'
import { useSettingsStore } from '../stores/settingsStore'
import { useToastStore } from '../stores/toastStore'
import SavedPicker from './SavedPicker.vue'
import { useLooks } from './useLooks'

/**
 * Looks (brief decisions 121 and 135, fix(m9)): pick a built-in or saved look — every look
 * setting, never the stage or device cost — with Undo. Changes save as they're made, so there's
 * no Save and nothing to lose; "· edited" says the picked look differs from its original, and
 * Reset to original puts it back (pins stay). Save as new, rename, delete; copy, paste, export
 * and import `.pmlook.json` files, which carry what's on screen.
 */
const settings = useSettingsStore()
const toasts = useToastStore()
const { active, edited, apply, importText, importFile, exportLooks } = useLooks()

const options = computed(() =>
  allLooks(settings.looks).map((look) => ({
    value: look.id,
    // The picked one says "edited" after its name in the field (the suffix), not twice.
    label:
      look.id !== active.value?.id && isEdited(look, settings.looks.edits, settings.deviceClass)
        ? `${look.name} · edited`
        : look.name,
    ...(look.builtIn ? {} : { group: 'My looks' }),
  })),
)
const suffix = computed(() => (edited.value ? ['edited'] : []))
const saved = computed(() => (active.value !== null && !active.value.builtIn ? active.value : null))

const naming = ref<'new' | 'rename' | null>(null)
const name = ref('')
const menuOpen = ref(false)
/** On a phone, Save as new… and Copy look move into ⋯ (board phone-land-playfield). */
const form = useFormFactor()
const inMenu = computed(() => form.value === 'phone-landscape' || form.value === 'phone-portrait')
function fromMenu(run: () => void): void {
  menuOpen.value = false
  run()
}
const picker = ref<InstanceType<typeof SavedPicker> | null>(null)

const now = () => new Date().toISOString()

/** What's on screen as a look, with its colour set's colours as they are now. */
function capture(...args: [id: string, name: string, now?: string, createdAt?: string]): Look {
  return withSavedColours(captureLook(settings.settings, ...args), settings.noteColourSets)
}

function startNaming(mode: 'new' | 'rename'): void {
  menuOpen.value = false
  name.value = mode === 'rename' ? (saved.value?.name ?? '') : nextLookName(settings.looks)
  naming.value = mode
}

/** True when another look (built-in or saved) already has this name. */
function nameTaken(candidate: string, except: string | null): boolean {
  const lower = candidate.toLowerCase()
  return allLooks(settings.looks).some(
    (look) => look.id !== except && look.name.toLowerCase() === lower,
  )
}

function submitName(trimmed: string): void {
  if (trimmed === '') return
  const renaming = naming.value === 'rename' ? saved.value : null
  if (nameTaken(trimmed, renaming?.id ?? null)) {
    toasts.show(`There's already a look called "${trimmed}"`, 'error')
    return
  }
  if (renaming !== null) {
    const renamed: Look = { ...renaming, name: trimmed, updatedAt: now() }
    const before = settings.looks
    settings.setLooks({
      ...before,
      saved: before.saved.map((l) => (l.id === renaming.id ? renamed : l)),
    })
    toasts.showUndo(`Renamed to "${trimmed}"`, () => settings.setLooks(before))
  } else {
    // What's on screen, pins and all, is the new look and its original.
    const captured = capture(crypto.randomUUID(), trimmed)
    const look: Look = { ...captured, original: captured.values }
    settings.setLooks({
      ...settings.looks,
      active: look.id,
      saved: [...settings.looks.saved, look],
    })
    toasts.show(`Saved look "${trimmed}"`)
  }
  naming.value = null
}

/**
 * True when what's on screen differs from the picked look's shipped or first values: its own
 * changes, or a pin that gives it another value.
 */
function differsFromOriginal(look: Look): boolean {
  if (edited.value) return true
  const pins = settings.looks.pins ?? {}
  return Object.entries(pins).some(
    ([key, value]) =>
      !sameSettingValue(key as SettingKey, value, lookValue(look, key as SettingKey)),
  )
}

/**
 * A look as a file carries what's on screen: its changes, and pinned settings as its own
 * values (the pin itself is never written). A saved look keeps its id and name; a built-in
 * that differs from its shipped values gets a new id and "⟨Name⟩ (edited)", so importing it
 * never clashes with the original.
 */
function fileLook(look: Look): Look {
  const shown = shownLook(look, settings.looks)
  if (!look.builtIn || !differsFromOriginal(look)) return shown
  return { ...shown, id: crypto.randomUUID(), name: `${look.name} (edited)` }
}

async function copy(): Promise<void> {
  if (active.value === null) return
  const look = fileLook(active.value)
  try {
    await navigator.clipboard.writeText(
      JSON.stringify(toLookFile([look], settings.noteColourSets), null, 2),
    )
    toasts.show(`Copied look "${look.name}"`)
  } catch {
    toasts.show("Couldn't copy to the clipboard", 'error')
  }
}

async function paste(): Promise<void> {
  menuOpen.value = false
  let text: string
  try {
    text = await navigator.clipboard.readText()
  } catch {
    toasts.show("Couldn't read the clipboard", 'error')
    return
  }
  if (text.trim() === '') toasts.show('The clipboard has no look', 'error')
  else importText(text)
}

/** Export look: the picked look as it's shown. */
function exportPicked(): void {
  menuOpen.value = false
  if (active.value === null) return
  const look = fileLook(active.value)
  exportLooks([look], lookFileName(look.name))
}

function exportAll(): void {
  menuOpen.value = false
  exportLooks(
    settings.looks.saved.map((look) => shownLook(look, settings.looks)),
    'algorhythmidi-looks.pmlook.json',
  )
}

async function onFiles(files: readonly File[]): Promise<void> {
  for (const file of files) await importFile(file)
}

/** Reset to original: the picked look as it was made; pins stay (with Undo). */
function resetOriginal(): void {
  const look = active.value
  if (look === null || !edited.value) return
  const undo = settings.resetLook(look.id)
  toasts.showUndo(`"${look.name}" reset to original`, undo)
}

/** Deletes the picked saved look; Default is picked instead (a look is always picked). */
function remove(): void {
  menuOpen.value = false
  const look = saved.value
  if (look === null) return
  const before = settings.looks
  settings.showLooks({
    ...before,
    active: DEFAULT_LOOK_ID,
    saved: before.saved.filter((l) => l.id !== look.id),
  })
  toasts.showUndo(`Deleted look "${look.name}"`, () =>
    settings.showLooks({ ...settings.looks, active: before.active, saved: before.saved }),
  )
}
</script>

<template>
  <SavedPicker
    ref="picker"
    v-model:naming="naming"
    v-model:name="name"
    v-model:menu-open="menuOpen"
    label="Look"
    prefix="look"
    :model-value="active?.id ?? ''"
    :options="options"
    :suffix="suffix"
    accept=".pmlook.json,.json,application/json"
    @update:model-value="apply"
    @submit-name="submitName"
    @files="onFiles"
  >
    <template #menu>
      <template v-if="inMenu">
        <li>
          <button
            type="button"
            class="item"
            data-testid="look-save-new"
            @click="fromMenu(() => startNaming('new'))"
          >
            Save as new…
          </button>
        </li>
        <li>
          <button type="button" class="item" data-testid="look-copy" @click="fromMenu(copy)">
            Copy look
          </button>
        </li>
        <li class="divider" role="separator" />
      </template>
      <li v-if="saved !== null">
        <button type="button" class="item" data-testid="look-rename" @click="startNaming('rename')">
          Rename…
        </button>
      </li>
      <li v-if="active !== null">
        <button type="button" class="item" data-testid="look-export" @click="exportPicked">
          Export look
        </button>
      </li>
      <li v-if="settings.looks.saved.length > 0">
        <button type="button" class="item" data-testid="look-export-all" @click="exportAll">
          Export all my looks
        </button>
      </li>
      <li class="divider" role="separator" />
      <li>
        <button type="button" class="item" data-testid="look-import" @click="picker?.chooseFile()">
          Import…
        </button>
      </li>
      <li>
        <button type="button" class="item" data-testid="look-paste" @click="paste">
          Paste look
        </button>
      </li>
      <template v-if="saved !== null">
        <li class="divider" role="separator" />
        <li>
          <button type="button" class="item danger" data-testid="look-delete" @click="remove">
            Delete
          </button>
        </li>
      </template>
    </template>
    <template #left>
      <template v-if="!inMenu">
        <AppButton size="sm" variant="text" data-testid="look-save-new" @click="startNaming('new')">
          Save as new…
        </AppButton>
        <AppButton size="sm" variant="text" data-testid="look-copy" @click="copy">
          Copy look
        </AppButton>
      </template>
    </template>
    <template #right>
      <AppButton
        v-if="edited"
        size="sm"
        variant="text"
        icon="reset"
        data-testid="look-reset-original"
        @click="resetOriginal"
      >
        Reset to original
      </AppButton>
    </template>
  </SavedPicker>
</template>
