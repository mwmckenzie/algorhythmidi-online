<script setup lang="ts">
import { computed } from 'vue'

import type { SettingGroup } from '@/core/settings/SettingGroup'

import { useResetWithUndo } from '../settings/useResetWithUndo'
import { useSettingsStore } from '../stores/settingsStore'
import ResetButton from './ResetButton.vue'

/**
 * An uppercase heading with its group's reset icon (milestone 11.6, the playfield panel: CAMERA,
 * DETAIL, BLOOM…): the icon is primary while something in the group differs from its default,
 * and resets the group with Undo (decision 51).
 */
const props = defineProps<{
  readonly title: string
  readonly group: SettingGroup
  readonly testid: string
  /** The reset's name when it isn't "Reset ⟨title⟩ to default", e.g. the keyboard's. */
  readonly resetLabel?: string
}>()
const settings = useSettingsStore()
const resetWithUndo = useResetWithUndo()
const changed = computed(() => settings.changedCount(props.group) > 0)
</script>

<template>
  <div class="group-heading">
    <h3 class="section-caps">{{ title }}</h3>
    <ResetButton
      :changed="changed"
      :setting-label="title.toLowerCase()"
      :data-testid="`${testid}-reset`"
      :aria-label="resetLabel"
      @reset="resetWithUndo(group, title.charAt(0) + title.slice(1).toLowerCase())"
    />
  </div>
</template>

<style scoped>
.group-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: 14px 0 2px;
}
</style>
