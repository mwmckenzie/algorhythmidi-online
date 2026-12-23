<script setup lang="ts">
import { TooltipContent, TooltipPortal, TooltipRoot, TooltipTrigger } from 'reka-ui'
import { inject } from 'vue'

import AppIcon from './AppIcon.vue'
import { resetTooltipsKey } from './resetTooltipsKey'
import { vZoneGuard } from '../zone/vZoneGuard'

/**
 * Pin for all looks, beside a look setting's reset (fix(m9), brief decision 135): the layers
 * icon, with the reset's size, lit only while the setting is pinned.
 */
defineOptions({ inheritAttrs: false })
defineProps<{ readonly pinned: boolean; readonly settingLabel: string }>()
defineEmits<{ toggle: [] }>()
const withTooltip = inject(resetTooltipsKey, true)
</script>

<template>
  <TooltipRoot :disabled="!withTooltip">
    <TooltipTrigger as-child>
      <button
        type="button"
        class="row-icon pin"
        :class="{ on: pinned }"
        :aria-label="pinned ? `Unpin ${settingLabel}` : `Pin ${settingLabel} for all looks`"
        :aria-pressed="pinned"
        :data-pinned="pinned"
        v-bind="$attrs"
        @click="$emit('toggle')"
      >
        <AppIcon name="layers" :size="18" />
      </button>
    </TooltipTrigger>
    <TooltipPortal>
      <TooltipContent v-zone-guard class="tooltip pm-fade" :side-offset="4">{{
        pinned ? 'Unpin: each look its own' : 'Pin for all looks'
      }}</TooltipContent>
    </TooltipPortal>
  </TooltipRoot>
</template>
