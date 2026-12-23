import type { KeyBinding } from './KeyBinding'
import type { MouseBinding } from './MouseBinding'

/**
 * What triggers a command. A tagged union so "MIDI out and pedal/foot-switch mapping" (roadmap)
 * can add `{ kind: 'midi', … }` for pedals and foot switches without changing how shortcuts are
 * stored (brief decision 88).
 */
export type Binding = KeyBinding | MouseBinding
