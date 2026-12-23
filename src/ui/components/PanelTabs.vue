<script setup lang="ts" generic="V extends string">
import { nextTick, useTemplateRef } from 'vue'

/**
 * Text tabs with an accent underline under the current one, as the pages' tabs (milestone 11
 * Phase 1e) at a panel's size (milestone 11.6, the playfield panel's Stage, Look and Device).
 * A tablist: the arrows move between tabs and choose, Home/End the first and last. On the player
 * ←/→ are the song's (brief decision 80), so ↑/↓ do it too.
 */
const props = defineProps<{
  readonly tabs: readonly { readonly id: V; readonly title: string }[]
  readonly label: string
  /** Each tab's test id is `${testidPrefix}-${id}`. */
  readonly testidPrefix: string
}>()
const current = defineModel<V>({ required: true })
const list = useTemplateRef<HTMLElement>('list')

async function step(event: KeyboardEvent): Promise<void> {
  const index = props.tabs.findIndex((t) => t.id === current.value)
  const last = props.tabs.length - 1
  const next =
    event.key === 'ArrowRight' || event.key === 'ArrowDown'
      ? (index + 1) % props.tabs.length
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
        ? (index + last) % props.tabs.length
        : event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? last
            : null
  const tab = next === null ? undefined : props.tabs[next]
  if (tab === undefined) return
  event.preventDefault()
  current.value = tab.id
  await nextTick()
  list.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
}
</script>

<template>
  <div ref="list" class="panel-tabs" role="tablist" :aria-label="label" @keydown="step">
    <button
      v-for="tab in tabs"
      :key="tab.id"
      type="button"
      role="tab"
      class="panel-tab"
      :class="{ active: tab.id === current }"
      :aria-selected="tab.id === current"
      :tabindex="tab.id === current ? 0 : -1"
      :data-testid="`${testidPrefix}-${tab.id}`"
      @click="current = tab.id"
    >
      {{ tab.title }}
    </button>
  </div>
</template>

<style scoped>
.panel-tabs {
  display: flex;
  flex-shrink: 0;
  gap: 22px;
  padding: 10px 30px 0;
  border-bottom: 1px solid var(--divider);
}

.panel-tab {
  position: relative;
  /* A touch target tall on phones (milestone 13), the text still on the underline. */
  min-height: var(--target-min);
  min-width: var(--target-min);
  padding: 0 0 10px;
  border: 0;
  background: none;
  color: var(--text-3);
  font: inherit;
  font-size: var(--text-lg);
  cursor: pointer;
  transition: color var(--dur-fast);
}

.panel-tab:hover {
  color: var(--text-1);
}

.panel-tab.active {
  color: var(--text-strong);
}

/* The accent underline, over the divider, without moving the text. */
.panel-tab.active::after {
  position: absolute;
  right: 0;
  bottom: -1px;
  left: 0;
  height: 2px;
  border-radius: 1px;
  background: var(--primary);
  content: '';
}

.panel-tab:focus-visible {
  border-radius: 4px;
  outline: none;
  box-shadow: var(--focus-ring-field);
}
</style>
