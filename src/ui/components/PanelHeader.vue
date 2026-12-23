<script setup lang="ts">
import IconButton from './IconButton.vue'

/**
 * A docked panel's header (milestone 11 Phase 1d; shared by Playback options and the playfield
 * panel from milestone 11.6): the title and the round ×, its tooltip to its left over no control.
 */
defineProps<{
  readonly title: string
  readonly closeLabel: string
  readonly closeTestid: string
}>()
defineEmits<{ close: [] }>()
</script>

<template>
  <header class="panel-head">
    <h2 class="panel-title">{{ title }}</h2>
    <IconButton
      icon="close"
      :label="closeLabel"
      variant="filled"
      tooltip-side="left"
      :data-testid="closeTestid"
      @click="$emit('close')"
    />
  </header>
</template>

<style scoped>
.panel-head {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: 18px 22px 10px 30px;
}

.panel-title {
  margin: 0;
  font-size: var(--text-xl);
  font-weight: var(--weight-medium);
}
</style>
