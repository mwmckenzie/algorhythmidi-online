import { PIANO_HIGH } from '../PIANO_HIGH'
import { PIANO_LOW } from '../PIANO_LOW'
import type { OnsetGroup } from './OnsetGroup'
import type { PlannerNote } from './PlannerNote'

/** Onsets this close (seconds) to a group's first are one group, as in the split. */
const CHORD_SECONDS = 0.03

const clampKey = (midi: number) => Math.min(PIANO_HIGH, Math.max(PIANO_LOW, midi))
/** A note's sounding end: zero-length notes last one tick (as By bar). */
const endOf = (note: PlannerNote) => Math.max(note.endTick, note.startTick + 1)

/**
 * One hand's notes as onset groups (milestone 11.5), in time order: what the window must cover
 * at each, how long its shape is held, and how free the hand was before it. `seconds` maps
 * ticks to time (the 30 ms window); `beats` measures a tick span in the bar map's beats.
 *
 * Held notes constrain the window only while they fit with the onsets within `reach` (the
 * maximum stretch), the nearest first; the others count as released by the finger and held by
 * the pedal (review round 2), and don't keep the hand from being free.
 */
export function onsetGroups(
  notes: readonly PlannerNote[],
  seconds: (tick: number) => number,
  beats: (from: number, to: number) => number,
  reach: number = Infinity,
): OnsetGroup[] {
  const sorted = [...notes].sort((a, b) => a.startTick - b.startTick || a.midi - b.midi)
  const clusters: PlannerNote[][] = []
  let first = -Infinity
  for (const note of sorted) {
    const at = seconds(note.startTick)
    const last = clusters[clusters.length - 1]
    if (last !== undefined && at - first <= CHORD_SECONDS) last.push(note)
    else {
      clusters.push([note])
      first = at
    }
  }
  const out: OnsetGroup[] = []
  // Notes started in earlier groups, for what is held and when the hand was last released.
  let earlier: PlannerNote[] = []
  let lastRelease = -Infinity
  let previous = -Infinity
  clusters.forEach((onsets, i) => {
    const tick = (onsets[0] as PlannerNote).startTick
    const sounding = earlier.filter((n) => endOf(n) > tick)
    for (const n of earlier) if (endOf(n) <= tick) lastRelease = Math.max(lastRelease, endOf(n))
    let low = Math.min(...onsets.map((n) => clampKey(n.midi)))
    let high = Math.max(...onsets.map((n) => clampKey(n.midi)))
    const distance = (n: PlannerNote) =>
      Math.max(0, low - clampKey(n.midi), clampKey(n.midi) - high)
    const held: PlannerNote[] = []
    const released: PlannerNote[] = []
    for (const n of [...sounding].sort((a, b) => distance(a) - distance(b))) {
      const key = clampKey(n.midi)
      if (Math.max(high, key) - Math.min(low, key) <= reach) {
        held.push(n)
        low = Math.min(low, key)
        high = Math.max(high, key)
      } else released.push(n)
    }
    // A released note's finger is already free: the hand's last release is when it let go.
    for (const n of released) lastRelease = Math.max(lastRelease, Math.min(tick, n.startTick))
    const next = clusters[i + 1]?.[0]?.startTick ?? Infinity
    // A gap of a beat or less isn't a rest: the hand holds its shape for the next onset.
    const soundingEnd = Math.max(...[...onsets, ...held].map(endOf))
    const holdEnd = next !== Infinity && beats(tick, next) <= 1 ? next : Math.min(next, soundingEnd)
    out.push({
      tick,
      low,
      high,
      onsets,
      held,
      released,
      holdBeats: beats(tick, Math.max(tick, holdEnd)),
      freeBeats:
        held.length > 0 ? 0 : lastRelease === -Infinity ? Infinity : beats(lastRelease, tick),
      sinceBeats: previous === -Infinity ? Infinity : beats(previous, tick),
    })
    previous = tick
    earlier = [...held, ...onsets]
  })
  return out
}
