import { settingsFileName } from '../files/settingsFileName'

/** A stage's export file name: `<name>.pmstage.json` (milestone 11.6). */
export function stageFileName(name: string): string {
  return settingsFileName(name, 'stage', 'pmstage')
}
