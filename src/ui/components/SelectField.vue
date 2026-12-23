<script setup lang="ts" generic="V extends string">
import { computed } from 'vue'
import {
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectLabel,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from 'reka-ui'

import AppIcon from './AppIcon.vue'

/**
 * A drop-down select (Reka Select) in the glass style. An option with a `group` starts a
 * labelled group there when its group differs from the option before.
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  readonly modelValue: V
  readonly options: readonly {
    readonly value: V
    readonly label: string
    readonly group?: string
    /** A short line under the option in the list (not in the closed select). */
    readonly hint?: string
  }[]
  readonly label: string
  readonly disabled?: boolean
  /**
   * Words after the chosen option in the closed select, each " · word" in the warning colour
   * (milestone 11.6: "Study · customised · modified").
   */
  readonly suffix?: readonly string[]
  /**
   * More about the chosen option, after " · " in a quieter colour, or the warning colour
   * (milestone 11 Phase 3b: "Auto · Balanced on this device", "Auto · Lite for now").
   */
  readonly detail?: { readonly text: string; readonly warning: boolean }
}>()
/**
 * The chosen option's label, rendered here rather than left to Reka, which keeps the text it
 * saw when the value was chosen: a renamed option (a look) would show its old name.
 */
const selectedLabel = computed(
  () => props.options.find((option) => option.value === props.modelValue)?.label ?? '',
)
const emit = defineEmits<{ 'update:modelValue': [value: V] }>()

function update(value: unknown): void {
  if (typeof value === 'string') emit('update:modelValue', value as V)
}
</script>

<template>
  <SelectRoot :model-value="modelValue" :disabled="disabled" @update:model-value="update">
    <SelectTrigger class="select-trigger" :aria-label="label" v-bind="$attrs">
      <SelectValue
        >{{ selectedLabel
        }}<span
          v-if="detail !== undefined"
          class="select-detail"
          :class="{ warning: detail.warning }"
          data-testid="select-detail"
          >· <span class="select-detail-text">{{ detail.text }}</span></span
        ><span v-for="word in suffix ?? []" :key="word" class="select-suffix">
          · <span class="select-suffix-word">{{ word }}</span></span
        ></SelectValue
      >
      <AppIcon name="chevronDown" :size="18" />
    </SelectTrigger>
    <SelectPortal>
      <SelectContent
        class="select-content glass pm-animated"
        position="popper"
        :side-offset="6"
        :collision-padding="12"
      >
        <SelectViewport class="select-viewport">
          <template v-for="(option, i) in options" :key="option.value">
            <SelectLabel
              v-if="option.group !== undefined && option.group !== options[i - 1]?.group"
              class="select-group section-caps"
            >
              {{ option.group }}
            </SelectLabel>
            <SelectItem :value="option.value" class="select-item">
              <span v-if="option.hint !== undefined" class="select-item-two">
                <SelectItemText>{{ option.label }}</SelectItemText>
                <span class="select-hint">{{ option.hint }}</span>
              </span>
              <SelectItemText v-else>{{ option.label }}</SelectItemText>
              <SelectItemIndicator class="select-check">
                <AppIcon name="check" :size="16" />
              </SelectItemIndicator>
            </SelectItem>
          </template>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>

<style>
.select-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-width: 120px;
  min-height: max(38px, var(--target-min));
  padding: 0 10px 0 12px;
  border: 1px solid var(--border-field);
  border-radius: 10px;
  background: var(--field);
  color: var(--text-strong);
  font-size: var(--text-md);
  cursor: pointer;
}

/* Inline in a row (hands): the reference's 34 px select. */
.select-trigger.compact {
  min-width: 100px;
  min-height: max(34px, var(--target-min));
  padding: 0 8px 0 10px;
  border-radius: 9px;
  font-size: var(--text-sm);
}

.select-trigger:hover {
  background: var(--field-hover);
}

/* "· customised", "· modified" after the chosen look or stage (milestone 11.6). */
.select-suffix {
  color: var(--text-2);
  white-space: nowrap;
}

.select-suffix-word {
  color: var(--warning);
}

/* "Auto · Balanced on this device" (milestone 11 Phase 3b). */
.select-detail {
  margin-left: 4px;
  color: var(--text-2);
  white-space: nowrap;
}

.select-detail.warning .select-detail-text {
  color: var(--warning);
}

.select-content {
  z-index: 70;
  min-width: var(--reka-select-trigger-width);
  max-height: var(--reka-select-content-available-height);
  border-radius: var(--radius-md);
  --glass-alpha: 0.94;
}

.select-viewport {
  padding: var(--space-1);
}

.select-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: max(38px, var(--target-min));
  padding: 0 var(--space-3);
  border-radius: 8px;
  color: var(--text-1);
  font-size: var(--text-sm);
  outline: none;
  cursor: pointer;
  user-select: none;
}

/* An option with a hint: its name, and a short line under it (the quality levels). */
.select-item-two {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 0;
}

.select-hint {
  color: var(--text-3);
  font-size: var(--text-xs);
}

.select-item[data-highlighted] {
  background: var(--selection);
}

.select-group {
  padding: var(--space-3) var(--space-3) var(--space-1);
  color: var(--text-2);
}

.select-check {
  color: var(--primary);
}
</style>
