<script setup lang="ts">
import { computed } from 'vue'

import { BUILT_IN_COLOUR_SETS } from '@/core/color/BUILT_IN_COLOUR_SETS'
import { linkedLookKeys } from '@/core/looks/linkedLookKeys'
import { formatSettingValue } from '@/core/settings/formatSettingValue'
import type { SettingKey } from '@/core/settings/SettingKey'
import { settingDefinition } from '@/core/settings/settingValues'

import AppIcon from '../components/AppIcon.vue'
import { useSettingsStore } from '../stores/settingsStore'
import { useToastStore } from '../stores/toastStore'
import { useUiStateStore } from '../stores/uiStateStore'

/**
 * "Pinned for all looks" (fix(m9), brief decision 135): first in the Look tab, one row per
 * pinned setting — its name (which opens its section), its value and × to unpin. Settings
 * pinned along with another (a Custom colour's colour) aren't listed apart. Hidden while
 * nothing is pinned.
 */
const settings = useSettingsStore()
const toasts = useToastStore()
const ui = useUiStateStore()

const rows = computed(() => {
  const pinned = Object.keys(settings.pins) as SettingKey[]
  const along = new Set(
    pinned.flatMap((key) => linkedLookKeys(key, settings.settings).filter((k) => k !== key)),
  )
  return pinned
    .filter((key) => !along.has(key))
    .map((key) => ({ key, label: settingDefinition(key).label, value: shown(key) }))
})

/** A pinned value as the row shows it. */
function shown(key: SettingKey): string {
  const def = settingDefinition(key)
  const value = settings.get(key)
  switch (def.kind) {
    case 'number':
      return formatSettingValue(def, value as number)
    case 'boolean':
      return value === true ? 'On' : 'Off'
    case 'choice':
      return def.options.find((o) => o.value === value)?.label ?? String(value)
    case 'colourSet':
      return (
        BUILT_IN_COLOUR_SETS.find((set) => set.id === value)?.name ??
        settings.noteColourSets.custom.find((set) => set.id === value)?.name ??
        ''
      )
    default:
      return String(value).toUpperCase()
  }
}

/** Opens the setting's section, so it can be changed (in every look). */
function open(key: SettingKey): void {
  const home = settingDefinition(key).home
  if (home.area === 'sidebar') ui.sidebarSection = home.section
}

function unpin(key: SettingKey, label: string): void {
  const removed = settings.unpin(key)
  toasts.showUndo(`${label} unpinned: each look has its own again`, () => settings.addPins(removed))
}
</script>

<template>
  <section
    v-if="rows.length > 0"
    class="pinned"
    aria-label="Pinned for all looks"
    data-testid="look-pins"
  >
    <h3 class="section-caps">Pinned for all looks</h3>
    <ul role="list">
      <li
        v-for="row in rows"
        :key="row.key"
        class="pin"
        :data-testid="`look-pin-${row.key.replace('.', '-')}`"
      >
        <AppIcon name="layers" :size="16" class="mark" />
        <button type="button" class="name" @click="open(row.key)">{{ row.label }}</button>
        <span class="value" data-testid="look-pin-value">{{ row.value }}</span>
        <button
          type="button"
          class="row-icon unpin"
          :aria-label="`Unpin ${row.label}`"
          data-testid="look-pin-remove"
          @click="unpin(row.key, row.label)"
        >
          <AppIcon name="close" :size="16" />
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.pinned {
  margin-bottom: 8px;
  padding: 12px 30px 10px;
  border-bottom: 1px solid var(--border);
}

ul {
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.pin {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 36px;
}

.mark {
  flex: none;
  color: var(--primary);
}

.name {
  flex: 1;
  min-width: 0;
  padding: 0;
  overflow: hidden;
  border: 0;
  background: none;
  color: var(--text-1);
  font: inherit;
  font-size: var(--text-md);
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}

.value {
  color: var(--text-2);
  font-size: var(--text-md);
  white-space: nowrap;
}

.unpin {
  opacity: 0.7;
}
</style>
