<script setup lang="ts">
import { computed, provide, ref } from 'vue'

import { autoLabel } from '@/core/quality/autoLabel'
import { qualityLine as qualityLineOf } from '@/core/settings/qualityLine'
import type { SettingKey } from '@/core/settings/SettingKey'
import type { SidebarSectionId, SidebarTabId } from '@/core/settings/SettingHome'
import { settingGroupKeys } from '@/core/settings/settingGroups'
import { SETTINGS_LAYOUT } from '@/core/settings/SETTINGS_LAYOUT'
import { settingDefinition } from '@/core/settings/settingValues'

import AppAccordion from '../components/AppAccordion.vue'
import AppButton from '../components/AppButton.vue'
import AppIcon from '../components/AppIcon.vue'
import { useFormFactor } from '../layout/useFormFactor'
import GroupHeading from '../components/GroupHeading.vue'
import PanelHeader from '../components/PanelHeader.vue'
import PanelTabs from '../components/PanelTabs.vue'
import SettingRow from '../components/SettingRow.vue'
import SettingsSection from '../components/SettingsSection.vue'
import { lookPinsKey } from '../components/lookPinsKey'
import { useResetWithUndo } from '../settings/useResetWithUndo'
import { useQualityStore } from '../stores/qualityStore'
import { useSettingsStore } from '../stores/settingsStore'
import { useToastStore } from '../stores/toastStore'
import { useUiStateStore } from '../stores/uiStateStore'
import LookPicker from './LookPicker.vue'
import PinnedList from './PinnedList.vue'
import NoteColoursRow from './NoteColoursRow.vue'
import RenderReadout from './RenderReadout.vue'
import type { RenderStatus } from './RenderStatus'
import StagePicker from './StagePicker.vue'
import { useLooks } from './useLooks'
import { useStages } from './useStages'

/**
 * The playfield panel (decision 50; milestone 11.6, brief decision 134): docked beside the live
 * view, in three tabs — the Stage (camera, look-ahead, keyboard: saved in
 * stages, the same for every look), the Look (saved in looks; its sections fold, one open at a
 * time, and every setting can be set for all looks) and the Device (render quality, this device
 * only). Rows come from the registry; a subheading carries its group's reset.
 */
defineProps<{ readonly renderStatus?: () => RenderStatus | null }>()
const emit = defineEmits<{ close: []; openSettings: [] }>()

const settings = useSettingsStore()
const ui = useUiStateStore()
const quality = useQualityStore()
const toasts = useToastStore()
const resetWithUndo = useResetWithUndo()

const tabs = SETTINGS_LAYOUT.sidebarTabs
/*
 * On a phone (milestone 13, board phone-land-playfield) the Look tab's sections are rows, and
 * each opens on its own in the panel with ← back, instead of folding open under its row.
 */
const form = useFormFactor()
const drillIn = computed(() => form.value === 'phone-landscape' || form.value === 'phone-portrait')
const openLookSection = computed(() =>
  sectionsOf('look').find((section) => section.id === ui.sidebarSection),
)
const note = computed(() => tabs.find((t) => t.id === ui.sidebarTab)?.note ?? '')
const sectionsOf = (tab: SidebarTabId) => SETTINGS_LAYOUT.sidebar.filter((s) => s.tab === tab)
const lookSections = computed(() =>
  sectionsOf('look').map((s) => ({
    value: s.id,
    title: s.title,
    changed: settings.changedCount({ kind: 'section', id: s.id }) > 0,
  })),
)

/**
 * A section's rows split at each subheading (the registry's `group`); a subheading shows only
 * while one of its rows is visible.
 */
function blocksOf(id: SidebarSectionId) {
  const blocks: { title?: string; keys: SettingKey[] }[] = []
  for (const key of settingGroupKeys({ kind: 'section', id })) {
    const title = settingDefinition(key).group
    const last = blocks.at(-1)
    if (last !== undefined && last.title === title) last.keys.push(key)
    else blocks.push({ title, keys: [key] })
  }
  return blocks
}
const isVisible = (key: SettingKey) => settingDefinition(key).visible?.(settings.settings) ?? true
const blocks = computed(() =>
  Object.fromEntries(
    SETTINGS_LAYOUT.sidebar.map((s) => [
      s.id,
      blocksOf(s.id).map((b) => ({ ...b, shown: b.keys.some(isVisible) })),
    ]),
  ),
)

