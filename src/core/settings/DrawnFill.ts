import type { NoteFill } from './NoteFill'

/**
 * The fill the shader draws (milestone 11 Phase 3): a look's fill, or its cheap fallback at a
 * lower quality level. Never stored: looks keep their fills.
 */
export type DrawnFill =
  NoteFill | 'smokeLite' | 'liquidLite' | 'crystalLite' | 'bubblesLite' | 'neonFlat'
