<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'

import AppButton from '../components/AppButton.vue'
import AppPopover from '../components/AppPopover.vue'
import IconButton from '../components/IconButton.vue'
import SelectField from '../components/SelectField.vue'

/**
 * The picker row of the playfield panel's Look and Stage tabs (milestone 11.6, shared so the
 * two can't drift apart): a select with its status words, a `⋯` menu (slot `menu`, items with
 * the `item` class), the name form for Save as new and Rename, a hidden file input for Import,
 * and the actions under it (slots `left` and `right`).
 */
const props = defineProps<{
  /** "Look" or "Stage": the select's label. */
  readonly label: string
  /** "look" or "stage": test ids are `${prefix}-select`, `${prefix}-menu`, … */
  readonly prefix: string
  readonly modelValue: string
  readonly options: readonly {
    readonly value: string
    readonly label: string
    readonly group?: string
  }[]
  readonly suffix?: readonly string[]
  /** What the file input takes, e.g. ".pmlook.json,.json,application/json". */
  readonly accept: string
}>()
const emit = defineEmits<{
  'update:modelValue': [id: string]
  submitName: [name: string]
  files: [files: readonly File[]]
}>()
/** The name form: a new one, renaming the picked one, or closed. */
const naming = defineModel<'new' | 'rename' | null>('naming', { default: null })
const name = defineModel<string>('name', { default: '' })
const menuOpen = defineModel<boolean>('menuOpen', { default: false })

const MAX_NAME = 60
const nameInput = useTemplateRef<HTMLInputElement>('nameInput')
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
/** The playfield panel: the menu flips or shifts inside it, never over the highway. */
const pickerEl = useTemplateRef<HTMLElement>('picker')
const panel = ref<Element | null>(null)
onMounted(
  () => (panel.value = pickerEl.value?.closest('[data-testid="playfield-sidebar"]') ?? null),
)

watch(naming, async (mode) => {
  if (mode === null) return
  await nextTick()
  nameInput.value?.select()
})

/** Opens the file picker (Import…). */
function chooseFile(): void {
  menuOpen.value = false
  fileInput.value?.click()
}

function onFiles(event: Event): void {
  const input = event.target as HTMLInputElement
  emit('files', [...(input.files ?? [])])
  input.value = ''
}

defineExpose({ chooseFile })
const lower = props.label.toLowerCase()
</script>

<template>
  <section ref="picker" class="saved-picker" :aria-label="label" :data-testid="`${prefix}-picker`">
    <div class="row">
      <div class="select-wrap">
        <SelectField
          :model-value="modelValue"
          :options="options"
          :label="label"
          :suffix="suffix"
          :data-testid="`${prefix}-select`"
          @update:model-value="emit('update:modelValue', $event)"
        />
      </div>
      <AppPopover
        v-model:open="menuOpen"
        side="bottom"
        align="end"
        :label="`${label} actions`"
        :boundary="panel"
        class="picker-menu-popover"
      >
        <template #trigger>
          <IconButton
            icon="more"
            :label="`More ${lower} actions`"
            variant="outline"
            :data-testid="`${prefix}-menu`"
          />
        </template>
        <ul class="picker-menu" role="list">
          <slot name="menu" />
        </ul>
      </AppPopover>
    </div>
    <input
      ref="fileInput"
      type="file"
      :accept="accept"
      multiple
      hidden
      :data-testid="`${prefix}-file`"
      @change="onFiles"
    />
    <form
      v-if="naming !== null"
      class="name-row"
      :data-testid="`${prefix}-name-form`"
      @submit.prevent="emit('submitName', name.trim().slice(0, MAX_NAME))"
    >
      <input
        ref="nameInput"
        v-model="name"
        class="form-control"
        :maxlength="MAX_NAME"
        :aria-label="naming === 'rename' ? `New ${lower} name` : `${label} name`"
        :data-testid="`${prefix}-name`"
        @keydown.esc.stop.prevent="naming = null"
      />
      <AppButton size="sm" type="submit" :data-testid="`${prefix}-name-save`">
        {{ naming === 'rename' ? 'Rename' : 'Save' }}
      </AppButton>
      <AppButton size="sm" variant="text" type="button" @click="naming = null">Cancel</AppButton>
    </form>
    <div v-else class="actions">
      <span class="side"><slot name="left" /></span>
      <span class="side end"><slot name="right" /></span>
    </div>
  </section>
</template>

<style scoped>
.saved-picker {
  padding: 6px 30px 0;
}

.row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.select-wrap {
  flex: 1;
  min-width: 0;
}

/* The select fills the row, as tall as the ⋯ (the mockup's 44 px fields). */
.select-wrap :deep(.select-trigger) {
  width: 100%;
  min-height: max(44px, var(--target-min));
  border-radius: 12px;
}

/* The ⋯ beside it: a field-shaped square with the field's border, not a round button. */
.row :deep(.icon-button.outline) {
  width: max(44px, var(--target-min));
  height: max(44px, var(--target-min));
  border-color: var(--border-field);
  border-radius: 12px;
}

.actions,
.name-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.actions {
  justify-content: space-between;
}

.side {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
}

.side.end {
  margin-left: auto;
}
</style>

<style>
/* The menu is portalled out of the picker, so it's styled globally. */
.popover.picker-menu-popover {
  width: 220px;
  padding: var(--space-2);
}

.picker-menu {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.picker-menu .item {
  width: 100%;
  min-height: 36px;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--text-1);
  font: inherit;
  font-size: var(--text-sm);
  text-align: left;
  cursor: pointer;
}

.picker-menu .item:hover,
.picker-menu .item:focus-visible {
  background: var(--selection);
  outline: none;
}

.picker-menu .item:disabled {
  color: var(--text-4);
  cursor: default;
}

.picker-menu .item:disabled:hover {
  background: none;
}

.picker-menu .item.danger {
  color: var(--danger);
}

.picker-menu .divider {
  height: 1px;
  margin: var(--space-1) 0;
  background: var(--divider);
}
</style>
