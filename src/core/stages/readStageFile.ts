import { migrateLookValues, SETTINGS_VERSION } from '../settings/loadSettings'
import { mergeStages } from './mergeStages'
import { readStageValues } from './readStageValues'
import type { Stage } from './Stage'
import type { StageFileResult } from './StageFileResult'

const MAX_NAME = 60
const STAGE_FORMAT = 'pianomeister-stage'

/**
 * Reads a `.pmstage.json` file (milestone 11.6, decision 121's look rules): values from an
 * older settings version are migrated, then validated like stored settings (unknown, look and
 * cost keys dropped, numbers clamped, wrong types to the default). The stages come back merged
 * beside `existing` (a taken name or id gets a new one; nothing is overwritten); a newer file,
 * or one that isn't a stage file, gives an error and no stages.
 */
export function readStageFile(
  raw: unknown,
  existing: readonly Stage[],
  newId: () => string,
  now = new Date().toISOString(),
  skipIdentical = false,
): StageFileResult {
  if (!isRecord(raw) || raw.format !== STAGE_FORMAT || !Array.isArray(raw.stages)) {
    return { ok: false, error: 'notStageFile' }
  }
  const version = raw.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: 'notStageFile' }
  }
  if (version > SETTINGS_VERSION) return { ok: false, error: 'newer' }

  const stages: Stage[] = []
  for (const entry of raw.stages) {
    if (!isRecord(entry) || typeof entry.name !== 'string' || !isRecord(entry.settings)) continue
    const name = entry.name.trim().slice(0, MAX_NAME)
    if (name === '') continue
    const flat: Record<string, unknown> = {}
    for (const [section, fields] of Object.entries(entry.settings)) {
      if (!isRecord(fields)) continue
      for (const [field, value] of Object.entries(fields)) flat[`${section}.${field}`] = value
    }
    stages.push({
      id: typeof entry.id === 'string' ? entry.id : '',
      name,
      createdAt: isDate(entry.createdAt) ? entry.createdAt : now,
      updatedAt: now,
      values: readStageValues(migrateLookValues(flat, version)),
    })
  }
  if (stages.length === 0) return { ok: false, error: 'empty' }
  const { added, skipped, idMap } = mergeStages(stages, existing, newId, skipIdentical)
  return { ok: true, stages: added, skipped, idMap }
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
