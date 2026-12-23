import type { Command } from './Command'
import { charKey, codeKey } from './keyBindings'

/**
 * Every keyboard command, declared once (brief decisions 80, 86–89): label, a line for the cheat
 * sheet, default keys and scope. All key handling and every key hint read the effective keys
 * (these defaults plus the user's overrides), so Settings → Shortcuts rebinds them in one place.
 * Keys that belong to a focused control by its ARIA role — sliders and the timeline (arrows,
 * Home/End), text fields (Enter commits), tag and combo boxes — stay with those controls.
 */
export const COMMANDS = [
  {
    id: 'playPause',
    label: 'Play / pause',
    description: 'Play or pause; the first press after loading starts the sound',
    keys: [codeKey('Space')],
    scope: 'player',
  },
  {
    id: 'generate',
    label: 'Generate',
    description: 'Write a new song from this one',
    keys: [charKey('g')],
    scope: 'player',
  },
  {
    id: 'toggleOriginal',
    label: 'Original / generated',
    description: 'Switch between the source and the new song',
    keys: [charKey('x')],
    scope: 'player',
  },
  {
    id: 'keepSong',
    label: 'Keep in library',
    description: 'Put the generated song in the library',
    keys: [charKey('k')],
    scope: 'player',
  },
  {
    id: 'previousBar',
    label: 'Previous bar',
    description: 'To the start of this bar, or the one before',
    keys: [codeKey('ArrowLeft')],
    scope: 'player',
  },
  {
    id: 'nextBar',
    label: 'Next bar',
    description: 'To the start of the next bar',
    keys: [codeKey('ArrowRight')],
    scope: 'player',
  },
  {
    id: 'stop',
    label: 'Stop',
    description: 'Stop and go back to the start',
    keys: [codeKey('Home')],
    scope: 'player',
  },
  {
    id: 'tempoDown',
    label: 'Slower',
    description: 'Play 5% slower',
    keys: [charKey('-')],
    scope: 'player',
  },
  {
    id: 'tempoUp',
    label: 'Faster',
    description: 'Play 5% faster',
    keys: [charKey('+'), charKey('=')],
    scope: 'player',
  },
  {
    id: 'tempoReset',
    label: 'Original tempo',
    description: 'Back to 100%',
    keys: [charKey('0')],
    scope: 'player',
  },
  {
    id: 'toggleMetronome',
    label: 'Metronome',
    description: 'Turn the metronome on or off',
    keys: [charKey('m')],
    scope: 'player',
  },
  {
    id: 'toggleGenerator',
    label: 'Generate panel',
    description: 'Show or hide the generator',
    keys: [charKey('e')],
    scope: 'player',
  },
  {
    id: 'togglePlayfield',
    label: 'Playfield panel',
    description: 'Show or hide the playfield settings',
    keys: [charKey('p')],
    scope: 'player',
  },
  {
    id: 'openLibrary',
    label: 'Library',
    description: 'Choose a song, or add your own',
    keys: [charKey('l')],
    scope: 'player',
  },
  {
    id: 'openSettings',
    label: 'Settings',
    description: 'Open the settings',
    keys: [charKey(',')],
    scope: 'player',
  },
  // Lists (the library)
  {
    id: 'listNext',
    label: 'Next in list',
    description: 'Select the next row of the main list (song picker: the list in use)',
    keys: [codeKey('ArrowDown')],
    scope: 'lists',
  },
  {
    id: 'listPrevious',
    label: 'Previous in list',
    description: 'Select the previous row of the main list (song picker: the list in use)',
    keys: [codeKey('ArrowUp')],
    scope: 'lists',
  },
  {
    id: 'secondaryNext',
    label: 'Next in side list',
    description: 'Select the next row of the side list (Load list, filters)',
    keys: [codeKey('ArrowDown', { shift: true })],
    scope: 'lists',
  },
  {
    id: 'secondaryPrevious',
    label: 'Previous in side list',
    description: 'Select the previous row of the side list (Load list, filters)',
    keys: [codeKey('ArrowUp', { shift: true })],
    scope: 'lists',
  },
  {
    id: 'listFocusNext',
    label: 'Next list',
    description: 'Song picker: move to the Load list',
    keys: [codeKey('ArrowRight')],
    scope: 'lists',
  },
  {
    id: 'listFocusPrevious',
    label: 'Previous list',
    description: 'Song picker: move to the song list',
    keys: [codeKey('ArrowLeft')],
    scope: 'lists',
  },
  {
    id: 'listOpen',
    label: 'Open the selection',
    description: 'Load, play or open the main list’s selection',
    keys: [codeKey('Enter'), codeKey('NumpadEnter')],
    scope: 'lists',
  },
  {
    id: 'focusSearch',
    label: 'Search',
    description: 'Type in the page’s search box (Esc leaves it, keeping the text)',
    keys: [charKey('/')],
    scope: 'lists',
  },
  // Tabs
  {
    id: 'nextTab',
    label: 'Next tab',
    description: 'Library ↔ Bookmarks, the next settings tab; picker: the Load list',
    keys: [charKey(']')],
    scope: 'tabs',
  },
  {
    id: 'previousTab',
    label: 'Previous tab',
    description: 'Library ↔ Bookmarks, the previous settings tab; picker: the song list',
    keys: [charKey('[')],
    scope: 'tabs',
  },
  // Dialogs
  {
    id: 'closeDialog',
    label: 'Close',
    description: 'Close the dialog or popup',
    keys: [codeKey('Escape')],
    scope: 'dialogs',
    fixed: true,
  },
  // Every page
  {
    id: 'showShortcuts',
    label: 'Show shortcuts',
    description: 'This list of keyboard shortcuts',
    keys: [charKey('?')],
    scope: 'app',
  },
] as const satisfies readonly Command[]
