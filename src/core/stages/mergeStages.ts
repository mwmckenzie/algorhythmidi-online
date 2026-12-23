import { uniqueLookName } from '../looks/uniqueLookName'
import type { Stage } from './Stage'
import { sameStageValues } from './stageValues'

/**
 * Incoming stages added beside `existing` (an import or a backup; milestone 11.6, with the
 * looks' rules of decision 121): nothing is overwritten; a taken id gets a new one, a taken name
 * becomes "Name (2)"; with `skipIdentical` (a backup) a stage already here with the same id and
 * values is skipped.
 */
export function mergeStages(
  incoming: readonly Stage[],
  existing: readonly Stage[],
  newId: () => string,
  skipIdentical = false,
): {
  readonly added: readonly Stage[]
  readonly skipped: number
  /** Each incoming id → the id it has here (a skipped stage's is the local one's). */
  readonly idMap: ReadonlyMap<string, string>
} {
  const byId = new Map(existing.map((stage) => [stage.id, stage]))
  const ids = new Set(existing.map((stage) => stage.id))
  const names = new Set(existing.map((stage) => stage.name.toLowerCase()))
  const added: Stage[] = []
  const idMap = new Map<string, string>()
  let skipped = 0
  for (const stage of incoming) {
    const mine = byId.get(stage.id)
    if (skipIdentical && mine !== undefined && sameStageValues(mine, stage)) {
      skipped++
      idMap.set(stage.id, mine.id)
      continue
    }
    const id = stage.id === '' || ids.has(stage.id) ? newId() : stage.id
    const name = uniqueLookName(stage.name, names)
    ids.add(id)
    names.add(name.toLowerCase())
    added.push({ ...stage, id, name })
    if (stage.id !== '') idMap.set(stage.id, id)
  }
  return { added, skipped, idMap }
}
