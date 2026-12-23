import type { Directive } from 'vue'

import { protectedZone } from './protectedZone'

const HIDDEN = 'data-zone-hidden'
/** Frames a tooltip is re-checked after it mounts, until the popper has placed it. */
const PLACING_FRAMES = 6

function check(el: HTMLElement): void {
  if (protectedZone.covers(el)) el.setAttribute(HIDDEN, '')
  else el.removeAttribute(HIDDEN)
}

interface Guarded extends HTMLElement {
  zoneRecheck?: () => void
  zoneClear?: () => void
  zoneFrame?: number
}

/**
 * Keeps a hint or tooltip off the protected zone (design rule 1, brief decision 131): while
 * practising, one whose box would cross the zone is hidden (`data-zone-hidden`, styled
 * `visibility: hidden` in base.css). A tooltip is checked once it is placed, on mount; a hint that
 * is always there, shown on hover or focus, is checked each time its control is hovered or
 * focused (`v-zone-guard="'hover'"`), and shown again once the pointer and focus leave: a HUD
 * toggle's text also shows its status at rest (Phase 1e).
 */
export const vZoneGuard: Directive<Guarded, 'hover' | undefined> = {
  mounted(el, binding) {
    if (binding.value === 'hover') {
      const recheck = () => check(el)
      // Only once neither hovered nor focused: leaving with the pointer while it keeps focus
      // still shows it.
      const clear = () =>
        requestAnimationFrame(() => {
          const control = el.parentElement
          if (control?.matches(':hover') === true || control?.matches(':focus-within') === true)
            return
          el.removeAttribute(HIDDEN)
        })
      el.zoneRecheck = recheck
      el.zoneClear = clear
      el.parentElement?.addEventListener('pointerenter', recheck)
      el.parentElement?.addEventListener('focusin', recheck)
      el.parentElement?.addEventListener('pointerleave', clear)
      el.parentElement?.addEventListener('focusout', clear)
      return
    }
    // The popper places it after mount, asynchronously: checked over its first frames, while its
    // fade-in still hides it.
    let frames = 0
    const step = () => {
      check(el)
      if (++frames < PLACING_FRAMES) el.zoneFrame = requestAnimationFrame(step)
    }
    step()
  },
  beforeUnmount(el) {
    if (el.zoneFrame !== undefined) cancelAnimationFrame(el.zoneFrame)
    const recheck = el.zoneRecheck
    if (recheck === undefined) return
    el.parentElement?.removeEventListener('pointerenter', recheck)
    el.parentElement?.removeEventListener('focusin', recheck)
    if (el.zoneClear === undefined) return
    el.parentElement?.removeEventListener('pointerleave', el.zoneClear)
    el.parentElement?.removeEventListener('focusout', el.zoneClear)
  },
}
