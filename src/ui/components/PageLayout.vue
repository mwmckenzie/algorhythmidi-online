<script setup lang="ts">
import IconButton from './IconButton.vue'

/**
 * The shared full-page layout (milestone 11 Phase 1d), with no container of its own: it sits
 * straight on the dimmed scene. An optional side column (slot `aside`, e.g. Settings' tabs),
 * then the main column: a header with the title (slot `title`, or the `title` prop), the page's
 * own controls (slot `actions`), the body, and a footer (slot `footer`) under a thin divider.
 * Columns are parted by 1 px dividers only. A page replaces the playfield instead of covering
 * part of it (design rule 1, brief decision 131).
 *
 * The round × sits at the frame's top right, in the same spot on every page (Phase 1e): the
 * frame is always the same width (`AppPage`, `RoutePage`), and a narrower page (`width`, e.g.
 * Settings) centres its content inside it. × emits `close`. Every header's row is at least the
 * ×'s height from the same top, so titles line up with it.
 *
 * Pages tune the header's sides with `--page-head-x` and its bottom with `--page-head-bottom`.
 */
const props = withDefaults(
  defineProps<{
    readonly title?: string
    /** The content's width inside the frame, e.g. 980px; the whole frame by default. */
    readonly width?: string
    readonly titleTestid?: string
    readonly closeLabel?: string
    readonly closeTestid?: string
  }>(),
  {
    title: '',
    width: undefined,
    titleTestid: undefined,
    closeLabel: 'Close',
    closeTestid: 'page-close',
  },
)
defineEmits<{ close: [] }>()
</script>

<template>
  <div class="page-layout" :class="{ narrow: props.width !== undefined }">
    <div class="page-inner" :style="props.width ? { maxWidth: props.width } : undefined">
      <div v-if="$slots.aside" class="page-aside"><slot name="aside" /></div>
      <div class="page-main">
        <header class="page-head">
          <!-- A title slot (the Library's tabs) can't sit in a heading: the title stays one,
               read by screen readers. -->
          <div v-if="$slots.title" class="page-title">
            <h1 v-if="title" class="visually-hidden">{{ title }}</h1>
            <slot name="title" />
          </div>
          <h1 v-else class="page-title" :data-testid="titleTestid">{{ title }}</h1>
          <div class="page-actions"><slot name="actions" /></div>
        </header>
        <div class="page-body"><slot /></div>
        <footer v-if="$slots.footer" class="page-foot"><slot name="footer" /></footer>
      </div>
    </div>
    <!-- In a box of its own: the button isn't IconButton's root, so scoped styles miss it. -->
    <div class="page-close">
      <IconButton
        icon="close"
        :label="closeLabel"
        variant="filled"
        tooltip-side="left"
        data-page-close
        :data-testid="closeTestid"
        @click="$emit('close')"
      />
    </div>
  </div>
</template>

<style scoped>
.page-layout {
  position: relative;
  display: flex;
  flex: 1;
  justify-content: center;
  min-height: 0;
}

.page-inner {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.page-aside {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  min-height: 0;
  /* Inside the column's width, so a 220 px column leaves the main one at 220 px. */
  box-shadow: inset -1px 0 0 var(--divider);
}

.page-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

/*
 * The same top and row height on every page: the title's middle is level with the ×'s. A page
 * whose content reaches the frame's right edge leaves room for the ×.
 */
.page-head {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: var(--space-4);
  /* The row itself, padding aside: as tall as the ×. */
  box-sizing: content-box;
  min-height: 44px;
  padding: 18px calc(var(--page-head-x, 22px) + 44px + var(--space-4)) var(--page-head-bottom, 18px)
    var(--page-head-x, 22px);
}

.narrow .page-head {
  padding-right: var(--page-head-x, 22px);
}

.page-title {
  display: flex;
  flex-shrink: 0;
  align-items: baseline;
  gap: 22px;
  margin: 0;
  font-size: var(--text-2xl);
  font-weight: var(--weight-medium);
}

.page-actions {
  display: flex;
  flex: 1;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
}

.page-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.page-foot {
  flex-shrink: 0;
  border-top: 1px solid var(--divider);
}

.page-close {
  position: absolute;
  display: flex;
  top: 18px;
  right: 22px;
}

/*
 * Milestone 13, a phone (rule 7, boards phone-library and the other pages): one column. The
 * title (or the tabs) and the × share the first row, 12 px from the top; the actions take a
 * second row of their own, under the × too; the footer is pinned at the bottom, its buttons
 * side by side.
 */
:root[data-columns='one'] .page-layout {
  --page-head-x: 16px;
}

:root[data-columns='one'] .page-head {
  flex-wrap: wrap;
  row-gap: var(--space-3);
  padding-top: 12px;
  padding-bottom: 12px;
}

:root[data-columns='one'] .page-title {
  overflow-x: auto;
  /* As tall as the × beside it, so the actions row below starts clear of it (round 6). */
  align-items: center;
  min-height: var(--target-min);
  max-width: 100%;
  scrollbar-width: none;
}

/* Upright, the actions take a row of their own; sideways they stay on the title's row. */
:root[data-form='phone-portrait'] .page-actions:not(:empty) {
  flex-basis: 100%;
  margin-right: calc(-44px - var(--space-4));
}

:root[data-form='phone-landscape'] .page-head {
  padding-top: 8px;
  padding-bottom: 8px;
}

:root[data-form='phone-landscape'] .page-foot {
  padding-top: 8px;
  padding-bottom: calc(8px + var(--safe-bottom));
}

:root[data-columns='one'] .page-close {
  top: 12px;
  right: 16px;
}

:root[data-columns='one'] .page-foot {
  display: flex;
  gap: var(--space-2);
  padding: 12px 16px calc(12px + var(--safe-bottom));
}

:root[data-columns='one'] .page-foot > :deep(*) {
  flex: 1;
}
</style>
