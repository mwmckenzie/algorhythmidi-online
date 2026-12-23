import type { Hand } from '../../hands/Hand'
import type { HandRest } from './HandRest'
import type { PlannerNote } from './PlannerNote'

const endOf = (note: PlannerNote) => Math.max(note.endTick, note.startTick + 1)

/**
 * A hand's rests (milestone 11.5, review rounds 2 and 6): its silences of a beat or more, from
 * `from` (the song's or loop's start) to its last note, where a cage of that hand is drawn
 * (`cages`, in time order). Whole: since cages are backfilled, a rest is never cut short.
 */
export function handRests(
  hand: Hand,
  notes: readonly PlannerNote[],
  cages: readonly { readonly start: number; readonly end: number }[],
  beat: (tick: number) => number,
  from = -Infinity,
): HandRest[] {
  const spans = notes.map((n) => [n.startTick, endOf(n)] as const).sort((a, b) => a[0] - b[0])
  const silences: [number, number][] = []
  let soundingTo = from
  for (const [s, e] of spans) {
    if (soundingTo !== -Infinity && s > soundingTo) silences.push([soundingTo, s])
    soundingTo = Math.max(soundingTo, e)
  }
  const rests: HandRest[] = []
  for (const [a, b] of silences) {
    if (b - a < beat(a)) continue
    for (const c of cages) {
      const start = Math.max(a, c.start)
      const end = Math.min(b, c.end)
      if (end <= start) continue
      const last = rests[rests.length - 1]
      if (last !== undefined && last.end === start) rests[rests.length - 1] = { ...last, end }
      else rests.push({ hand, start, end })
    }
  }
  return rests
}
