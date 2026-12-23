<script setup lang="ts">
import { computed } from 'vue'

import AppIcon from '../components/AppIcon.vue'
import type { IconName } from '../components/IconName'
import { vZoneGuard } from '../zone/vZoneGuard'

/**
 * A toggle icon in the HUD's right column (loop, tempo, pre-roll, metronome, Playback options,
 * save bookmark): dim grey when off, in its colour with a soft glow when on. No background.
 * Attributes (data-testid, aria-pressed, popover wiring) go to the button.
 *
 * Its text sits left of the icon, in one place (milestone 11 Phase 1e: the hover name used to
 * print over the status). At rest it shows the status, e.g. "bars 16–19", when on (and `rest`
 * allows); on hover or keyboard focus it expands in place to "Loop · bars 16–19", or to the bare
 * name when off. The whole text is the button's accessible name; the shortcut is shown on hover,
 * not read.
 */
const props = withDefaults(
  defineProps<{
    readonly icon: IconName
    readonly on: boolean
    readonly name: string
    /** The status while on, e.g. "75%"; none for a plain action. */
    readonly value?: string
    /** Whether the status shows at rest too (the metronome shows only "pre-roll"). */
    readonly rest?: boolean
    readonly valueTestid?: string
    readonly tone?: 'primary' | 'secondary'
    readonly shortcut?: string
  }>(),
  { value: undefined, rest: true, valueTestid: undefined, tone: 'primary', shortcut: undefined },
)
const status = computed(() => (props.on ? props.value : undefined))
</script>

<template>
  <button
    type="button"
    class="hud-toggle"
    :class="[tone, { on }]"
    :aria-keyshortcuts="shortcut || undefined"
  >
    <span v-zone-guard="'hover'" class="label"
      ><span class="name"
        >{{ name }}<template v-if="status">{{ ' · ' }}</template></span
      ><span v-if="status" class="value" :class="{ resting: rest }" :data-testid="valueTestid">{{
        status
      }}</span
      ><span v-if="shortcut" class="key" aria-hidden="true">{{ shortcut }}</span></span
    >
    <AppIcon :name="icon" :size="20" />
  </button>
</template>

<style scoped>
.hud-toggle {
  position: relative;
  display: grid;
  place-items: center;
  width: max(28px, var(--target-min));
  height: max(40px, var(--target-min));
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: rgb(200 206 220 / 40%);
  cursor: pointer;
  filter: var(--icon-shadow-hud);
  transition: color var(--dur-fast);
}

.hud-toggle:hover {
  color: var(--text-strong);
}

.hud-toggle:focus-visible {
  box-shadow: none;
  outline: 1px solid rgb(var(--primary-rgb) / 70%);
}

/* Right-aligned to the icon: the name grows to the left, the status stays put. */
.label {
  position: absolute;
  top: 50%;
  right: calc(100% + 4px);
  font-size: var(--text-sm);
  white-space: nowrap;
  text-shadow: var(--text-shadow-hud);
  pointer-events: none;
  translate: 0 -50%;
}

.name {
  color: var(--text-1);
}

.key {
  margin-left: 8px;
  color: var(--text-4);
}

/* At rest only the status shows; the name stays in the accessible name, out of sight. */
.hud-toggle:not(:hover, :focus-visible) .name,
.hud-toggle:not(:hover, :focus-visible) .value:not(.resting) {
  position: absolute;
  overflow: hidden;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
}

.hud-toggle:not(:hover, :focus-visible) .key {
  display: none;
}

.on.primary,
.on.primary .value {
  color: var(--primary);
}

.on.secondary,
.on.secondary .value {
  color: var(--secondary);
}

.on.primary {
  filter: drop-shadow(0 0 6px rgb(var(--primary-rgb) / 55%));
}

.on.secondary {
  filter: drop-shadow(0 0 6px rgb(var(--secondary-rgb) / 55%));
}

/* Kept off the protected zone, but still the button's name: unseen, not hidden. */
.label[data-zone-hidden] {
  /* Over base.css's important "hidden": the text stays the button's name. */
  visibility: visible !important;
  opacity: 0 !important;
}
</style>
