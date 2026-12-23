<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'

import { layers } from '../input/layers'
import { sceneSnapshot } from '../playback/sceneSnapshot'

/**
 * A full page that is a route (milestone 11 Phase 1e: the Library, Bookmarks, Playlists,
 * Stats, Review hands, the loop editor and the benchmark): `AppPage`'s twin. Its content (a
 * `PageLayout`) sits in the same page frame on the scene, dimmed (80 %) and blurred (12 px) as
 * under `AppPage`:
 *
 * - `scene`: the player's own scene, live behind it (pages under the player's route);
 * - `snapshot`: the player's last frame, for pages that replace the player (a plain gradient
 *   when the player hasn't been shown).
 *
 * Esc closes it (emits `close`, as the layout's × does) when it's the topmost layer: an open
 * tooltip, menu, popover or dialog takes Esc first (the Esc rule).
 */
const props = withDefaults(
  defineProps<{
    readonly backdrop?: 'scene' | 'snapshot'
    /** The frame's own layout instead of the page frame (the loop editor's full-width roll). */
    readonly frameless?: boolean
  }>(),
  { backdrop: 'snapshot', frameless: false },
)
const emit = defineEmits<{ close: [] }>()

const image = computed(() =>
  props.backdrop === 'snapshot' && sceneSnapshot.value !== null
    ? { backgroundImage: `url(${sceneSnapshot.value})` }
    : undefined,
)

function onKeyDown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || event.defaultPrevented || layers.anyOpen()) return
  event.preventDefault()
  emit('close')
}
onMounted(() => window.addEventListener('keydown', onKeyDown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown))
</script>

<template>
  <main class="route-page" :class="backdrop">
    <div
      v-if="backdrop === 'snapshot'"
      class="snapshot"
      :class="{ image: image !== undefined }"
      :style="image"
      data-testid="page-backdrop"
    />
    <div class="dim" aria-hidden="true" />
    <slot v-if="frameless" />
    <div v-else class="page-frame route-frame"><slot /></div>
  </main>
</template>

<style scoped>
.route-page {
  position: fixed;
  z-index: 20;
  inset: 0;
  /*
   * Clip, not hidden: a hidden overflow can still be scrolled by script, and a page centring a
   * row in its own list (the Library's selected song, scrollIntoView) scrolled the whole frame
   * up with it (milestone 11.6). Nothing can scroll a clipped box, so the × never moves.
   */
  overflow: clip;
  color: var(--text-1);
}

.route-page.snapshot {
  background: var(--bg);
}

.snapshot {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(120% 80% at 50% 110%, rgb(40 70 140 / 25%), transparent 60%),
    linear-gradient(180deg, #05070f, #0a0f1e);
}

/* The last frame, blurred as the live scene is under a page (its edges blurred off-screen). */
.snapshot.image {
  inset: -32px;
  background-position: center;
  background-size: cover;
  filter: blur(12px);
}

/* As AppPage's overlay (AppDialog): 80 % over a 12 px blur, 92 % with blur off. */
.dim {
  position: absolute;
  inset: 0;
  background: rgb(5 7 15 / 80%);
}

.route-page.scene .dim {
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
}

:root[data-glass-blur='0'] .dim {
  background: rgb(5 7 15 / 92%);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

:root[data-glass-blur='0'] .snapshot.image {
  filter: none;
}

.route-frame {
  position: relative;
}
</style>
