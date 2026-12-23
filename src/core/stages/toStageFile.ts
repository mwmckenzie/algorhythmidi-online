import { SETTINGS_VERSION } from '../settings/loadSettings'
import type { Stage } from './Stage'
import type { StageFile } from './StageFile'
import type { StageFileEntry } from './StageFileEntry'
import { STAGE_KEYS } from './STAGE_KEYS'

/** `.pmstage.json` for these stages (Export stage, Export all stages, playlist files). */
export function toStageFile(stages: readonly Stage[]): StageFile {
  return {
    format: 'pianomeister-stage',
    version: SETTINGS_VERSION,
    stages: stages.map(toStageEntry),
  }
}

/** A stage as a file entry: its stage values nested by section, nothing else. */
export function toStageEntry(stage: Stage): StageFileEntry {
  const settings: Record<string, Record<string, unknown>> = {}
  for (const key of STAGE_KEYS) {
    if (!(key in stage.values)) continue
    const [section, field] = key.split('.') as [string, string]
    settings[section] ??= {}
    settings[section][field] = stage.values[key]
  }
  return { id: stage.id, name: stage.name, createdAt: stage.createdAt, settings }
}
