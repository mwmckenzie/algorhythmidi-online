<script setup lang="ts">
import { shallowRef, watch } from 'vue'

import type { StoredGeneration } from '@/data/StoredGeneration'

import AppButton from '../components/AppButton.vue'
import { useGeneratorStore } from '../stores/generatorStore'
import { useLibraryStore } from '../stores/libraryStore'
import { useToastStore } from '../stores/toastStore'

/** How a kept song was made, and a way back to those settings; nothing for any other song. */
const props = defineProps<{ readonly songId: string }>()
const emit = defineEmits<{ openSource: [songId: string] }>()
const library = useLibraryStore()
const generator = useGeneratorStore()
const toasts = useToastStore()

const made = shallowRef<StoredGeneration | null>(null)
watch(
  () => props.songId,
  async (songId) => {
    made.value = null
    const found = await library.generation(songId)
    if (songId === props.songId) made.value = found
  },
  { immediate: true },
)

/** Back to the song it was made from, with the same settings and seed. */
function reuse(): void {
  if (made.value === null) return
  generator.adopt(made.value)
  if (library.entries.some((e) => e.songId === made.value?.sourceId))
    emit('openSource', made.value.sourceId)
  else toasts.show(`Settings and seed taken over; ${made.value.sourceTitle} is no longer here`)
}
</script>

<template>
  <section v-if="made" class="made" aria-label="Generated" data-testid="details-generation">
    <h3 class="section-caps">Generated</h3>
    <p class="text">From {{ made.sourceTitle }} · seed {{ made.seed }}</p>
    <AppButton size="sm" data-testid="reuse-settings" @click="reuse"
      >Open its source with these settings</AppButton
    >
  </section>
</template>

<style scoped>
.text {
  margin: 4px 0 8px;
  color: var(--text-2);
  font-size: var(--text-md);
}
</style>
