<script setup lang="ts">
import { computed, ref } from 'vue'

import { GENERATOR_GROUPS, isSettingShown } from '@/core/generate/GENERATOR_GROUPS'
import { GENERATOR_PRESETS, type GeneratorPreset } from '@/core/generate/GENERATOR_PRESETS'

import AppAccordion from '../components/AppAccordion.vue'
import AppButton from '../components/AppButton.vue'
import IconButton from '../components/IconButton.vue'
import PanelHeader from '../components/PanelHeader.vue'
import ToggleField from '../components/ToggleField.vue'
import { formatTime } from '../format/formatTime'
import { draftFileName, useGeneratorStore } from '../stores/generatorStore'
import { useSettingsStore } from '../stores/settingsStore'
import { useToastStore } from '../stores/toastStore'
import { useUiStateStore } from '../stores/uiStateStore'
import { describeStats } from './describeStats'
import { downloadFile } from './downloadFile'
import GeneratorFieldRow from './GeneratorFieldRow.vue'

/**
 * The generator, docked beside the highway: what it learns from, the seed, Generate, how the last
 * song came out, and every setting (the sections and controls come from the settings' registry).
 */
const emit = defineEmits<{ close: []; generate: []; keep: []; chooseSong: []; editHands: [] }>()

const store = useGeneratorStore()
const settings = useSettingsStore()
const toasts = useToastStore()
const ui = useUiStateStore()

const sections = computed(() =>
  GENERATOR_GROUPS.map((group) => ({
    value: group.id,
    title: group.title,
    changed: group.keys.some((key) => !store.isDefault(key)),
    keys: group.keys.filter((key) => isSettingShown(key, store.settings)),
  })),
)
const anyChanged = computed(() => sections.value.some((s) => s.changed))
const stats = computed(() =>
  store.comparable && store.draft !== null ? store.draft.stored.stats : null,
)
const kept = computed(() => store.draft?.stored.keptAs !== null)
const seedText = ref<string | null>(null)

function commitSeed(event: Event): void {
  store.setSeed((event.target as HTMLInputElement).value)
  seedText.value = null
  // Typed on purpose: the next song should use it.
  store.seedLocked = true
}

function usePreset(preset: GeneratorPreset): void {
  const before = store.applyPreset(preset)
  toasts.showUndo(`${preset.name}: ${preset.hint}`, () => store.restore(before))
}

function resetAll(): void {
  const before = store.reset()
  toasts.showUndo('Generator settings reset', () => store.restore(before))
}

function download(): void {
  const draft = store.draft?.stored
  if (draft !== undefined)
    downloadFile(new Uint8Array(draft.bytes), draftFileName(draft), 'audio/midi')
}
</script>

