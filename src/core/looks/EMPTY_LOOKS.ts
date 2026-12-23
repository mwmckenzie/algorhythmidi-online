import type { LooksState } from './LooksState'

/** Nothing read: no saved looks, none picked, no edits or pins. */
export const EMPTY_LOOKS: LooksState = { active: null, saved: [], edits: {}, pins: {} }
