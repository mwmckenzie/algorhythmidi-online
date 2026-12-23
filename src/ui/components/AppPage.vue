<script setup lang="ts">
import { onBeforeUnmount, useId, useTemplateRef, watch } from 'vue'

import { isTypingTarget } from '../input/isTypingTarget'
import { useUiStateStore } from '../stores/uiStateStore'
import AppDialog from './AppDialog.vue'

/**
 * A full page opened from anywhere (milestone 11 Phase 1d: Settings, the song picker, the
 * shortcuts sheet). No container: the page's content (a `PageLayout`) sits straight on the
 * scene, frozen by the player, dimmed and blurred underneath, in the page frame: 1200 px
 * centred with 32 px around it, the same on every page so the × is always in one place
 * (Phase 1e; a narrower page passes its width to `PageLayout`). It keeps a dialog's manners:
 * focus is trapped inside and returns to what opened it, Esc closes it (as the layout's × does),
 * Undo toasts stay clickable. `RoutePage` is its twin for pages that are routes.
 */
defineOptions({ inheritAttrs: false })
const props = withDefaults(
  defineProps<{
    readonly title: string
    readonly description?: string
  }>(),
  { description: undefined },
)
const open = defineModel<boolean>('open', { required: true })
const ui = useUiStateStore()
const name = useId()

watch(open, (isOpen) => ui.setPageOpen(name, isOpen), { immediate: true })

const TABBABLE =
  'input, select, textarea, a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
const content = useTemplateRef<HTMLElement>('content')
/**
 * Focus on open: the part the page marks with `data-page-focus` (the picker's list in use), else
 * the first control that isn't the page's ×, so its tooltip doesn't greet you, nor a text field,
 * which would take every key (brief decision 91); the page itself if there's none.
 */
function onOpenAutoFocus(event: Event): void {
  event.preventDefault()
  const all = (selector: string) => [
    ...(content.value?.querySelectorAll<HTMLElement>(selector) ?? []),
  ]
  const first =
    all('[data-page-focus]').find((el) => el.getClientRects().length > 0) ??
    all(TABBABLE).find((el) => el.closest('[data-page-close]') === null && !isTypingTarget(el))
  ;(first ?? content.value)?.focus()
}
onBeforeUnmount(() => ui.setPageOpen(name, false))
</script>

<template>
  <AppDialog
    v-model:open="open"
    :title="props.title"
    :description="props.description"
    page
    v-bind="$attrs"
    data-full-page=""
    @open-auto-focus="onOpenAutoFocus"
  >
    <div ref="content" class="app-page page-frame" tabindex="-1">
      <slot />
    </div>
  </AppDialog>
</template>

<style scoped>
.app-page {
  outline: none;
}
</style>
