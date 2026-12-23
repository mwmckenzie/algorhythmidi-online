import { extractNotes } from '../hands/extractNotes'
import {
  META_TEMPO,
  META_TIME_SIGNATURE,
  META_TRACK_NAME,
  ticksPerBeat,
  type MidiFile,
} from '../midi/MidiFile'
import { readMidiFile } from '../midi/readMidiFile'
import { TempoMap } from '../timing/TempoMap'
import { summariseChannels } from './summariseChannels'
import type { Note } from './Note'
import type { ParsedMidi } from './ParsedMidi'
import { pedalIntervals } from './pedalIntervals'
import { readMidiHeader } from './readMidiHeader'

const SUSTAIN_PEDAL = 64

/**
 * Parses a Standard MIDI File, synchronously (no id: hashing is async). Usable inside an
 * IndexedDB upgrade transaction. The file is read once (readMidiFile): notes, tempo, meter, title
 * and pedal all come from its events. Results match the earlier @tonejs/midi-based parser on
 * every bundled song and fixture (parseMidi.spec). A note never released sounds to the end of its
 * track.
 */
export function parseMidi(bytes: Uint8Array, options: { readonly fileName: string }): ParsedMidi {
  // The header's own track count: the chunks may hold fewer.
  const { format, trackCount } = readMidiHeader(bytes)
  const file = readMidiFile(bytes)
  const ppq = ticksPerBeat(file)

  const extracted = extractNotes(file)
  const notes: Note[] = extracted
    // Zero-length notes are inaudible and would flash a key for no time.
    .filter((n) => n.endTick > n.startTick)
    .map(({ id, track, midi: pitch, channel, startTick, endTick, velocity }) => ({
      id,
      track,
      midi: pitch,
      channel,
      startTick,
      endTick,
      velocity,
    }))
  notes.sort((a, b) => a.startTick - b.startTick || a.midi - b.midi || a.channel - b.channel)

  const { tempoEvents, timeSignatureEvents, pedal } = readConductor(file)
  const durationTicks = notes.reduce((max, n) => Math.max(max, n.endTick), 0)
  const tempoMap = new TempoMap(ppq, tempoEvents)

  return {
    title: songTitle(file, format, options.fileName),
    format,
    trackCount,
    ppq,
    notes,
    noteIds: extracted.map((n) => n.id),
    channels: summariseChannels(notes),
    tempoEvents,
    timeSignatureEvents,
    pedalIntervals: pedalIntervals(pedal, durationTicks),
    durationTicks,
    durationSeconds: tempoMap.tickToSeconds(durationTicks),
  }
}

/**
 * Tempo, meter and sustain pedal from every track, in track order, then sorted by tick (a stable
 * sort, so events at one tick keep their file order).
 */
function readConductor(file: MidiFile) {
  const tempoEvents: { tick: number; microsPerQuarter: number }[] = []
  const timeSignatureEvents: { tick: number; numerator: number; denominator: number }[] = []
  const pedal: { tick: number; channel: number; value: number }[] = []
  for (const { events } of file.tracks) {
    for (const e of events) {
      if (e.kind === 'controller') {
        if (e.controller === SUSTAIN_PEDAL) {
          pedal.push({ tick: e.tick, channel: e.channel, value: e.value })
        }
      } else if (e.kind === 'meta') {
        const d = e.data
        if (e.metaType === META_TEMPO && d.length === 3) {
          tempoEvents.push({ tick: e.tick, microsPerQuarter: (d[0]! << 16) | (d[1]! << 8) | d[2]! })
        } else if (e.metaType === META_TIME_SIGNATURE && d.length >= 2) {
          timeSignatureEvents.push({ tick: e.tick, numerator: d[0]!, denominator: 1 << d[1]! })
        }
      }
    }
  }
  const byTick = (a: { tick: number }, b: { tick: number }) => a.tick - b.tick
  tempoEvents.sort(byTick)
  timeSignatureEvents.sort(byTick)
  pedal.sort(byTick)
  return { tempoEvents, timeSignatureEvents, pedal }
}

/**
 * The sequence name: the track name of a format 0 file, or of a format 1 file's conductor
 * track (a first track without notes). Other track names usually name the instrument
 * ("Piano"), so they're ignored in favour of the file name. The last name in the track wins,
 * read byte for byte (Latin-1), as before.
 */
function songTitle(file: MidiFile, format: number, fileName: string): string {
  const first = file.tracks[0]?.events ?? []
  let name = ''
  let hasNotes = false
  for (const e of first) {
    if (e.kind === 'meta' && e.metaType === META_TRACK_NAME) name = String.fromCharCode(...e.data)
    else if (e.kind === 'noteOn' && e.velocity > 0) hasNotes = true
  }
  name = name.trim()
  const isSequenceName = format === 0 || (format === 1 && !hasNotes)
  return name !== '' && isSequenceName ? name : fileName.replace(/\.[^.]+$/, '')
}
