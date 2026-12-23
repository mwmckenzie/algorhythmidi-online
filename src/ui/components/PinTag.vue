<script setup lang="ts">
/**
 * "All looks" after a pinned setting's name (fix(m9), brief decision 135). On a phone, where
 * the name, the value and two icons fill the row, it drops onto its own line under the name.
 */
defineProps<{ readonly testid: string }>()
</script>

<template>
  <span class="pin-tag" :data-testid="testid">All looks</span>
</template>

<style scoped>
.pin-tag {
  display: inline-block;
  margin-left: 8px;
  padding: 1px 7px;
  border-radius: var(--radius-full);
  background: color-mix(in srgb, var(--primary) 18%, transparent);
  color: var(--primary);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  vertical-align: 2px;
}
</style>
