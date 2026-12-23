import type { SettingKey } from './SettingKey'

/**
 * Settings that look files from PianoMeister still carry, for things this app doesn't have
 * (loops, playlists, pre-roll, a MIDI keyboard): kept so the files read and write unchanged, but
 * never shown, counted or reset.
 */
export const UNUSED_SETTINGS: ReadonlySet<SettingKey> = new Set<SettingKey>([
  'lines.seam',
  'effects.inputBorder',
  'audio.quietLevel',
  'audio.metronomeMode',
])
