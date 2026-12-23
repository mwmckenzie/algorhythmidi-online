import type { MetronomeMode } from '../practice/MetronomeMode'
import type { QueuePlan } from './QueuePlan'
import type { TimelineSegment } from './TimelineSegment'
import type { Transport } from './Transport'

/** Keeps a release envelope from being scheduled before its own onset. */
const MIN_DURATION_SEC = 0.01

/** The transport's pure predictions a plan is made from. */
export type QueueSource = Pick<Transport, 'segmentsBetween' | 'notesStartingIn' | 'beatsStartingIn'>

/**
 * Everything due in [from, to) of clock time, at exact clock times (the scheduler's look-ahead,
 * milestone 11 Phase 4). What falls before `staleBefore` is too late to play: it is counted as
 * dropped rather than played in a heap. Pure: the same inputs, the same plan.
 */
export function planQueue(
  source: QueueSource,
  window: { readonly from: number; readonly to: number; readonly staleBefore: number },
  metronome: MetronomeMode,
): QueuePlan {
  const { from, to, staleBefore } = window
  let dropped = 0
  if (from < staleBefore) {
    for (const segment of source.segmentsBetween(from, Math.min(staleBefore, to))) {
      dropped += source.notesStartingIn(segment.songStart, segment.songEnd).length
    }
  }
  const start = Math.max(from, staleBefore)
  if (to <= start) return { notes: [], clicks: [], dropped }
  const notes: QueuePlan['notes'][number][] = []
  const clicks: QueuePlan['clicks'][number][] = []
  for (const segment of source.segmentsBetween(start, to)) {
    notes.push(...notesIn(source, segment))
    if (metronome !== 'off') clicks.push(...clicksIn(source, segment, metronome))
  }
  return { notes, clicks, dropped }
}

function notesIn(source: QueueSource, segment: TimelineSegment): QueuePlan['notes'] {
  return source.notesStartingIn(segment.songStart, segment.songEnd).map((timed) => {
    const limit = segment.soundLimitSec
    // Inside a loop, sound stops at the loop end so its natural release starts there.
    const soundEnd = limit === null ? timed.soundEndSec : Math.min(timed.soundEndSec, limit)
    return {
      midi: timed.note.midi,
      velocity: Math.min(127, Math.max(1, Math.round(timed.note.velocity))),
      time: segment.clockStart + (timed.startSec - segment.songStart) / segment.rate,
      duration: Math.max(MIN_DURATION_SEC, (soundEnd - timed.startSec) / segment.rate),
      hand: timed.note.hand,
      preRoll: segment.preRoll !== null && timed.startSec < segment.preRoll.endSec,
      deck: timed.note.deck === 1 ? 1 : 0,
    }
  })
}

function clicksIn(
  source: QueueSource,
  segment: TimelineSegment,
  mode: Exclude<MetronomeMode, 'off'>,
): QueuePlan['clicks'] {
  return source
    .beatsStartingIn(segment.songStart, segment.songEnd, segment.preRoll)
    .filter((beat) => mode === 'always' || beat.isPreRoll)
    .map((beat) => ({
      time: segment.clockStart + (beat.songSec - segment.songStart) / segment.rate,
      accent: beat.isDownbeat,
    }))
}