/** Pin for all looks, for the Look tab's rows (fix(m9), brief decision 135). */
provide(lookPinsKey, {
  pinned: (key) => key in settings.pins,
  toggle: (key) => {
    const label = settingDefinition(key).label
    if (key in settings.pins) {
      const removed = settings.unpin(key)
      toasts.showUndo(`${label} unpinned: each look has its own again`, () =>
        settings.addPins(removed),
      )
    } else {
      const keys = settings.pin(key)
      toasts.showUndo(`${label} pinned for all looks`, () => settings.unpinKeysOnly(keys))
    }
  },
})

const auto = computed(() => settings.settings.render.quality === 'auto')

/** The Device tab's line under Quality: what the level does, and "· modified" since. */
const qualityLine = computed(() =>
  qualityLineOf(settings.settings.render, auto.value ? quality.status : null),
)

/** In the closed select with Auto: "Balanced on this device", or "Lite for now" (warning). */
const autoDetail = computed(() =>
  auto.value
    ? {
        text: autoLabel(quality.status),
        warning: !quality.status.checking && quality.current !== quality.probed,
      }
    : undefined,
)

/** Reduce motion isn't repeated here: Settings → Appearance → Motion (decision 54). */
function openMotion(): void {
  ui.settingsSectionRequest = 'motion'
  ui.settingsTabRequest = 'appearance'
  emit('openSettings')
}

const resetLabels: Record<SidebarTabId, string> = {
  stage: 'Reset stage settings',
  look: 'Reset look settings',
  device: 'Reset device settings',
}
const resetWhat: Record<SidebarTabId, string> = {
  stage: 'Stage settings',
  look: 'Look settings',
  device: 'Device settings',
}

/** Look and stage files dropped anywhere on the panel are imported (never applied). */
const looks = useLooks()
const stages = useStages()
const dropping = ref(false)
const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false

function onDragOver(event: DragEvent): void {
  if (!carriesFiles(event)) return
  event.preventDefault()
  if (event.dataTransfer !== null) event.dataTransfer.dropEffect = 'copy'
  dropping.value = true
}

function onDragLeave(event: DragEvent): void {
  // Leaving for a child of the panel isn't leaving the panel.
  const to = event.relatedTarget
  if (!(to instanceof Node) || !(event.currentTarget as HTMLElement).contains(to)) {
    dropping.value = false
  }
}

async function onDrop(event: DragEvent): Promise<void> {
  if (!carriesFiles(event)) return
  event.preventDefault()
  dropping.value = false
  for (const file of event.dataTransfer?.files ?? []) {
    const text = await file.text()
    // A stage file says so; anything else is read as a look file (and refused if it isn't).
    if (text.includes('"pianomeister-stage"')) stages.importText(text)
    else looks.importText(text)
  }
}
</script>