<template>
  <aside class="generate side-panel" aria-label="Generate" data-testid="generate-panel">
    <PanelHeader
      title="Generate"
      close-label="Close generate panel"
      close-testid="close-generate"
      @close="emit('close')"
    />
    <div class="scroll">
      <section class="source" aria-label="Source">
        <h3 class="section-caps">Learn from</h3>
        <p class="source-title" data-testid="generate-source">
          {{ store.source?.entry.title ?? '…' }}
        </p>
        <div class="row">
          <AppButton size="sm" data-testid="choose-song" @click="emit('chooseSong')"
            >Change song</AppButton
          >
          <AppButton
            size="sm"
            :disabled="store.source === null"
            data-testid="edit-hands"
            @click="emit('editHands')"
            >Edit hands</AppButton
          >
        </div>
      </section>

      <section class="presets" aria-label="Presets">
        <h3 class="section-caps">Style</h3>
        <div class="preset-list" role="group" aria-label="Style">
          <button
            v-for="preset in GENERATOR_PRESETS"
            :key="preset.id"
            type="button"
            class="preset"
            :aria-pressed="store.activePreset === preset.id"
            :title="preset.hint"
            :data-testid="`preset-${preset.id}`"
            @click="usePreset(preset)"
          >
            {{ preset.name }}
          </button>
        </div>
      </section>

      <section class="seed" aria-label="Seed">
        <label class="seed-label" for="generator-seed">Seed</label>
        <input
          id="generator-seed"
          class="seed-input"
          inputmode="numeric"
          :value="seedText ?? store.seed"
          data-testid="seed"
          @input="seedText = ($event.target as HTMLInputElement).value"
          @change="commitSeed"
          @keydown.enter="($event.target as HTMLInputElement).blur()"
        />
        <IconButton
          icon="lock"
          :label="store.seedLocked ? 'Seed locked: use it again' : 'Lock the seed'"
          :active="store.seedLocked"
          tooltip-side="left"
          data-testid="seed-lock"
          @click="store.seedLocked = !store.seedLocked"
        />
        <p class="hint">
          {{
            store.seedLocked
              ? 'The same seed and settings make the same song.'
              : 'A new seed is drawn for every song.'
          }}
        </p>
      </section>

      <section v-if="stats" class="made" aria-label="Last song" data-testid="generate-stats">
        <h3 class="section-caps">Last song · {{ formatTime(stats.seconds) }}</h3>
        <p v-for="line in describeStats(stats)" :key="line" class="stat">{{ line }}</p>
        <div class="row">
          <AppButton size="sm" :disabled="kept" data-testid="keep" @click="emit('keep')">{{
            kept ? 'In the library' : 'Keep in library'
          }}</AppButton>
          <AppButton size="sm" data-testid="download" @click="download">Save MIDI</AppButton>
        </div>
      </section>

      <AppAccordion v-model="ui.generateSection" :items="sections">
        <template v-for="section in sections" :key="section.value" #[section.value]>
          <GeneratorFieldRow v-for="key in section.keys" :key="key" :setting-key="key" />
        </template>
      </AppAccordion>

      <section class="options" aria-label="When a song is ready">
        <label class="option" for="play-when-ready"
          ><span>Play it when it's ready</span
          ><ToggleField
            id="play-when-ready"
            v-model="store.playWhenReady"
            label="Play it when it's ready"
        /></label>
        <label class="option" for="auto-keep"
          ><span>Keep every song in the library</span
          ><ToggleField
            id="auto-keep"
            v-model="store.autoKeep"
            label="Keep every song in the library"
        /></label>
        <AppButton
          variant="text"
          size="sm"
          icon="reset"
          :disabled="!anyChanged"
          data-testid="generator-reset"
          @click="resetAll"
          >Reset all generator settings</AppButton
        >
      </section>
    </div>

    <footer class="foot">
      <p v-if="store.error" class="error" role="alert" data-testid="generate-error">
        {{ store.error }}
      </p>
      <AppButton
        v-if="store.generating"
        class="go"
        data-testid="generate-stop"
        @click="store.stop()"
        >Writing… Stop</AppButton
      >
      <AppButton
        v-else
        variant="primary"
        icon="spark"
        class="go"
        :disabled="store.source === null"
        :title="`Generate (${settings.shortcutLabel('generate')})`"
        data-testid="generate"
        @click="emit('generate')"
        >Generate</AppButton
      >
    </footer>
  </aside>
</template>

<style scoped>
.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 24px 16px 30px;
}

.source,
.presets,
.seed,
.made {
  margin-bottom: 18px;
}

.source-title {
  margin: 2px 0 8px;
  color: var(--text-strong);
  font-size: var(--text-base);
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.preset-list {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  margin-top: 6px;
}

.preset {
  min-height: max(34px, var(--target-min));
  padding: 0 4px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: transparent;
  color: var(--text-2);
  font-size: var(--text-sm);
  cursor: pointer;
}

.preset:hover {
  background: var(--field-hover);
}

.preset[aria-pressed='true'] {
  border-color: rgb(var(--primary-rgb) / 60%);
  background: rgb(var(--primary-rgb) / 16%);
  color: var(--text-strong);
}

.preset:focus-visible,
.seed-input:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring-field);
}

.seed {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  column-gap: var(--space-3);
}

.seed-label {
  font-size: var(--text-md);
}

.seed-input {
  min-width: 0;
  min-height: max(36px, var(--target-min));
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--field);
  color: var(--text-1);
  font: inherit;
  font-size: var(--text-md);
  font-variant-numeric: tabular-nums;
}

.hint {
  grid-column: 1 / -1;
  margin: 4px 0 0;
  color: var(--text-3);
  font-size: var(--text-sm);
}

.stat {
  margin: 2px 0;
  color: var(--text-2);
  font-size: var(--text-sm);
}

.made .row {
  margin-top: 8px;
}

.options {
  margin-top: 16px;
}

.option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 40px;
  font-size: var(--text-md);
}

.foot {
  padding: 12px 24px 18px 30px;
  border-top: 1px solid var(--divider);
}

.go {
  justify-content: center;
  width: 100%;
  min-height: 46px;
}

.error {
  margin: 0 0 8px;
  color: var(--danger);
  font-size: var(--text-sm);
}
</style>
