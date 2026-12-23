import type { SettingsTabId, SidebarSectionId, SidebarTabId, WindowSectionId } from './SettingHome'

/** Order and titles of the settings' homes (brief decision 50). */
export const SETTINGS_LAYOUT = {
  // The playfield sidebar's tabs and their sections, in order (milestone 11.6).
  sidebarTabs: [
    { id: 'stage', title: 'Stage', note: 'Saved in stages · the same for every look' },
    { id: 'look', title: 'Look', note: 'Saved in looks · swaps when you pick a look' },
    { id: 'device', title: 'Device', note: 'This device only · never in looks, stages or backups' },
  ],
  sidebar: [
    { id: 'camera', title: 'Camera', tab: 'stage' },
    { id: 'highway', title: 'Highway', tab: 'stage' },
    {
      id: 'keyboard',
      title: 'Keyboard',
      tab: 'stage',
      resetLabel: 'Reset keyboard to grand piano',
    },
    { id: 'highwayStyle', title: 'Highway style', tab: 'look' },
    { id: 'lines', title: 'Lines & glow', tab: 'look' },
    { id: 'notes', title: 'Notes', tab: 'look' },
    { id: 'noteStyle', title: 'Note style', tab: 'look' },
    { id: 'effects', title: 'Effects', tab: 'look' },
    { id: 'cages', title: 'Pedal & cages', tab: 'look' },
    { id: 'names', title: 'Note names', tab: 'look' },
    { id: 'render', title: 'Render quality', tab: 'device' },
  ],
  tabs: [
    {
      id: 'audio',
      title: 'Audio',
      sections: [
        { id: 'volume', title: 'Volume' },
        { id: 'preRollMetronome', title: 'Metronome' },
        { id: 'soundSource', title: 'Sound source' },
      ],
    },
    {
      id: 'appearance',
      title: 'Appearance',
      sections: [
        { id: 'menuColors', title: 'Menu colors' },
        { id: 'glass', title: 'Glass panels' },
        { id: 'motion', title: 'Motion' },
        { id: 'playerControls', title: 'Player controls' },
      ],
    },
    {
      id: 'library',
      title: 'Library & data',
      sections: [{ id: 'handDetection', title: 'Hand detection' }],
    },
  ],
} as const satisfies {
  readonly sidebarTabs: readonly {
    readonly id: SidebarTabId
    readonly title: string
    readonly note: string
  }[]
  readonly sidebar: readonly {
    readonly id: SidebarSectionId
    readonly title: string
    readonly tab: SidebarTabId
    readonly resetLabel?: string
  }[]
  readonly tabs: readonly {
    readonly id: SettingsTabId
    readonly title: string
    readonly sections: readonly { readonly id: WindowSectionId; readonly title: string }[]
  }[]
}
