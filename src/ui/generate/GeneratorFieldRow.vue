<script setup lang="ts">
import { computed, useId } from 'vue'

import { GENERATOR_FIELDS } from '@/core/generate/GENERATOR_FIELDS'
import type { GeneratorField } from '@/core/generate/GeneratorField'
import type { GeneratorKey } from '@/core/generate/GeneratorSettings'

import ResetButton from '../components/ResetButton.vue'
import SegmentedControl from '../components/SegmentedControl.vue'
import SelectField from '../components/SelectField.vue'
import SliderField from '../components/SliderField.vue'
import ToggleField from '../components/ToggleField.vue'
import { useGeneratorStore } from '../stores/generatorStore'

/** One generator setting: the control its kind asks for, its reset, and what it does. */
const props = defineProps<{ readonly settingKey: GeneratorKey }>()
const store = useGeneratorStore()
const id = useId()

const field = computed<GeneratorField>(() => GENERATOR_FIELDS[props.settingKey])
const value = computed(() => store.settings[props.settingKey])
const text = computed(() => {
  const f = field.value
  if (f.kind !== 'number') return ''
  if (value.value === f.min && f.minText !== undefined) return f.minText
  return `${Number(value.value).toLocaleString()}${f.unit ?? ''}`
})
/** Few, short options sit side by side; the rest go in a list. */
const segmented = computed(
  () =>
    field.value.kind === 'choice' &&
    field.value.options.length <= 5 &&
    field.value.options.reduce((sum, o) => sum + o.label.length + 3, 0) <= 40,
)

function set(next: number | boolean | string): void {
  store.set(props.settingKey, next as never)
}
const reset = () => set(field.value.default)
</script>

<template>
  <div class="field" :data-testid="`generator-${settingKey}`">
    <div class="head">
      <label class="label" :for="id">{{ field.label }}</label>
      <output v-if="field.kind === 'number'" class="value">{{ text }}</output>
      <ToggleField
        v-if="field.kind === 'toggle'"
        :id="id"
        :model-value="value === true"
        :label="field.label"
        @update:model-value="set"
      />
      <ResetButton
        :changed="!store.isDefault(settingKey)"
        :setting-label="field.label"
        @reset="reset"
      />
    </div>
    <SliderField
      v-if="field.kind === 'number'"
      :id="id"
      :model-value="Number(value)"
      :min="field.min"
      :max="field.max"
      :step="field.step"
      :scale="field.scale"
      :label="field.label"
      :value-text="text"
      @update:model-value="set"
    />
    <SegmentedControl
      v-else-if="field.kind === 'choice' && segmented"
      class="choice"
      :model-value="String(value)"
      :options="field.options"
      :label="field.label"
      @update:model-value="set"
    />
    <SelectField
      v-else-if="field.kind === 'choice'"
      :id="id"
      class="choice"
      :model-value="String(value)"
      :options="field.options"
      :label="field.label"
      @update:model-value="set"
    />
    <p class="hint">{{ field.hint }}</p>
  </div>
</template>

<style scoped>
.field {
  padding: var(--space-2) 0;
}

.head {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 32px;
}

.label {
  flex: 1;
  min-width: 0;
  color: var(--text-1);
  font-size: var(--text-md);
}

.value {
  color: var(--text-1);
  font-size: var(--text-md);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.choice {
  width: 100%;
  margin-top: 2px;
}

.hint {
  margin: var(--space-1) 0 0;
  color: var(--text-3);
  font-size: var(--text-sm);
}
</style>
