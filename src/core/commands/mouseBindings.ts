import type { Binding } from './Binding'
import type { CommandScope } from './CommandScope'
import type { KeyEventLike } from './KeyEventLike'
import { MOUSE_NAMES } from './MOUSE_NAMES'
import type { MouseBinding } from './MouseBinding'
import type { MouseInput } from './MouseInput'

type Modifiers = Pick<KeyEventLike, 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>

/** `MouseEvent.button` → the input. */
const BUTTONS: readonly MouseInput[] = ['left', 'middle', 'right', 'back', 'forward']

export function mouseInputOfButton(button: number): MouseInput | null {
  return BUTTONS[button] ?? null
}

/** The binding a mouse input makes with the modifiers held. */
export function mouseBinding(input: MouseInput, event?: Partial<Modifiers>): MouseBinding {
  return {
    kind: 'mouse',
    input,
    ctrl: event?.ctrlKey === true,
    alt: event?.altKey === true,
    shift: event?.shiftKey === true,
    meta: event?.metaKey === true,
  }
}

/** The `code` a mouse input has when it travels the pages' key handling as a key press. */
export function mouseCode(input: MouseInput): string {
  return `Mouse:${input}`
}

/** Side buttons work anywhere; the wheel and the other buttons only over the playfield. */
export function worksAnywhere(input: MouseInput): boolean {
  return input === 'back' || input === 'forward'
}

/**
 * Why a binding can't belong to a command of this scope, or null if it can: the wheel, left,
 * middle and right click act over the playfield, which only the player has.
 */
export function scopeRefusal(binding: Binding, scope: CommandScope): string | null {
  if (binding.kind !== 'mouse' || worksAnywhere(binding.input)) return null
  if (scope === 'player') return null
  return `${MOUSE_NAMES[binding.input]} works over the playfield only: not for this command`
}
