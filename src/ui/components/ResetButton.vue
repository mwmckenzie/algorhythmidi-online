<script setup lang="ts">
import { TooltipContent, TooltipPortal, TooltipRoot, TooltipTrigger } from 'reka-ui'
import { inject } from 'vue'

import AppIcon from './AppIcon.vue'
import { vZoneGuard } from '../zone/vZoneGuard'
import { resetTooltipsKey } from './resetTooltipsKey'

/**
 * Circular-arrow reset for one setting (decision 51): dim at the default, primary when changed,
 * always the same size so the row never shifts. The tooltip shows on hover and keyboard focus,
 * except where a panel turns tooltips off (`resetTooltipsKey`).
 */
defineOptions({ inheritAttrs: false })
defineProps<{ readonly changed: boolean; readonly settingLabel: string }>()
defineEmits<{ reset: [] }>()
const withTooltip = inject(resetTooltipsKey, true)
</script>

<template>
  <TooltipRoot :disabled="!withTooltip">
    <TooltipTrigger as-child>
      <button
        type="button"
        class="row-icon reset"
        :class="{ on: changed }"
        :aria-label="`Reset ${settingLabel} to default`"
        :data-changed="changed"
        v-bind="$attrs"
        @click="$emit('reset')"
      >
        <AppIcon name="reset" :size="18" />
      </button>
    </TooltipTrigger>
    <TooltipPortal>
      <TooltipContent v-zone-guard class="tooltip pm-fade" :side-offset="4"
        >Reset to default</TooltipContent
      >
    </TooltipPortal>
  </TooltipRoot>
</template>
