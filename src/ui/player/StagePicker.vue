<script setup lang="ts">
import { computed, ref } from 'vue'

import { uniqueLookName } from '@/core/looks/uniqueLookName'
import type { Stage } from '@/core/stages/Stage'
import { stageFileName } from '@/core/stages/stageFileName'
import { captureStage } from '@/core/stages/stageValues'

import AppButton from '../components/AppButton.vue'
import { useSettingsStore } from '../stores/settingsStore'
import { useToastStore } from '../stores/toastStore'
import SavedPicker from './SavedPicker.vue'
import { useStages } from './useStages'

/**
 * Stages (milestone 11.6, brief decision 134): pick a saved stage — the camera, look-ahead and
 * keyboard, the same for every look — with Undo; "· modified" when the screen differs from it
 * (Revert to ⟨Stage⟩ puts it back); save, save as new, rename, duplicate, delete (with Undo);
 * export and import `.pmstage.json` files. With none saved, only Save as new and Import.
 */
const settings = useSettingsStore()
const toasts = useToastStore()
const { active, modified, apply, importFile, exportStages } = useStages()

/** The select's value when no stage is picked. */
const NONE = 'none'
const none = computed(() => settings.stages.saved.length === 0)
const options = computed(() => [
  ...(active.value === null
    ? [{ value: NONE, label: none.value ? 'No stage saved' : 'Current stage' }]
    : []),
  ...settings.stages.saved.map((stage) => ({ value: stage.id, label: stage.name })),
])
const suffix = computed(() => (active.value !== null && modified.value ? ['modified'] : []))

const naming = ref<'new' | 'rename' | null>(null)
const name = ref('')
const menuOpen = ref(false)
const picker = ref<InstanceType<typeof SavedPicker> | null>(null)

const now = () => new Date().toISOString()
const names = () => new Set(settings.stages.saved.map((s) => s.name.toLowerCase()))

function pick(id: string): void {
  if (id !== NONE) apply(id)
}

/** Saves what's on screen over the picked stage. */
function save(): void {
  menuOpen.value = false
  const stage = active.value
  if (stage === null) return
  const before = settings.stages
  const updated = captureStage(settings.settings, stage.id, stage.name, now(), stage.createdAt)
  settings.setStages({
    ...before,
    saved: before.saved.map((s) => (s.id === stage.id ? updated : s)),
  })
  toasts.showUndo(`Saved "${stage.name}"`, () => settings.setStages(before))
}

/** Revert to ⟨Stage⟩: applies the picked stage again (with Undo). */
function revert(): void {
  if (active.value !== null) apply(active.value.id)
}

function startNaming(mode: 'new' | 'rename'): void {
  menuOpen.value = false
  name.value = mode === 'rename' ? (active.value?.name ?? '') : uniqueLookName('My stage', names())
  naming.value = mode
}

function submitName(trimmed: string): void {
  if (trimmed === '') return
  const renaming = naming.value === 'rename' ? active.value : null
  const taken = settings.stages.saved.some(
    (s) => s.id !== renaming?.id && s.name.toLowerCase() === trimmed.toLowerCase(),
  )
  if (taken) {
    toasts.show(`There's already a stage called "${trimmed}"`, 'error')
    return
  }
  const before = settings.stages
  if (renaming !== null) {
    const renamed: Stage = { ...renaming, name: trimmed, updatedAt: now() }
    settings.setStages({
      ...before,
      saved: before.saved.map((s) => (s.id === renaming.id ? renamed : s)),
    })
    toasts.showUndo(`Renamed to "${trimmed}"`, () => settings.setStages(before))
  } else {
    const stage = captureStage(settings.settings, crypto.randomUUID(), trimmed)
    settings.setStages({ active: stage.id, saved: [...before.saved, stage] })
    toasts.show(`Saved stage "${trimmed}"`)
  }
  naming.value = null
}

/** Duplicate: a copy of the picked stage as saved, "⟨Name⟩ (2)", picked. */
function duplicate(): void {
  menuOpen.value = false
  const stage = active.value
  if (stage === null) return
  const copy: Stage = {
    ...stage,
    id: crypto.randomUUID(),
    name: uniqueLookName(stage.name, names()),
    createdAt: now(),
    updatedAt: now(),
  }
  const before = settings.stages
  settings.setStages({ ...before, saved: [...before.saved, copy] })
  toasts.showUndo(`Duplicated as "${copy.name}"`, () => settings.setStages(before))
}

function remove(): void {
  menuOpen.value = false
  const stage = active.value
  if (stage === null) return
  const before = settings.stages
  settings.setStages({ active: null, saved: before.saved.filter((s) => s.id !== stage.id) })
  toasts.showUndo(`Deleted stage "${stage.name}"`, () => settings.setStages(before))
}

function exportPicked(): void {
  menuOpen.value = false
  if (active.value !== null) exportStages([active.value], stageFileName(active.value.name))
}

function exportAll(): void {
  menuOpen.value = false
  exportStages(settings.stages.saved, 'algorhythmidi-stages.pmstage.json')
}

async function onFiles(files: readonly File[]): Promise<void> {
  for (const file of files) await importFile(file)
}
</script>

<template>
  <SavedPicker
    ref="picker"
    v-model:naming="naming"
    v-model:name="name"
    v-model:menu-open="menuOpen"
    label="Stage"
    prefix="stage"
    :model-value="active?.id ?? NONE"
    :options="options"
    :suffix="suffix"
    accept=".pmstage.json,.json,application/json"
    @update:model-value="pick"
    @submit-name="submitName"
    @files="onFiles"
  >
    <template #menu>
      <li>
        <button
          type="button"
          class="item"
          :disabled="active === null || !modified"
          data-testid="stage-save"
          @click="save"
        >
          Save
        </button>
      </li>
      <li>
        <button type="button" class="item" data-testid="stage-save-new" @click="startNaming('new')">
          Save as new…
        </button>
      </li>
      <li>
        <button
          type="button"
          class="item"
          :disabled="active === null"
          data-testid="stage-rename"
          @click="startNaming('rename')"
        >
          Rename…
        </button>
      </li>
      <li>
        <button
          type="button"
          class="item"
          :disabled="active === null"
          data-testid="stage-duplicate"
          @click="duplicate"
        >
          Duplicate
        </button>
      </li>
      <li>
        <button
          type="button"
          class="item danger"
          :disabled="active === null"
          data-testid="stage-delete"
          @click="remove"
        >
          Delete
        </button>
      </li>
      <li class="divider" role="separator" />
      <li>
        <button
          type="button"
          class="item"
          :disabled="active === null"
          data-testid="stage-export"
          @click="exportPicked"
        >
          Export stage
        </button>
      </li>
      <li>
        <button
          type="button"
          class="item"
          :disabled="none"
          data-testid="stage-export-all"
          @click="exportAll"
        >
          Export all stages
        </button>
      </li>
      <li>
        <button type="button" class="item" data-testid="stage-import" @click="picker?.chooseFile()">
          Import…
        </button>
      </li>
    </template>
    <template #left>
      <AppButton
        size="sm"
        variant="text"
        data-testid="stage-save-current"
        @click="startNaming('new')"
      >
        Save current stage…
      </AppButton>
    </template>
    <template #right>
      <AppButton
        v-if="active !== null && modified"
        size="sm"
        variant="text"
        icon="reset"
        data-testid="stage-revert"
        @click="revert"
      >
        Revert to {{ active.name }}
      </AppButton>
    </template>
  </SavedPicker>
</template>
