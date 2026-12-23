import type { CommandScope } from '@/core/commands/CommandScope'

/** How the Shortcuts tab and the cheat sheet group commands. */
export const SHORTCUT_GROUPS: readonly {
  readonly scope: CommandScope
  readonly title: string
  readonly where: string
}[] = [
  { scope: 'player', title: 'Studio', where: 'While the highway is showing' },
  { scope: 'lists', title: 'Lists', where: 'The library' },
  { scope: 'tabs', title: 'Tabs', where: 'The settings window' },
  { scope: 'app', title: 'Everywhere', where: 'Every page' },
  { scope: 'dialogs', title: 'Dialogs', where: 'Any dialog or popup' },
]
