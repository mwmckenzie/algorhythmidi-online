import type { Hand } from '../hands/Hand'
import { BarMap } from '../timing/BarMap'
import { TempoMap } from '../timing/TempoMap'
import { Accompaniment } from './Accompaniment'
import type { Block } from './Block'
import { buildBlocks } from './buildBlocks'
import { createRandom } from './createRandom'
import type { GeneratedSong } from './GeneratedSong'
import type { GeneratorSettings } from './GeneratorSettings'
import type { GeneratorSource } from './GeneratorSource'
import { last } from './last'
import { matchToSource } from './matchToSource'
import { MeterPlan } from './MeterPlan'
import type { OutNote } from './OutNote'
import { shapeVelocities } from './shapeVelocities'
import { smoothTempo } from './smoothTempo'
import type { SourceNote } from './SourceNote'
import { untangleNotes } from './untangleNotes'
import { writeLead, type PlacedBlock, type SourcePlace } from './writeLead'
import { writePedal } from './writePedal'
import { writeSongFile } from './writeSongFile'

/** The longest a tempo event can say, in µs per quarter note. */
const MAX_MICROS = 0xffffff
/** Steps in a row that make a passage of the source, when Memory isn't what makes them so. */
const PASSAGE = 8
const HAND_CHANNEL: Readonly<Record<Hand, number>> = { right: 0, left: 1 }

/**
 * Writes a new song in the manner of `source`: first its bars, then the lead part as a Markov
 * chain fitted to them, then what the other parts play under it, then tempo, dynamics and pedal.
 * The same source, settings and seed always give the same file. Each layer has its own random
 * numbers, so changing the dynamics, say, leaves the notes as they were.
 */
export function generateSong(
  source: GeneratorSource,
  settings: GeneratorSettings,
  seed: number,
): GeneratedSong {
  const layer = (n: number) => createRandom(seed + n * 0x9e3779b9)
  const { song } = source
  const { ppq } = song
  const parts = splitParts(source, settings)
  const leadNotes = parts[0]
  if (leadNotes === undefined) throw new Error('This song has no notes to learn from')
  const others = parts.slice(1)

  const grid = settings.matchGrid === 'exact' ? 1 : (ppq * 4) / Number(settings.matchGrid)
  const firstStart = Math.min(...parts.map((notes) => (notes[0] as SourceNote).start))
  const cut = { chordTicks: (ppq * settings.chordWindow) / 100, from: firstStart }
  const blocks = buildBlocks(leadNotes, { ...cut, grid, matchLengths: settings.matchLengths })
  // The same steps by what is heard, to the 32nd: how alike two songs are mustn't depend on how
  // loosely the chain compares.
  const heard = buildBlocks(leadNotes, { ...cut, grid: ppq / 8, matchLengths: false }).map(
    (b) => b.key,
  )

  const bars = BarMap.fromSong(song, source.override)
  const meters = Array.from({ length: bars.barCount }, (_, i) => bars.timeSignature(i + 1))
  const meter = new MeterPlan(meters, ppq, settings, layer(1))
  const places = blocks.map((b) => sourcePlace(bars, b.start))

  const tempoMap = new TempoMap(ppq, song.tempoEvents)
  const steady =
    song.durationTicks > 0 ? (song.durationSeconds * 1e6 * ppq) / song.durationTicks : 500_000
  const microsOf = (block: Block) =>
    ((settings.tempoMode === 'steady' ? steady : tempoMap.microsPerQuarterAt(block.start)) * 100) /
    settings.tempoScale

  const lead = writeLead({
    blocks,
    placeOf: (block) => places[block.index] as SourcePlace,
    meter,
    settings,
    secondsOf: (block) => (block.duration * microsOf(block)) / 1e6 / ppq,
    tolerance: Math.max(1, ppq / 16),
    random: layer(2),
  })
  const endTick = findEnd(lead.placed, meter, settings)
  const placed = lead.placed.filter((p) => p.start < endTick)

  const accompaniment = new Accompaniment(blocks, others, settings, layer(3))
  const channelOf = (note: SourceNote) =>
    settings.partsBy === 'hands' ? HAND_CHANNEL[note.hand] : note.channel
  const raw: OutNote[] = []
  const place = (note: SourceNote, from: number, start: number) => {
    const at = Math.round(start + note.start - from)
    if (at >= endTick) return
    raw.push({
      channel: channelOf(note),
      midi: note.midi + settings.transpose,
      start: at,
      end: Math.min(Math.round(endTick), at + Math.max(1, Math.round(note.length))),
      velocity: note.velocity,
    })
  }
  for (const { block, start } of placed) {
    for (const note of block.notes) place(note, block.start, start)
    for (const { notes, from } of accompaniment.choose(block)) {
      for (const note of notes) place(note, from, start)
    }
  }
  const notes = withDynamics(untangleNotes(raw), settings, layer(4))
  if (notes.length === 0) throw new Error('Nothing to play came out: try other settings')

  const stepMicros = placed.map((p) => microsOf(p.block))
  const micros =
    settings.tempoMode === 'smooth' ? smoothTempo(stepMicros, settings.tempoSmoothing) : stepMicros
  const tempos = placed
    .map((p, i) => ({
      // The first step's tempo is the song's from the very start.
      tick: i === 0 ? 0 : p.start,
      micros: Math.min(MAX_MICROS, Math.max(1, Math.round(micros[i] as number))),
    }))
    .filter((t, i, all) => t.micros !== all[i - 1]?.micros)

  const hands: Record<number, Hand> = {}
  for (const part of parts) for (const n of part) hands[channelOf(n)] ??= mostlyHand(part)
  const written = new TempoMap(
    ppq,
    tempos.map((t) => ({ tick: t.tick, microsPerQuarter: t.micros })),
  )
  return {
    bytes: writeSongFile({
      title: `${song.title} (generated)`,
      ppq,
      meters: meter.changes(endTick),
      tempos,
      notes,
      pedal: writePedal({ settings, placed, source: song.pedalIntervals, meter, ppq, endTick }),
    }),
    hands,
    stats: {
      steps: placed.length,
      notes: notes.length,
      bars: meter.barAt(Math.max(0, endTick - 1)).bar + 1,
      seconds: written.tickToSeconds(Math.max(...notes.map((n) => n.end))),
      iterations: lead.iterations,
      backtracks: lead.backtracks,
      jumps: lead.jumps,
      match: matchToSource(
        placed.map((p) => heard[p.block.index] as string),
        heard,
        // With a long memory, runs a little longer than it are a matter of course.
        Math.max(PASSAGE, settings.order * 2),
      ),
      freedom: lead.freedom,
      finished: lead.finished,
    },
  }
}

