<script setup lang="ts">
import { oneColumn } from '@/core/layout/formFactorOf'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { computed, ref, watch } from 'vue'

import { useFormFactor } from '../layout/useFormFactor'
import AppIcon from './AppIcon.vue'
import PageLayout from './PageLayout.vue'

/**
 * Tabs on the shared page layout (Reka Tabs, vertical): the tab list is the side column, with
 * the window's title above it and `#nav-footer` under it; the main column's header shows
 * `heading` (the active tab's title) with the round ×, then the active tab's content (the named
 * slot of its value), then `#footer` under a divider. `changed` shows the primary-colour dot
 * (decision 51).
 *
 * On a phone (milestone 13, board phone-settings) it's two steps: the tabs as a list, each with
 * its `hint` line (and `#nav-header` above them), then the chosen tab as its own page with ‹ back.
 */
const props = withDefaults(
  defineProps<{
    readonly title: string
    /** The main column's heading, e.g. the active tab's title. */
    readonly heading: string
    readonly tabs: readonly {
      readonly value: string
      readonly title: string
      readonly changed?: boolean
      /** A phone's list says what's in the tab, under its name. */
      readonly hint?: string
    }[]
    /** The content's width inside the page frame (PageLayout's `width`). */
    readonly width?: string
    readonly closeLabel?: string
    readonly closeTestid?: string
    /** Opened for the active tab: on a phone it shows at once, not the list. */
    readonly startOnTab?: boolean
  }>(),
  { startOnTab: false, width: undefined, closeLabel: 'Close', closeTestid: 'page-close' },
)
defineEmits<{ close: [] }>()
const active = defineModel<string>({ required: true })
const form = useFormFactor()
/** One column (rule 7): phones and, from round 6, tablets upright. */
const phone = computed(() => oneColumn(form.value))
// Opened in one column: the list first. Turned into one column with the window open (a tablet
// rotated upright): stay on the tab that was showing, not back to the list.
const step = ref<'nav' | 'tab'>(props.startOnTab ? 'tab' : 'nav')
watch(phone, (one, was) => {
  if (one && !was) step.value = 'tab'
})
// A tab chosen from outside (a request to open a tab) opens it on a phone too.
watch(active, () => {
  if (phone.value) step.value = 'tab'
})
</script>

<template>
  <TabsRoot
    v-model="active"
    orientation="vertical"
    class="tabbed"
    :class="{ 'phone-nav': phone && step === 'nav', 'phone-tab': phone && step === 'tab' }"
    :unmount-on-hide="true"
  >
    <PageLayout
      :title="heading"
      :width="width"
      :close-label="closeLabel"
      :close-testid="closeTestid"
      @close="$emit('close')"
    >
      <template v-if="phone" #title>
        <button
          v-if="step === 'tab'"
          type="button"
          class="back"
          :aria-label="`Back to ${title}`"
          data-testid="tab-back"
          @click="step = 'nav'"
        >
          <AppIcon name="chevronLeft" :size="22" />
        </button>
        <span class="phone-heading">{{ step === 'tab' ? heading : title }}</span>
      </template>
      <template #aside>
        <nav class="nav">
          <h2 v-if="!phone" class="window-title">{{ title }}</h2>
          <slot v-if="phone" name="nav-header" />
          <h3 v-if="phone" class="section-caps nav-caps">{{ title }}</h3>
          <TabsList class="tab-list" :aria-label="title">
            <TabsTrigger
              v-for="tab in tabs"
              :key="tab.value"
              :value="tab.value"
              class="tab"
              :data-testid="`tab-${tab.value}`"
              @click="phone && (step = 'tab')"
            >
              <span class="tab-names">
                <span>{{ tab.title }}</span>
                <span v-if="phone && tab.hint" class="tab-hint">{{ tab.hint }}</span>
              </span>
              <span v-if="tab.changed" class="dot" aria-label="has changed settings" />
              <AppIcon v-if="phone" name="chevronRight" :size="18" class="tab-chevron" />
            </TabsTrigger>
          </TabsList>
          <div class="nav-footer">
            <slot name="nav-footer" />
          </div>
        </nav>
      </template>
      <TabsContent v-for="tab in tabs" :key="tab.value" :value="tab.value" class="panel">
        <slot :name="tab.value" />
      </TabsContent>
      <template v-if="$slots.footer" #footer><slot name="footer" /></template>
    </PageLayout>
  </TabsRoot>
</template>

<style scoped>
.tabbed {
  display: flex;
  flex: 1;
  min-height: 0;
  /* The mock-up's header: the panel's 30 px sides. */
  --page-head-x: 30px;
  --page-head-bottom: 10px;
}

.nav {
  display: flex;
  flex: 1;
  flex-direction: column;
  box-sizing: border-box;
  width: 220px;
  min-height: 0;
  padding: 22px 12px;
}

.window-title {
  margin: 0 12px 16px;
  font-size: var(--text-xl);
  font-weight: var(--weight-medium);
}

.tab-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tab {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--text-2);
  font-size: var(--text-base);
  text-align: left;
  cursor: pointer;
  transition:
    background var(--dur-fast),
    color var(--dur-fast);
}

.tab:hover {
  color: var(--text-1);
}

.tab[data-state='active'] {
  background: rgb(var(--primary-rgb) / 16%);
  color: var(--text-1);
  font-weight: var(--weight-medium);
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--primary);
}

.nav-footer {
  margin-top: auto;
  padding: 14px 12px 0;
  border-top: 1px solid var(--divider);
}

.panel {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px 30px 20px;
}

.panel:focus-visible {
  box-shadow: none;
}

/* Milestone 13, a phone: the list of tabs, then one tab on its own (board phone-settings). */
/* The list step keeps the main column's header (the title and ×) above the list. */
.phone-nav :deep(.page-main) {
  flex: 0 0 auto;
  order: -1;
}

/* (.tabbed too: PageLayout's own phone rule for its footer is as specific otherwise.) */
.tabbed.phone-nav :deep(.page-body),
.tabbed.phone-nav :deep(.page-foot) {
  display: none;
}

.phone-tab :deep(.page-title) {
  gap: var(--space-1);
}

.phone-tab :deep(.page-aside) {
  display: none;
}

.phone-nav :deep(.page-aside) {
  flex: 1;
  box-shadow: none;
}

.phone-nav .nav {
  width: 100%;
  padding: 0 16px 16px;
  overflow-y: auto;
}

.phone-nav {
  --page-head-x: 16px;
}

.phone-nav :deep(.page-inner),
.phone-tab :deep(.page-inner) {
  flex-direction: column;
}

.phone-heading {
  font-size: var(--text-xl);
}

.back {
  display: grid;
  width: var(--target-min);
  height: var(--target-min);
  place-items: center;
  margin: -6px 0 -6px -12px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--text-1);
  cursor: pointer;
}

.nav-caps {
  margin: 16px 0 4px;
}

:root[data-columns='one'] .tab {
  min-height: max(56px, var(--target-min));
  padding: 8px 0;
  border-bottom: 1px solid var(--divider);
  border-radius: 0;
}

:root[data-columns='one'] .tab[data-state='active'] {
  background: none;
  font-weight: var(--weight-regular);
}

.tab-names {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tab-hint {
  color: var(--text-3);
  font-size: var(--text-sm);
}

.tab-chevron {
  color: var(--text-3);
}

:root[data-columns='one'] .tab .dot {
  margin-left: auto;
  margin-right: var(--space-2);
}
</style>
