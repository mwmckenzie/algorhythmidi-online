<script setup lang="ts">
import { TooltipContent, TooltipPortal, TooltipRoot, TooltipTrigger } from 'reka-ui'

import AppIcon from './AppIcon.vue'
import type { IconName } from './IconName'
import { vZoneGuard } from '../zone/vZoneGuard'

/**
 * A round icon-only button with a tooltip naming it (the tooltip text is its label), plus its
 * keyboard shortcut when it has one (decision 87).
 */
defineOptions({ inheritAttrs: false })
withDefaults(
  defineProps<{
    readonly icon: IconName
    readonly label: string
    readonly size?: 'sm' | 'md' | 'lg'
    /** Highlighted (e.g. loop on, panel open). */
    readonly active?: boolean
    readonly disabled?: boolean
    readonly variant?: 'ghost' | 'filled' | 'outline'
    /** The key that does the same, shown in the tooltip, e.g. "Space". */
    readonly shortcut?: string
    /** Where the tooltip goes, e.g. left of a panel's × so it covers no control. */
    readonly tooltipSide?: 'top' | 'right' | 'bottom' | 'left'
  }>(),
  {
    size: 'md',
    active: false,
    disabled: false,
    variant: 'ghost',
    shortcut: '',
    tooltipSide: 'top',
  },
)
defineEmits<{ click: [event: MouseEvent] }>()
</script>

<template>
  <TooltipRoot>
    <TooltipTrigger as-child>
      <button
        type="button"
        class="icon-button"
        :class="[size, variant, { active }]"
        :aria-label="label"
        :aria-pressed="active ? 'true' : undefined"
        :disabled="disabled"
        v-bind="$attrs"
        @click="$emit('click', $event)"
      >
        <AppIcon :name="icon" :size="size === 'lg' ? 30 : size === 'sm' ? 18 : 22" />
      </button>
    </TooltipTrigger>
    <TooltipPortal>
      <TooltipContent v-zone-guard class="tooltip pm-fade" :side="tooltipSide" :side-offset="6"
        >{{ label }}<span v-if="shortcut" class="tooltip-key">{{ shortcut }}</span></TooltipContent
      >
    </TooltipPortal>
  </TooltipRoot>
</template>

<style scoped>
.tooltip-key {
  margin-left: 8px;
  color: var(--text-4);
}

.icon-button {
  display: inline-grid;
  place-items: center;
  border: 1px solid transparent;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--text-2);
  cursor: pointer;
  transition:
    background var(--dur-fast),
    color var(--dur-fast),
    border-color var(--dur-fast);
}

.icon-button:hover:not(:disabled) {
  background: var(--field-hover);
  color: var(--text-1);
}

.icon-button:disabled {
  opacity: 0.4;
  cursor: default;
}

/* At least the touch target on phones and tablets (milestone 13, rule 5); the icon keeps its size. */
.sm {
  width: max(32px, var(--target-min));
  height: max(32px, var(--target-min));
}

.md {
  width: max(44px, var(--target-min));
  height: max(44px, var(--target-min));
}

.lg {
  width: 60px;
  height: 60px;
}

.filled {
  background: var(--field);
}

.outline {
  border-color: var(--text-2);
  color: var(--text-1);
}

.active {
  background: rgb(var(--primary-rgb) / 18%);
  color: var(--primary);
}
</style>

<style>
.tooltip {
  z-index: 60;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--bg-raised);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-pop);
  color: var(--text-1);
  font-size: var(--text-xs);
  user-select: none;
}
</style>
