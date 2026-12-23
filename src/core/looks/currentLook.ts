import type { Look } from './Look'
import type { LookEdits } from './LookEdits'

/**
 * A look with its changes (fix(m9)): a built-in with its edits on top; a saved look as it is
 * (its changes are in its values). Pickers, playlists and exports see this; the benchmark keeps
 * the original built-ins.
 */
export function currentLook(look: Look, edits: LookEdits = {}): Look {
  const own = look.builtIn ? edits[look.id] : undefined
  if (own === undefined || Object.keys(own).length === 0) return look
  return { ...look, values: { ...look.values, ...own } }
}