<template>
  <aside
    class="sidebar side-panel"
    :class="{ dropping }"
    aria-label="Playfield"
    data-testid="playfield-sidebar"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <PanelHeader
      title="Playfield"
      close-label="Close playfield panel"
      close-testid="close-sidebar"
      @close="emit('close')"
    />
    <PanelTabs v-model="ui.sidebarTab" :tabs="tabs" label="Playfield" testid-prefix="sidebar-tab" />
    <div class="scroll" :data-testid="`sidebar-${ui.sidebarTab}`">
      <!-- In the scroll area, so it scrolls away: fixed above it, a row scrolled half out of
           view was cut right under the line and read as overlapping it (fix(m9)). -->
      <p class="tab-note" data-testid="sidebar-tab-note">{{ note }}</p>
      <!-- Stage: the picker, then its sections, always open. -->
      <template v-if="ui.sidebarTab === 'stage'">
        <StagePicker />
        <section
          v-for="section in sectionsOf('stage')"
          :key="section.id"
          class="group"
          :aria-label="section.title"
          :data-testid="`section-${section.id}`"
        >
          <GroupHeading
            :title="section.title.toUpperCase()"
            :group="{ kind: 'section', id: section.id }"
            :testid="`section-${section.id}`"
            :reset-label="'resetLabel' in section ? section.resetLabel : undefined"
          />
          <SettingRow
            v-for="key in blocks[section.id]?.flatMap((b) => b.keys)"
            :key="key"
            :setting-key="key"
          />
        </section>
      </template>

      <!-- Look: the picker, then its sections folding, one open at a time. -->
      <template v-else-if="ui.sidebarTab === 'look'">
        <template v-if="drillIn">
          <template v-if="openLookSection === undefined">
            <PinnedList />
            <LookPicker />
            <nav class="rows" aria-label="Look sections">
              <button
                v-for="section in lookSections"
                :key="section.value"
                type="button"
                class="row"
                :data-testid="`look-row-${section.value}`"
                @click="ui.sidebarSection = section.value"
              >
                <span class="row-title">{{ section.title }}</span>
                <span v-if="section.changed" class="dot" aria-label="changed" />
                <AppIcon name="chevronRight" :size="18" class="row-chevron" />
              </button>
            </nav>
          </template>
          <template v-else>
            <button
              type="button"
              class="back"
              data-testid="look-section-back"
              @click="ui.sidebarSection = null"
            >
              <AppIcon name="chevronLeft" :size="20" />
              <span>{{ openLookSection.title }}</span>
            </button>
            <div class="drilled">
              <SettingsSection
                :section-id="openLookSection.id"
                :title="openLookSection.title"
                :show-title="false"
              >
                <template v-for="(block, i) in blocks[openLookSection.id]" :key="i">
                  <GroupHeading
                    v-if="block.title !== undefined && block.shown"
                    :title="block.title.toUpperCase()"
                    :group="{ kind: 'group', section: openLookSection.id, title: block.title }"
                    :testid="`group-${openLookSection.id}-${block.title.toLowerCase()}`"
                  />
                  <template v-for="key in block.keys" :key="key">
                    <NoteColoursRow v-if="key === 'notes.palette'" />
                    <SettingRow v-else :setting-key="key" />
                  </template>
                </template>
              </SettingsSection>
            </div>
          </template>
        </template>
        <PinnedList v-if="!drillIn" />
        <LookPicker v-if="!drillIn" />
        <AppAccordion
          v-if="!drillIn"
          v-model="ui.sidebarSection"
          class="folds"
          :items="lookSections"
        >
          <template v-for="section in sectionsOf('look')" :key="section.id" #[section.id]>
            <SettingsSection :section-id="section.id" :title="section.title" :show-title="false">
              <template v-for="(block, i) in blocks[section.id]" :key="i">
                <GroupHeading
                  v-if="block.title !== undefined && block.shown"
                  :title="block.title.toUpperCase()"
                  :group="{ kind: 'group', section: section.id, title: block.title }"
                  :testid="`group-${section.id}-${block.title.toLowerCase()}`"
                />
                <template v-for="key in block.keys" :key="key">
                  <NoteColoursRow v-if="key === 'notes.palette'" />
                  <SettingRow v-else :setting-key="key" />
                </template>
              </template>
            </SettingsSection>
          </template>
        </AppAccordion>
      </template>

      <!-- Device: the preset, then what it sets and the resolution. -->
      <template v-else>
        <section class="group" aria-label="Render quality" data-testid="section-render">
          <template v-for="(block, i) in blocks.render" :key="i">
            <GroupHeading
              v-if="block.title !== undefined && block.shown"
              :title="block.title.toUpperCase()"
              :group="{ kind: 'group', section: 'render', title: block.title }"
              :testid="`group-render-${block.title.toLowerCase()}`"
            />
            <template v-for="key in block.keys" :key="key">
              <SettingRow
                :setting-key="key"
                :wide="key === 'render.quality'"
                :detail="key === 'render.quality' ? autoDetail : undefined"
              />
              <!-- What the level does, right under it (mockup QGQuality). -->
              <p v-if="key === 'render.quality'" class="quality-line" data-testid="quality-status">
                {{ qualityLine }}
              </p>
            </template>
            <div v-if="block.title === undefined" class="device-links">
              <AppButton
                variant="text"
                size="sm"
                data-testid="open-motion-settings"
                @click="openMotion"
              >
                Motion settings…
              </AppButton>
              <!-- Auto's probe on demand (milestone 11 Phase 3b): at the next stopped moment. -->
              <AppButton
                v-if="auto"
                variant="text"
                size="sm"
                :disabled="quality.checking"
                data-testid="quality-recheck"
                @click="quality.recheck()"
              >
                {{ quality.checking ? 'Checking…' : 'Run the check again' }}
              </AppButton>
            </div>
          </template>
          <RenderReadout :render-status="renderStatus" />
        </section>
      </template>
    </div>

    <footer class="bottom">
      <!-- The Look tab has none: Reset to original, under the picker, is its reset (fix(m9)). -->
      <AppButton
        v-if="ui.sidebarTab !== 'look'"
        variant="text"
        size="sm"
        icon="reset"
        :data-testid="`reset-sidebar-${ui.sidebarTab}`"
        @click="resetWithUndo({ kind: 'sidebarTab', id: ui.sidebarTab }, resetWhat[ui.sidebarTab])"
      >
        {{ resetLabels[ui.sidebarTab] }}
      </AppButton>
      <AppButton
        variant="text"
        size="sm"
        data-testid="open-all-settings"
        @click="emit('openSettings')"
      >
        All settings…
      </AppButton>
    </footer>
  </aside>
