import type { MidiEvent } from '../midi/MidiEvent'
import { META_TEMPO, META_TIME_SIGNATURE, META_TRACK_NAME } from '../midi/MidiFile'
import { writeMidiFile } from '../midi/writeMidiFile'
import type { TimeSignature } from '../timing/TimeSignature'
import type { OutNote } from './OutNote'

const SUSTAIN_PEDAL = 64

/** The new song as a format 1 MIDI file: a conductor track, then a track for each channel. */
export function writeSongFile(song: {
  readonly title: string
  readonly ppq: number
  readonly meters: readonly { readonly tick: number; readonly meter: TimeSignature }[]
  readonly tempos: readonly { readonly tick: number; readonly micros: number }[]
  readonly notes: readonly OutNote[]
  readonly pedal: readonly { readonly start: number; readonly end: number }[]
}): Uint8Array {
  // Title bytes are Latin-1 in a MIDI file.
  const name = Uint8Array.from(song.title, (c) => (c.charCodeAt(0) > 255 ? 63 : c.charCodeAt(0)))
  const conductor: MidiEvent[] = [
    { kind: 'meta', tick: 0, metaType: META_TRACK_NAME, data: name },
    ...song.meters.map(({ tick, meter }): MidiEvent => ({
      kind: 'meta',
      tick: Math.round(tick),
      metaType: META_TIME_SIGNATURE,
      data: Uint8Array.of(meter.numerator, Math.log2(meter.denominator), 24, 8),
    })),
    ...song.tempos.map(({ tick, micros }): MidiEvent => ({
      kind: 'meta',
      tick: Math.round(tick),
      metaType: META_TEMPO,
      data: Uint8Array.of((micros >> 16) & 0xff, (micros >> 8) & 0xff, micros & 0xff),
    })),
  ]
  const channels = [...new Set(song.notes.map((n) => n.channel))].sort((a, b) => a - b)
  return writeMidiFile({
    format: 1,
    division: song.ppq,
    unknownChunks: [],
    tracks: [
      { events: conductor },
      ...channels.map((channel) => ({ events: channelEvents(song, channel) })),
    ],
  })
}

function channelEvents(
  song: {
    readonly notes: readonly OutNote[]
    readonly pedal: readonly { readonly start: number; readonly end: number }[]
  },
  channel: number,
): MidiEvent[] {
  const notes = song.notes.filter((n) => n.channel === channel)
  // Events on one tick keep this order: releases before the next notes are struck.
  return [
    ...notes.map((n): MidiEvent => ({
      kind: 'noteOff',
      tick: n.end,
      channel,
      note: n.midi,
      velocity: 0,
    })),
    ...song.pedal.flatMap(({ start, end }): MidiEvent[] => [
      {
        kind: 'controller',
        tick: Math.round(start),
        channel,
        controller: SUSTAIN_PEDAL,
        value: 127,
      },
      { kind: 'controller', tick: Math.round(end), channel, controller: SUSTAIN_PEDAL, value: 0 },
    ]),
    ...notes.map((n): MidiEvent => ({
      kind: 'noteOn',
      tick: n.start,
      channel,
      note: n.midi,
      velocity: n.velocity,
    })),
  ]
}
