import type { LookEdits } from './LookEdits'

/**
 * A backup's changes to built-in looks beside this device's (milestone 11.6, the colour sets'
 * rule of decision 129; edits from fix(m9)): a built-in's changes come along only when that
 * built-in isn't changed here; this device's stay as they are.
 */
export function mergeLookEdits(local: LookEdits, incoming: LookEdits): LookEdits {
  const changedHere = (id: string) => Object.keys(local[id] ?? {}).length > 0
  return {
    ...Object.fromEntries(Object.entries(incoming).filter(([id]) => !changedHere(id))),
    ...Object.fromEntries(Object.entries(local).filter(([id]) => changedHere(id))),
  }
}
