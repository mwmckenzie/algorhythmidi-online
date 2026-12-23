import type { MouseInput } from './MouseInput'

/**
 * A mouse binding: a button or one wheel direction with exactly these modifiers. The Back and
 * Forward side buttons work anywhere; the others only over the playfield (brief decision 83).
 */
export interface MouseBinding {
  readonly kind: 'mouse'
  readonly input: MouseInput
  readonly ctrl: boolean
  readonly alt: boolean
  readonly shift: boolean
  readonly meta: boolean
}
