/** The channels a MIDI keyboard is listened to on: all, or one of the sixteen. */
export const MIDI_CHANNELS = [
  'all',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
] as const

export type MidiChannel = (typeof MIDI_CHANNELS)[number]