/** The song's parts, the lead first; hidden notes are in none. */
function splitParts(source: GeneratorSource, settings: GeneratorSettings): SourceNote[][] {
  const byPart = new Map<number, SourceNote[]>()
  source.song.notes.forEach((n, i) => {
    const hand = source.hands[i] ?? null
    if (hand === null) return
    const part = settings.partsBy === 'hands' ? HAND_CHANNEL[hand] : n.channel
    const note: SourceNote = {
      midi: n.midi,
      start: n.startTick,
      length: n.endTick - n.startTick,
      velocity: n.velocity,
      channel: n.channel,
      hand,
    }
    const notes = byPart.get(part)
    if (notes === undefined) byPart.set(part, [note])
    else notes.push(note)
  })
  const ids = [...byPart.keys()].sort((a, b) => a - b)
  const wanted =
    settings.partsBy === 'hands' ? HAND_CHANNEL[settings.leadHand] : settings.leadChannel - 1
  // A part the song doesn't have: the first one leads.
  const lead = byPart.has(wanted) ? wanted : ids[0]
  return ids
    .sort((a, b) => Number(b === lead) - Number(a === lead))
    .map((id) => byPart.get(id) as SourceNote[])
}

function mostlyHand(notes: readonly SourceNote[]): Hand {
  return notes.filter((n) => n.hand === 'right').length * 2 >= notes.length ? 'right' : 'left'
}

function sourcePlace(bars: BarMap, tick: number): SourcePlace {
  const { bar } = bars.tickToPosition(tick)
  if (bar >= 1) return { intoBar: tick - bars.barStartTick(bar), meter: bars.timeSignature(bar) }
  // A pickup is the end of a bar whose beginning isn't there.
  const length = bars.barEndTick(1) - bars.barStartTick(1)
  const before = (bars.barStartTick(1) - tick) % length
  return { intoBar: before === 0 ? 0 : length - before, meter: bars.timeSignature(1) }
}

/** Where the song ends: after its last step, or cut at a bar line. */
function findEnd(
  placed: readonly PlacedBlock[],
  meter: MeterPlan,
  settings: GeneratorSettings,
): number {
  const final = last(placed) as PlacedBlock
  const limit = settings.maxBars === 0 ? Infinity : meter.barStart(settings.maxBars)
  const end = Math.min(limit, final.start + final.block.duration)
  if (!settings.endOnBar) return end
  const line = meter.barAt(end).start
  // Shorter than a bar: nothing to cut it to.
  return line > (placed[0] as PlacedBlock).start ? line : end
}

function withDynamics(
  notes: readonly OutNote[],
  settings: GeneratorSettings,
  random: () => number,
): OutNote[] {
  const out = [...notes]
  for (const channel of new Set(notes.map((n) => n.channel))) {
    const mine = notes.flatMap((n, i) => (n.channel === channel ? [i] : []))
    const shaped = shapeVelocities(
      mine.map((i) => (notes[i] as OutNote).velocity),
      settings,
      random,
    )
    mine.forEach((at, i) => {
      out[at] = { ...(notes[at] as OutNote), velocity: shaped[i] as number }
    })
  }
  return out
}
