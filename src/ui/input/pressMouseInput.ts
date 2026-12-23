import { mouseCode } from '@/core/commands/mouseBindings'
import type { MouseInput } from '@/core/commands/MouseInput'

import { isTypingTarget } from './isTypingTarget'

type Modifiers = Pick<MouseEvent, 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>

/**
 * Sends a mouse input through the pages' own key handling, as a key press with a code of its own:
 * its command then runs exactly where its key would, under the same rules (a dialog on top, a
 * page open, calibration). A mouse input types nothing, so a focused text field doesn't hold it.
 */
export function pressMouseInput(input: MouseInput, modifiers: Modifiers): void {
  const focused = document.activeElement
  const target = focused === null || isTypingTarget(focused) ? document.body : focused
  const code = mouseCode(input)
  target.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: code,
      code,
      ctrlKey: modifiers.ctrlKey,
      altKey: modifiers.altKey,
      shiftKey: modifiers.shiftKey,
      metaKey: modifiers.metaKey,
      bubbles: true,
      cancelable: true,
    }),
  )
}
