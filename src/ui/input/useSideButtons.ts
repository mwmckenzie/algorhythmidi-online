import { onBeforeUnmount, onMounted } from 'vue'

import { mouseBinding, mouseInputOfButton, worksAnywhere } from '@/core/commands/mouseBindings'
import { isBound } from '@/core/commands/shortcutBindings'

import { useSettingsStore } from '../stores/settingsStore'
import { pressMouseInput } from './pressMouseInput'

/**
 * The mouse's Back and Forward buttons, on every page (brief decision 83): bound, they do their
 * command and never navigate; unbound, they stay the browser's.
 */
export function useSideButtons(): void {
  const settings = useSettingsStore()
  /** Buttons pressed for a command: their release mustn't navigate either. */
  const taken = new Set<number>()

  function onDown(event: MouseEvent): void {
    taken.delete(event.button)
    const input = mouseInputOfButton(event.button)
    if (input === null || !worksAnywhere(input)) return
    if (!isBound(settings.bindings, mouseBinding(input, event))) return
    taken.add(event.button)
    event.preventDefault()
    pressMouseInput(input, event)
  }

  // Browsers navigate on the release (or the auxclick after it).
  function onRelease(event: MouseEvent): void {
    if (taken.has(event.button)) event.preventDefault()
  }

  // On the document, not the window: a shortcut being recorded takes the press first.
  onMounted(() => {
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('mouseup', onRelease, true)
    document.addEventListener('auxclick', onRelease, true)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('mousedown', onDown, true)
    document.removeEventListener('mouseup', onRelease, true)
    document.removeEventListener('auxclick', onRelease, true)
  })
}
