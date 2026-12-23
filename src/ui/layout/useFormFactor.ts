import { readonly, ref, type Ref } from 'vue'

import type { FormFactor } from '@/core/layout/FormFactor'
import { formFactorOf, oneColumn, targetMin } from '@/core/layout/formFactorOf'

/**
 * The viewport's form factor (milestone 13), one for the whole app, kept on the document root as
 * `data-form` (and `data-columns`, one on phones and tablets upright) with the smallest touch
 * target as `--target-min` (CSS reads both, components through
 * `max(<desktop size>, var(--target-min))`). Turning the phone or resizing the window updates it.
 */
const form = ref<FormFactor>('desktop')
let started = false

function update(): void {
  const next = formFactorOf(window.innerWidth, window.innerHeight)
  const root = document.documentElement
  root.dataset.form = next
  root.dataset.columns = oneColumn(next) ? 'one' : 'many'
  root.style.setProperty('--target-min', `${targetMin(next)}px`)
  if (form.value !== next) form.value = next
}

export function useFormFactor(): Readonly<Ref<FormFactor>> {
  if (!started) {
    started = true
    update()
    window.addEventListener('resize', update)
  }
  return readonly(form)
}
