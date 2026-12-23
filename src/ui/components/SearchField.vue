<script setup lang="ts">
import { useTemplateRef } from 'vue'

import AppIcon from './AppIcon.vue'

/**
 * The search box of the picker and library (m6 reference: 40 px, field background, no border at
 * rest, a 1 px primary ring on focus). Attributes such as data-testid go to the input.
 *
 * Focus comes only from a click, a tap or the Search command ("/"), never by itself (brief
 * decision 91). While it has focus the page's lists still get ↑/↓ and Enter (`pageListCommand`).
 * Esc leaves it and keeps the text; the page closes on the next one.
 */
defineOptions({ inheritAttrs: false })
defineProps<{ readonly label: string; readonly placeholder?: string }>()
const model = defineModel<string>({ required: true })
/** Esc left the field: the page may put focus on its list. */
const emit = defineEmits<{ leave: [] }>()
const input = useTemplateRef<HTMLInputElement>('input')

/** The Search command: the cursor in the field, what's there selected, so typing replaces it. */
function focus(): void {
  input.value?.focus()
  input.value?.select()
}

function onEscape(event: KeyboardEvent): void {
  // An input method's own Esc (dropping what's being composed) isn't ours.
  if (event.isComposing) return
  // Also keeps the browser from clearing a search field on Esc.
  event.preventDefault()
  input.value?.blur()
  emit('leave')
}

defineExpose({ focus })
</script>

<template>
  <label class="search-field">
    <AppIcon name="search" :size="16" />
    <span class="visually-hidden">{{ label }}</span>
    <input
      ref="input"
      v-model="model"
      type="search"
      data-list-search
      :placeholder="placeholder ?? 'Search title, composer or tag'"
      v-bind="$attrs"
      @keydown.esc="onEscape"
    />
  </label>
</template>

<style scoped>
.search-field {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 10px;
  min-width: 0;
  height: max(40px, var(--target-min));
  padding: 0 14px;
  border-radius: var(--radius-md);
  background: var(--field);
  color: var(--text-3);
  font-size: var(--text-md);
}

.search-field:focus-within {
  box-shadow: var(--focus-ring-field);
}

input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--text-strong);
  font-size: var(--text-md);
  outline: none;
}

input:focus-visible {
  box-shadow: none;
}

input::placeholder {
  color: var(--text-3);
}
</style>
