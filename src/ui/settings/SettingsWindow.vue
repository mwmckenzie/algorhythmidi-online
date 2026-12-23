<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

import type { NoteColourSetId } from '@/core/settings/NoteColourSetId'
import type { SettingsTabId } from '@/core/settings/SettingHome'
import { SETTINGS_LAYOUT } from '@/core/settings/SETTINGS_LAYOUT'

import AppButton from '../components/AppButton.vue'
import AppPage from '../components/AppPage.vue'
import TabbedWindow from '../components/TabbedWindow.vue'
import { pageListCommand } from '../input/pageListCommand'
import { useWindowKeys } from '../input/useWindowKeys'
import { useSettingsStore } from '../stores/settingsStore'
import { useToastStore } from '../stores/toastStore'
import { useUiStateStore } from '../stores/uiStateStore'
import ColourSetEditor from '../colours/ColourSetEditor.vue'
import AboutTab from './AboutTab.vue'
import AppearanceTab from './AppearanceTab.vue'
import AudioTab from './AudioTab.vue'
import LibraryDataTab from './LibraryDataTab.vue'
import ShortcutsTab from './ShortcutsTab.vue'
import { useResetWithUndo } from './useResetWithUndo'

/**
 * Settings (decision 50): everything that isn't on the playfield, on a full page that replaces
 * the playfield (milestone 11 Phase 1d, design rule 1).
 */
const emit = defineEmits<{ openPlayfield: [] }>()
const open = defineModel<boolean>('open', { required: true })

const settings = useSettingsStore()
const resetWithUndo = useResetWithUndo()
const toasts = useToastStore()

type TabId = SettingsTabId | 'shortcuts' | 'about'
const active = ref<TabId>('audio')
const ui = useUiStateStore()

/** The colour set being edited: the editor takes the place of the Appearance tab (10.6). */
const colourSet = ref<NoteColourSetId | null>(null)
watch([open, active], () => (colourSet.value = null))

/** Opened for a tab, which then shows on a phone even if it was the last one open. */
const openedForTab = ref(false)
// Opened for a particular tab (the cheat sheet's "Change shortcuts…"): show it once.
watch(
  () => [open.value, ui.settingsTabRequest] as const,
  ([isOpen, tab]) => {
    if (!isOpen) openedForTab.value = false
    if (!isOpen || tab === null) return
    openedForTab.value = true
    active.value = tab as TabId
    ui.settingsTabRequest = null
    const section = ui.settingsSectionRequest
    ui.settingsSectionRequest = null
    if (section !== null) {
      void nextTick(() =>
        document
          .querySelector(`[data-testid="section-${section}"]`)
          ?.scrollIntoView({ block: 'start' }),
      )
    }
    const set = ui.colourSetRequest
    ui.colourSetRequest = null
    // After the tab and window changes above, which leave the editor.
    if (set !== null) void nextTick(() => (colourSet.value = set))
  },
  { immediate: true },
)

const settingTabs = new Set<string>(SETTINGS_LAYOUT.tabs.map((t) => t.id))
const isSettingsTab = (id: string): id is SettingsTabId => settingTabs.has(id)

/** Commands whose keys differ from the default (decision 88). */
const shortcutsChanged = computed(() => Object.keys(settings.shortcuts).length)

/** Reset all shortcuts at once, with Undo (decision 51). */
function resetShortcuts(): void {
  if (shortcutsChanged.value === 0) return
  const previous = settings.editShortcuts({ type: 'resetAll' })
  toasts.showUndo('Shortcuts reset to defaults', () => settings.restoreShortcuts(previous))
}