</template>

<style scoped>
/* A look or stage file held over the panel: dropping it imports it. */
.sidebar.dropping {
  outline: 2px dashed var(--primary);
  outline-offset: -6px;
}

.tab-note {
  margin: 0;
  padding: 12px 30px 4px;
  color: var(--text-3);
  font-size: var(--text-sm);
}

.overlay-note {
  margin: 4px 30px 0;
  color: var(--secondary);
  font-size: var(--text-sm);
}

.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-bottom: var(--space-4);
}

/* The Stage and Device tabs' sections: always open, a divider between them. */
.group {
  padding: 4px 30px 10px;
}

.group + .group {
  border-top: 1px solid var(--divider);
}

/* The Look tab's folds: quieter rows than the window's accordion (the mockup's 15 px), with
   the panel's side margins. */
.folds {
  margin-top: 12px;
}

.folds :deep(.trigger) {
  min-height: 50px;
  padding: 0 30px;
  color: var(--text-2);
  font-size: 15px;
}

.folds :deep(.trigger[data-state='open']) {
  color: var(--text-strong);
}

.folds :deep(.trigger[data-state='open'] .title) {
  font-weight: var(--weight-regular);
}

.folds :deep(.inner) {
  padding: 0 30px var(--space-3);
}

/* The Look tab's sections as rows on a phone (46 px, the board's), each opening on its own. */
.rows {
  display: flex;
  flex-direction: column;
  margin-top: 8px;
  padding: 0 30px;
}

.row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: max(46px, var(--target-min));
  padding: 0;
  border: 0;
  border-bottom: 1px solid var(--divider);
  background: none;
  color: var(--text-1);
  font: inherit;
  font-size: var(--text-base);
  text-align: left;
  cursor: pointer;
}

.row-title {
  flex: 1;
}

.row-chevron {
  color: var(--text-3);
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--primary);
}

.back {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--target-min);
  margin: 4px 30px 0 22px;
  padding: 0 var(--space-2) 0 0;
  border: 0;
  background: none;
  color: var(--text-strong);
  font: inherit;
  font-size: var(--text-base);
  cursor: pointer;
}

.drilled {
  padding: 0 30px var(--space-3);
}

.quality-line {
  margin: 0 0 var(--space-2);
  color: var(--text-3);
  font-size: var(--text-sm);
}

.device-links {
  display: flex;
  justify-content: space-between;
  /* The text button's own padding out, so its words line up with the row labels. */
  margin: var(--space-1) calc(-1 * var(--space-1)) var(--space-2);
}

.bottom {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: 12px 22px 14px;
  border-top: 1px solid var(--divider);
}
</style>
