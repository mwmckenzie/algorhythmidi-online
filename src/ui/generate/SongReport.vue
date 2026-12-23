<script setup lang="ts">
import { computed } from 'vue'

import type { GeneratorStats } from '@/core/generate/GeneratedSong'
import type { GeneratorSettings } from '@/core/generate/GeneratorSettings'

import { formatTime } from '../format/formatTime'
import { describeSong } from './describeSong'

/** How the last song came out: a card meant to be read, with what to do with it in the slot. */
const props = defineProps<{ stats: GeneratorStats; settings: GeneratorSettings }>()

const song = computed(() => describeSong(props.stats, props.settings))
</script>

<template>
  <section class="report" aria-label="Your new song" data-testid="generate-stats">
    <header class="top">
      <h3 class="section-caps">Your new song</h3>
      <span class="time">{{ formatTime(stats.seconds) }}</span>
    </header>
    <p class="headline">{{ song.headline }}</p>
    <p class="facts">{{ song.facts }}</p>

    <div
      v-for="reading in song.readings"
      :key="reading.id"
      class="reading"
      :class="reading.level"
      :data-testid="`reading-${reading.id}`"
    >
      <div class="line">
        <span class="label">{{ reading.label }}</span>
        <span class="tag">{{ reading.tag }}</span>
        <span class="percent">{{ reading.percent }}%</span>
      </div>
      <div
        class="track"
        role="meter"
        :aria-label="reading.label"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="reading.percent"
        :aria-valuetext="`${reading.percent}%, ${reading.tag}`"
      >
        <div class="fill" :style="{ width: `${reading.percent}%` }" />
      </div>
      <p class="meaning">{{ reading.meaning }}</p>
    </div>

    <p v-if="song.tip" class="tip" data-testid="generate-tip">{{ song.tip }}</p>
    <slot />
    <details class="more">
      <summary>How it was written</summary>
      <p>{{ song.details }}</p>
    </details>
  </section>
</template>

<style scoped>
.report {
  padding: 14px 16px 10px;
  border: 1px solid rgb(var(--primary-rgb) / 28%);
  border-radius: var(--radius-md);
  background: linear-gradient(160deg, rgb(var(--primary-rgb) / 14%), var(--field) 70%);
}

.top,
.line {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.top {
  justify-content: space-between;
}

.time,
.percent {
  color: var(--text-strong);
  font-variant-numeric: tabular-nums;
}

.time {
  font-size: var(--text-md);
}

.headline {
  margin: 6px 0 0;
  color: var(--text-strong);
  font-size: var(--text-lg);
  font-weight: var(--weight-medium);
  line-height: 1.3;
}

.facts {
  margin: 2px 0 0;
  color: var(--text-3);
  font-size: var(--text-sm);
}

.reading {
  --level-rgb: var(--level-low-rgb);

  margin-top: 14px;
}

.reading.middle {
  --level-rgb: var(--level-middle-rgb);
}

.reading.high {
  --level-rgb: var(--level-high-rgb);
}

.label {
  color: var(--text-1);
  font-size: var(--text-md);
}

.tag {
  padding: 1px 9px;
  border: 1px solid rgb(var(--level-rgb) / 45%);
  border-radius: var(--radius-full);
  background: rgb(var(--level-rgb) / 16%);
  color: rgb(var(--level-rgb));
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  white-space: nowrap;
}

.percent {
  margin-left: auto;
  font-size: var(--text-lg);
  font-weight: var(--weight-semibold);
}

.track {
  height: 6px;
  margin-top: 6px;
  overflow: hidden;
  border-radius: var(--radius-full);
  background: var(--border);
}

.fill {
  height: 100%;
  border-radius: inherit;
  background: rgb(var(--level-rgb));
}

.meaning {
  margin: 5px 0 0;
  color: var(--text-3);
  font-size: var(--text-xs);
  line-height: 1.4;
  text-wrap: pretty;
}

.tip {
  margin: 14px 0 0;
  padding: 8px 11px;
  border-radius: var(--radius-sm);
  background: var(--field-hover);
  color: var(--text-1);
  font-size: var(--text-sm);
  line-height: 1.4;
  text-wrap: balance;
}

.report :slotted(.row) {
  margin-top: 14px;
}

.more {
  margin-top: 8px;
  color: var(--text-3);
  font-size: var(--text-xs);
}

.more summary {
  /* Not flex, which would lose the arrow; the padding makes the target tall enough to touch. */
  padding: max(5px, (var(--target-min) - 18px) / 2) 0;
  cursor: pointer;
}

.more summary:focus-visible {
  outline: none;
  border-radius: 6px;
  box-shadow: var(--focus-ring);
}

.more p {
  margin: 0 0 6px;
}
</style>
