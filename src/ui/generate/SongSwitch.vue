<script setup lang="ts">
import SegmentedControl from '../components/SegmentedControl.vue'
import { useGeneratorStore } from '../stores/generatorStore'

/** Original | Generated: which of the two is on the highway, once there is one to compare. */
const store = useGeneratorStore()
const OPTIONS = [
  { value: 'original', label: 'Original' },
  { value: 'generated', label: 'Generated' },
] as const
</script>

<template>
  <SegmentedControl
    v-if="store.comparable"
    v-model="store.showing"
    :options="OPTIONS"
    label="Version"
    data-testid="song-switch"
  />
</template>
