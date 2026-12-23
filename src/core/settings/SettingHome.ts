/**
 * The playfield sidebar's tabs (milestone 11.6, brief decision 134): the stage (saved in
 * stages, the same for every look), the look (saved in looks) and this device's render cost.
 */
export type SidebarTabId = 'stage' | 'look' | 'device'

/** Playfield sidebar sections (settings that change what the highway shows). */
export type SidebarSectionId =
  | 'camera'
  | 'keyboard'
  | 'highway'
  | 'highwayStyle'
  | 'loop'
  | 'lines'
  | 'notes'
  | 'noteStyle'
  | 'effects'
  | 'cages'
  | 'names'
  | 'render'

/** Settings window tabs that hold settings. */
export type SettingsTabId = 'practice' | 'audio' | 'appearance' | 'midi' | 'library'

/** Sections inside the settings window tabs. */
export type WindowSectionId =
  | 'tempo'
  | 'preRoll'
  | 'volume'
  | 'preRollMetronome'
  | 'soundSource'
  | 'playback'
  | 'listening'
  | 'menuColors'
  | 'noteColours'
  | 'glass'
  | 'motion'
  | 'playerControls'
  | 'start'
  | 'handDetection'
  | 'midiPlay'
  | 'midiSound'
  | 'midiTiming'
  | 'midiNotes'
  | 'midiKeyboard'

/** Where a setting is shown (brief decision 50); reset groups are derived from it. */
export type SettingHome =
  | { readonly area: 'sidebar'; readonly section: SidebarSectionId }
  | { readonly area: 'window'; readonly tab: SettingsTabId; readonly section: WindowSectionId }