/** A phone's list of tabs says what's in each (board phone-settings). */
const HINTS: Record<string, string> = {
  audio: 'Volume, sound, metronome',
  appearance: 'Colours, motion, player controls',
  shortcuts: 'When a keyboard is connected',
  library: 'Hand detection, backup, storage',
  about: 'Version, credits, licences',
}
const tabs = computed(() => {
  const settingsTabs = SETTINGS_LAYOUT.tabs.map((t) => ({
    value: t.id,
    title: t.title,
    changed: settings.changedCount({ kind: 'tab', id: t.id }) > 0,
  }))
  return [
    ...settingsTabs.filter((t) => t.value !== 'library'),
    { value: 'shortcuts', title: 'Shortcuts', changed: shortcutsChanged.value > 0 },
    ...settingsTabs.filter((t) => t.value === 'library'),
    { value: 'about', title: 'About' },
  ].map((t) => ({ ...t, hint: HINTS[t.value] }))
})
/** Next / Previous tab (decision 90) step through the tabs and wrap around. */
function onKeyDown(event: KeyboardEvent): void {
  const command = pageListCommand(
    event,
    settings.bindings,
    document.querySelector<HTMLElement>('[data-testid="settings-window"]'),
  )
  if (command !== 'nextTab' && command !== 'previousTab') return
  event.preventDefault()
  const list = tabs.value
  const index = list.findIndex((t) => t.value === active.value)
  const step = command === 'nextTab' ? 1 : -1
  const next = list[(index + step + list.length) % list.length]
  if (next !== undefined) active.value = next.value as TabId
}
useWindowKeys(() => open.value, onKeyDown)

const activeTitle = computed(() => tabs.value.find((t) => t.value === active.value)?.title ?? '')
const changed = computed(() =>
  isSettingsTab(active.value) ? settings.changedCount({ kind: 'tab', id: active.value }) : 0,
)
</script>

<template>
  <AppPage v-model:open="open" title="Settings" data-testid="settings-window">
    <TabbedWindow
      v-model="active"
      title="Settings"
      :heading="activeTitle"
      :tabs="tabs"
      :width="colourSet === null ? '980px' : undefined"
      close-label="Close settings"
      close-testid="close-settings"
      :start-on-tab="openedForTab"
      @close="open = false"
    >
      <template #audio><AudioTab /></template>
      <template #appearance>
        <ColourSetEditor v-if="colourSet !== null" v-model="colourSet" @back="colourSet = null" />
        <AppearanceTab v-else @edit-colours="colourSet = $event" />
      </template>
      <template #shortcuts><ShortcutsTab /></template>
      <template #library><LibraryDataTab /></template>
      <template #about><AboutTab /></template>
      <template #nav-footer>
        <p class="nav-note">Camera, keyboard and note looks live in the playfield panel.</p>
        <AppButton size="sm" data-testid="open-playfield" @click="emit('openPlayfield')">
          Open playfield panel
        </AppButton>
      </template>
      <template v-if="isSettingsTab(active) || active === 'shortcuts'" #footer>
        <footer v-if="isSettingsTab(active)" class="foot">
          <span class="count" data-testid="changed-count">
            {{ changed }} {{ changed === 1 ? 'setting' : 'settings' }} changed from default
          </span>
          <AppButton
            icon="reset"
            :data-testid="`reset-tab-${active}`"
            @click="resetWithUndo({ kind: 'tab', id: active }, `${activeTitle} settings`)"
          >
            Reset all {{ activeTitle }} settings
          </AppButton>
        </footer>
        <footer v-else-if="active === 'shortcuts'" class="foot">
          <span class="count" data-testid="changed-count">
            {{ shortcutsChanged }} {{ shortcutsChanged === 1 ? 'shortcut' : 'shortcuts' }} changed
            from default
          </span>
          <AppButton icon="reset" data-testid="reset-tab-shortcuts" @click="resetShortcuts">
            Reset all shortcuts
          </AppButton>
        </footer>
      </template>
    </TabbedWindow>
  </AppPage>
</template>

<style scoped>
.nav-note {
  margin: 0 0 var(--space-3);
  color: var(--text-3);
  font-size: var(--text-sm);
}

.foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: 12px 30px;
}

.count {
  color: var(--text-4);
  font-size: var(--text-sm);
}

.nav-caps {
  margin: 8px 0 4px;
}

.profile-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: 8px 0 12px;
  border-bottom: 1px solid var(--divider);
}

.profile-names {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.profile-name {
  font-size: var(--text-lg);
}

.profile-count {
  color: var(--text-3);
  font-size: var(--text-sm);
}

.menu {
  display: flex;
  flex-direction: column;
  padding: var(--space-1);
}

.menu button {
  min-height: var(--target-min);
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--text-1);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.menu .danger {
  color: var(--danger, #ff8a8a);
}

.menu button:disabled {
  color: var(--text-4);
  cursor: default;
}
</style>
