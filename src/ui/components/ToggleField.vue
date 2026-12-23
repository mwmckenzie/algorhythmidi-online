<script setup lang="ts">
/** An on/off checkbox, styled to the tokens (native input, so it's announced as a checkbox). */
defineProps<{
  readonly modelValue: boolean
  readonly label: string
  readonly id?: string
  readonly disabled?: boolean
}>()
defineEmits<{ 'update:modelValue': [value: boolean] }>()
</script>

<template>
  <input
    :id="id"
    type="checkbox"
    class="toggle"
    :checked="modelValue"
    :disabled="disabled"
    :aria-label="label"
    @change="$emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
  />
</template>

<style scoped>
.toggle {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  margin: 0;
  border: 1.5px solid var(--border-strong);
  border-radius: 6px;
  background: var(--field);
  appearance: none;
  cursor: pointer;
  transition:
    background var(--dur-fast),
    border-color var(--dur-fast);
}

.toggle:disabled {
  cursor: default;
  opacity: 0.45;
}

.toggle::after {
  width: 12px;
  height: 7px;
  margin-top: -3px;
  border-bottom: 2.5px solid var(--on-primary);
  border-left: 2.5px solid var(--on-primary);
  content: '';
  opacity: 0;
  transform: rotate(-45deg);
}

.toggle:checked {
  border-color: var(--primary);
  background: var(--primary);
}

.toggle:checked::after {
  opacity: 1;
}

/*
 * Where there are touch targets (milestone 13): the box is drawn 24 px as before inside a 44 px
 * (or 48) target, a transparent border around it; an inset shadow draws its outline.
 */
:root[data-columns='one'] .toggle,
:root[data-columns='one'] .toggle:checked {
  width: var(--target-min);
  height: var(--target-min);
  border: calc((var(--target-min) - 24px) / 2) solid transparent;
  border-radius: calc(6px + (var(--target-min) - 24px) / 2);
  background-clip: padding-box;
  box-shadow: inset 0 0 0 1.5px var(--border-strong);
}

:root[data-columns='one'] .toggle:checked {
  box-shadow: none;
}
</style>
