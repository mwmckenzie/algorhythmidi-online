<script setup lang="ts">
import AppIcon from '../components/AppIcon.vue'
import type { IconName } from '../components/IconName'
import { vZoneGuard } from '../zone/vZoneGuard'

/**
 * One of the app icons in the HUD's left column (decision 60): grey and dim at rest; on hover or
 * keyboard focus it turns white and shows its name and shortcut as plain text beside it (no
 * tooltip box). The name is the button's accessible name (Phase 1e, as the right column's
 * toggles); the shortcut is shown, not read. `active` (e.g. the playfield panel is open) shows
 * it in the primary colour.
 */
withDefaults(
  defineProps<{
    readonly icon: IconName
    readonly label: string
    readonly shortcut: string
    readonly active?: boolean
  }>(),
  { active: false },
)
defineEmits<{ click: [] }>()
</script>

<template>
  <button
    type="button"
    class="hud-menu-button"
    :class="{ active }"
    :aria-pressed="active ? 'true' : undefined"
    :aria-keyshortcuts="shortcut || undefined"
    @click="$emit('click')"
  >
    <span class="icon"><AppIcon :name="icon" :size="20" /></span>
    <span v-zone-guard="'hover'" class="name"
      >{{ label }}<span class="key" aria-hidden="true">{{ shortcut }}</span></span
    >
  </button>
</template>

<style scoped>
.hud-menu-button {
  display: flex;
  align-items: center;
  gap: 10px;
  /* 36 px (40 before milestone 8): nine items still clear the keyboard at 720 px high. */
  /* At least the touch target where there is one (48 on a tablet upright, milestone 13). */
  height: max(36px, var(--target-min));
  min-width: var(--target-min);
  padding: 0 8px 0 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: rgb(200 206 220 / 40%);
  cursor: pointer;
  filter: grayscale(1) var(--icon-shadow-hud);
  transition:
    color var(--dur-fast),
    filter var(--dur-fast);
}

.icon {
  display: grid;
  place-items: center;
  width: max(24px, var(--target-min));
}

.name {
  color: var(--text-1);
  font-size: var(--text-sm);
  white-space: nowrap;
  text-shadow: var(--text-shadow-hud);
  opacity: 0;
  transition: opacity var(--dur-fast);
}

.key {
  margin-left: 8px;
  color: var(--text-4);
}

.hud-menu-button:hover,
.hud-menu-button:focus-visible {
  color: var(--text-strong);
  filter: var(--icon-shadow-hud);
}

.hud-menu-button:focus-visible {
  box-shadow: none;
  outline: 1px solid rgb(var(--primary-rgb) / 70%);
  outline-offset: 2px;
}

/* Only where the device can hover: a touch screen keeps :hover after a tap, which left the name
   over Home's content on a tablet sideways (round 8). */
@media (hover: hover) {
  .hud-menu-button:hover .name {
    opacity: 1;
  }
}

.hud-menu-button:focus-visible .name {
  opacity: 1;
}

.active {
  color: var(--primary);
  filter: var(--icon-shadow-hud);
}

/* Kept off the protected zone, but still the button's name: unseen, not hidden. */
.name[data-zone-hidden] {
  /* Over base.css's important "hidden": the text stays the button's name. */
  visibility: visible !important;
  opacity: 0 !important;
}

/* A touch screen never hovers: the name, shown only on hover, would make an invisible wide box
   over the playfield (tablet upright, round 6). The item is its icon's target. */
:root[data-columns='one'] .name {
  display: none;
}
</style>
