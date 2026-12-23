import type { InputNote } from '../input/InputNote'
import type { InputPedal } from '../input/InputPedal'
import type { BeatEvent } from './BeatEvent'
import type { NoteEvent } from './NoteEvent'
import type { TimelineChangeReason } from './TimelineChangeReason'
import type { TransportState } from './TransportState'

/** Event map for the note event bus. Audio, MIDI out and visuals all subscribe here. */
export interface TransportEvents {
  noteOn: NoteEvent
  noteOff: NoteEvent
  allNotesOff: undefined
  beat: BeatEvent
  stateChange: { readonly state: TransportState; readonly previous: TransportState }
  loopWrap: { readonly startBar: number; readonly endBar: number }
  /** After a loopWrap: the timeline is the new pass's now. */
  passStart: undefined
  timelineChange: { readonly reason: TimelineChangeReason }
  /** The player's MIDI keyboard (milestone 17), apart from the song's notes. */
  inputNoteOn: InputNote
  inputNoteOff: InputNote
  inputPedal: InputPedal
  /** Only with the optional effects on: what a press was to the song. */
  inputVerdict: { readonly midi: number; readonly verdict: 'right' | 'wrong' }
}
