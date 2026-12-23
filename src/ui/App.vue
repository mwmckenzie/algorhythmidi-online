<script setup lang="ts">
import { TooltipProvider } from 'reka-ui'
import { defineAsyncComponent, onBeforeUnmount, ref, watchEffect } from 'vue'
import { RouterView } from 'vue-router'

import { commandForEvent } from '@/core/commands/shortcutBindings'

import ToastHost from './components/ToastHost.vue'
import { isTypingTarget } from './input/isTypingTarget'
import { keyCapture } from './input/keyCapture'
import { useSideButtons } from './input/useSideButtons'
import { useFormFactor } from './layout/useFormFactor'
import { useSettingsStore } from './stores/settingsStore'
import { useUiStateStore } from './stores/uiStateStore'
import { applyTheme } from './theme/applyTheme'

const settings = useSettingsStore()
// The form factor on the document root before anything renders (milestone 13).
useFormFactor()
useSideButtons()
const loadShortcutsSheet = () => import('./shortcuts/ShortcutsSheet.vue')
const ShortcutsSheet = defineAsyncComponent(loadShortcutsSheet)
// Asked for now, before the player starts its ~230 sample downloads: requests queue per host, and
// behind the samples the first ? would wait seconds for this chunk.
void loadShortcutsSheet()
const ui = useUiStateStore()

/** The Everywhere keys work on every page: not while typing or recording a key, or with a dialog open. */
function onKeyDown(event: KeyboardEvent): void {
  if (event.defaultPrevented || keyCapture.value || ui.shortcutsOpen) return
  if (isTypingTarget(event.target)) return
  if (document.querySelector('[role="dialog"][data-state="open"]') !== null) return
  const command = commandForEvent(settings.bindings, 'app', event)
  if (command !== 'showShortcuts') return
  ui.shortcutsOpen = true
  event.preventDefault()
}

window.addEventListener('keydown', onKeyDown)
onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown))

// "Follow system" motion tracks prefers-reduced-motion live (decision 54).
const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
const systemReduced = ref(reducedQuery.matches)
const onReducedChange = (event: MediaQueryListEvent) => (systemReduced.value = event.matches)
reducedQuery.addEventListener('change', onReducedChange)
onBeforeUnmount(() => reducedQuery.removeEventListener('change', onReducedChange))

watchEffect(() => applyTheme(settings.settings.appearance, systemReduced.value))
</script>

<template>
  <TooltipProvider :delay-duration="500" :skip-delay-duration="200">
    <RouterView />
    <ToastHost />
    <ShortcutsSheet v-if="ui.shortcutsOpen" />
  </TooltipProvider>
</template>
