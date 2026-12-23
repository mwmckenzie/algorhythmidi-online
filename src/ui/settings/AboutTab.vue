<script setup lang="ts">
import { computed, onMounted } from 'vue'

import AppButton from '../components/AppButton.vue'
import { formatBytes } from '../format/formatBytes'
import { useOfflineStore } from '../stores/offlineStore'

const version = __APP_VERSION__
/** The commit built (milestone 17): tells which build a device is running; "+" is uncommitted work. */
const commit = __APP_COMMIT__
/** Milestone 16: a new version waiting, and whether the app is ready offline. */
const offline = useOfflineStore()
const offlineLine = computed(() => {
  if (offline.bypassed) return 'Offline copy bypassed for this page (?sw=off).'
  const stored = offline.storedBytes === null ? '' : ` · ${formatBytes(offline.storedBytes)} stored`
  return offline.described.text + (offline.described.ready ? stored : '')
})
onMounted(() => void offline.refresh())
/** The notices on GitHub: the repository is public, and the built site doesn't serve the file. */
const NOTICES_URL =
  'https://github.com/mwmckenzie/algorhythmidi-online/blob/main/THIRD_PARTY_NOTICES.md'
</script>

<template>
  <section class="about" aria-label="About">
    <p class="name">
      Algorhythmidi
      <span class="version" data-testid="about-version"
        >version {{ version }}<template v-if="commit"> · {{ commit }}</template></span
      >
    </p>
    <p v-if="offline.updateReady" class="text update" data-testid="about-update">
      A new version is ready.
      <AppButton data-testid="about-reload" @click="offline.reload()">Reload</AppButton>
    </p>
    <p class="text" data-testid="about-offline">{{ offlineLine }}</p>
    <p class="text">
      Learns how a song moves from note to note and writes a new one from it, played on a note
      highway with a 3D keyboard. Everything stays in this browser; nothing is uploaded.
    </p>
    <p class="text" data-testid="about-copyright">© 2026 Matthew McKenzie. All rights reserved.</p>
    <h3 class="section-caps">Credits</h3>
    <ul class="text">
      <li>Piano: Splendid Grand Piano samples (public domain), played with smplr (MIT).</li>
      <li>3D: three.js (MIT). UI primitives: Reka UI (MIT).</li>
      <li>Font: Inter Tight (SIL Open Font License 1.1).</li>
    </ul>
    <p class="text">
      The songs, the piano samples, the font and the software in the app keep their own licences:
      <a
        :href="NOTICES_URL"
        class="link touch-hit"
        target="_blank"
        rel="noopener"
        data-testid="about-notices"
        >third-party notices</a
      >.
    </p>
  </section>
</template>

<style scoped>
.about {
  padding-bottom: var(--space-6);
}

.name {
  margin: var(--space-2) 0;
  font-size: var(--text-lg);
}

.version {
  margin-left: var(--space-2);
  color: var(--text-3);
  font-size: var(--text-md);
}

.text {
  color: var(--text-2);
  line-height: 1.5;
}

.update {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

ul {
  padding-left: 1.2em;
}

/* The app's link (Phase 1e): the primary colour, underlined on hover, not the browser's blue. */
.link {
  border-radius: 4px;
  color: var(--primary);
  text-decoration: none;
}

.link:hover {
  text-decoration: underline;
}

.link:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring-field);
}
</style>
