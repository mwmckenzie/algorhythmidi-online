import { settingsFileName } from '../files/settingsFileName'

/**
 * A look's export file name: `<name>.pmlook.json`, with unsafe characters and control codes
 * replaced.
 */
export function lookFileName(name: string): string {
  return settingsFileName(name, 'look', 'pmlook')
}
