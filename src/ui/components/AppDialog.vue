<script setup lang="ts">
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'

import { commandForEvent } from '@/core/commands/shortcutBindings'

import { keyCapture } from '../input/keyCapture'
import { layers } from '../input/layers'
import { useSettingsStore } from '../stores/settingsStore'

/**
 * A glass dialog (Reka Dialog): focus is trapped while open, Esc and the backdrop close it, and
 * focus returns to what opened it. A small one (`showTitle`) is anchored at the top, centred,
 * in the band above the protected zone (design rule 1, milestone 11 Phase 1d); `page` fills the
 * window for `AppPage`.
 *
 * With `showTitle` it lays itself out like the picker and settings window: a padded title, the
 * default slot as the body, and the `footer` slot as a right-aligned button row (`.dialog-text`
 * styles a plain paragraph). Without it, the content brings its own layout (picker, settings).
 */
defineOptions({ inheritAttrs: false })
withDefaults(
  defineProps<{
    readonly title: string
    readonly description?: string
    /** Shows the title as a heading; otherwise it's for screen readers only. */
    readonly showTitle?: boolean
    readonly width?: string
    readonly height?: string
    /** The whole window, for `AppPage` (its layout brings the width). */
    readonly page?: boolean
  }>(),
  { description: undefined, showTitle: false, width: '1200px', height: 'auto', page: false },
)
const open = defineModel<boolean>('open', { required: true })
const settings = useSettingsStore()

/**
 * The Esc rule (milestone 11 Phase 1d): Esc closes only the topmost layer, one per press. A
 * tooltip, select list or dialog above this one takes it (Reka closes it); this dialog closes
 * only while it is the topmost open layer. Reka alone can't be left to it: a tooltip that has
 * closed stays in its layer stack and would keep the dialog from ever being "highest".
 */
function onKeyDown(event: KeyboardEvent): void {
  if (keyCapture.value || event.defaultPrevented) return
  if (commandForEvent(settings.bindings, 'dialogs', event) !== 'closeDialog') return
  if (!layers.isTop(event.currentTarget as Element)) return
  // Handled: a side panel or the player under it doesn't take the same press.
  event.preventDefault()
  open.value = false
}

/** While Shortcuts records a key, Esc only cancels the recording (decision 84). */
function onEscape(event: KeyboardEvent): void {
  if (keyCapture.value) event.preventDefault()
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="dialog-overlay pm-fade" :class="{ page }" />
      <DialogContent
        class="dialog-content pm-animated"
        :class="page ? 'page' : ['glass', { titled: showTitle }]"
        :style="{ '--dialog-width': width, '--dialog-height': height }"
        v-bind="$attrs"
        @keydown="onKeyDown"
        @escape-key-down="onEscape"
      >
        <template v-if="showTitle">
          <header class="dialog-header">
            <DialogTitle class="dialog-title">{{ title }}</DialogTitle>
          </header>
          <DialogDescription class="visually-hidden">{{ description ?? title }}</DialogDescription>
          <div class="dialog-body"><slot /></div>
          <footer v-if="$slots.footer" class="dialog-footer"><slot name="footer" /></footer>
        </template>
        <template v-else>
          <!-- A page shows its title in its own header: this one only names the dialog, so it
               isn't a second heading. -->
          <DialogTitle :as="page ? 'span' : 'h2'" class="visually-hidden">{{ title }}</DialogTitle>
          <DialogDescription class="visually-hidden">{{ description ?? title }}</DialogDescription>
          <slot />
        </template>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style>
.dialog-overlay {
  position: fixed;
  z-index: 40;
  inset: 0;
  background: var(--scrim);
}

.dialog-content {
  position: fixed;
  z-index: 41;
  top: 50%;
  left: 50%;
  display: flex;
  flex-direction: column;
  width: min(var(--dialog-width), calc(100vw - 32px));
  height: min(var(--dialog-height), calc(100dvh - 32px));
  max-height: calc(100dvh - 32px);
  overflow: hidden;
  border-radius: var(--radius-lg);
  translate: -50% -50%;
}

/* Small dialogs: in the top band, never centred over the near highway or the keyboard. */
.dialog-content.titled {
  top: 24px;
  translate: -50% 0;
}

/* AppPage: the scene, frozen by the player, blurred and dimmed as under the loop editor. */
.dialog-overlay.page {
  background: rgb(5 7 15 / 80%);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
}

:root[data-glass-blur='0'] .dialog-overlay.page {
  /* No blur to soften the scene: dim it further so the page reads. */
  background: rgb(5 7 15 / 92%);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

.dialog-content.page {
  top: 0;
  left: 0;
  width: 100vw;
  height: 100dvh;
  max-height: none;
  border-radius: 0;
  translate: none;
}

.dialog-content:focus {
  outline: none;
}

/* The standard layout (showTitle): the picker's spacing — 22 px sides, 10 px between buttons. */
.dialog-header {
  flex-shrink: 0;
  padding: 20px 22px 0;
}

.dialog-title {
  margin: 0;
  font-size: var(--text-xl);
  font-weight: var(--weight-medium);
  line-height: 1.3;
}

.dialog-body {
  flex: 1;
  min-height: 0;
  padding: 12px 22px 0;
  overflow-y: auto;
}

.dialog-footer {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 20px 22px 22px;
}

.dialog-text {
  margin: 0;
  color: var(--text-2);
  line-height: 1.5;
}
</style>
