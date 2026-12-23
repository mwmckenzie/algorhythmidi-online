import type { Hand } from '../../hands/Hand'
import type { HandMove } from './HandMove'
import type { HandPosition } from './HandPosition'
import type { HandReach } from './HandReach'
import type { HandRest } from './HandRest'
import type { HandTime } from './HandTime'
import type { HandWindow } from './HandWindow'
import type { OnsetGroup } from './OnsetGroup'
import type { PlannerNote } from './PlannerNote'
import { handRests } from './handRests'
import { reachWindow } from './reachWindow'
import { transitionKind } from './transitionKind'

const endOf = (note: PlannerNote) => Math.max(note.endTick, note.startTick + 1)
const covers = (w: HandWindow, midi: number) => w.lo <= midi && midi <= w.hi

/** A piece of a hand's cage: flat (`to` = `from`) or sloped (a glide step). */
interface Segment {
  from: HandWindow
  to: HandWindow
  start: number
  end: number
}

/**
 * One hand's cages, moves, rests and reaches from its planned positions (milestone 11.5,
 * steps 2 and 3, with review round 2):
 * - groups with the same position are one piece; a reshape (spreading in place) joins two; a
 *   glide step (transitionKind) slopes from the old position at its last onset to the new one
 *   at the next onset, with no ribbon; where a group's notes lie beyond the position, the cage
 *   widens for that group only (a reach, reachWindow);
 * - a move starts when the hand's last note played in the old position is released (a note
 *   still sounding at the new position's first onset, and covered by it, doesn't hold it back)
 *   and ends at that onset; under legato it has no length;
 * - a silence of a beat or more inside a position is a rest (Carried strength), however long
 *   (review round 6: the cage is never cut in a rest; backfillCages fills the time before a
 *   move's first note);
 * - a piece shorter than 1/8 beat merges into a neighbour, so the stats match the drawing.
 */
export function handPositions(
  hand: Hand,
  groups: readonly OnsetGroup[],
  windows: readonly HandWindow[],
  maxStretch: number,
  time: HandTime,
): {
  readonly positions: HandPosition[]
  readonly moves: HandMove[]
  readonly rests: HandRest[]
  readonly reaches: HandReach[]
} {
  // Runs of groups with the same position: the cage drawn is the position; where a group's
  // notes lie beyond it, the cage widens for that group only (a reach).
  const runs: { window: HandWindow; first: HandWindow; last: HandWindow; groups: OnsetGroup[] }[] =
    []
  const reaches: { hand: Hand; lo: number; hi: number; start: number; end: number }[] = []
  groups.forEach((group, i) => {
    const window = windows[i] as HandWindow
    const reach = reachWindow(window, group)
    if (reach.lo < window.lo || reach.hi > window.hi) {
      const next = groups[i + 1]?.tick ?? Infinity
      const soundingEnd = Math.max(...[...group.onsets, ...group.held].map(endOf))
      reaches.push({ hand, ...reach, start: group.tick, end: Math.min(next, soundingEnd) })
    }
    const last = runs[runs.length - 1]
    if (last !== undefined && last.window.lo === window.lo && last.window.hi === window.hi) {
      last.groups.push(group)
      last.last = window
    } else runs.push({ window, first: window, last: window, groups: [group] })
  })
  const samePosition = (a: HandWindow, b: HandWindow) => a.lo === b.lo && a.hi === b.hi
  const segments: Segment[] = []
  const moves: { start: number; end: number }[] = []
  runs.forEach((run, i) => {
    const first = run.groups[0] as OnsetGroup
    const start = first.tick
    const before = runs[i - 1]
    const previous = segments[segments.length - 1]
    if (before !== undefined && previous !== undefined) {
      const kind = samePosition(before.last, run.first)
        ? 'reshape'
        : transitionKind(before.last, run.first, first.sinceBeats)
      if (kind === 'glide') {
        const lastOnset = (before.groups[before.groups.length - 1] as OnsetGroup).tick
        if (lastOnset > previous.start) {
          previous.end = lastOnset
          segments.push({ from: before.window, to: run.window, start: lastOnset, end: start })
        } else {
          previous.to = run.window
          previous.end = start
        }
      } else if (kind === 'move') {
        // Every note the hand still holds in the old position, including those held over
        // from earlier ones, keeps it there.
        const blocking = before.groups
          .flatMap((g) => [...g.onsets, ...g.held])
          .filter((n) => !(endOf(n) > start && covers(run.window, n.midi)))
        // The notes just played in the old position are played there: the hand can't leave
        // before the first of them is released (or moves under legato at the next onset).
        const lastPlayed = (before.groups[before.groups.length - 1] as OnsetGroup).onsets
        const release = Math.max(
          previous.start,
          Math.min(...lastPlayed.map(endOf)),
          ...blocking.map(endOf),
        )
        const moveStart = Math.min(release, start)
        previous.end = moveStart
        moves.push({ start: moveStart, end: start })
      } else previous.end = start
    }
    segments.push({ from: run.window, to: run.window, start, end: start })
  })
  const notes = groups.flatMap((g) => [...g.onsets, ...g.held])
  const last = segments[segments.length - 1]
  if (last !== undefined) last.end = Math.max(last.start, ...notes.map(endOf))

  segments.sort((x, y) => x.start - y.start)

  // Short pieces merge into the neighbour they touch, the one that stays narrowest.
  const width = (w: HandWindow) => w.hi - w.lo
  for (let i = 0; i < segments.length; i++) {
    const p = segments[i] as Segment
    if (p.end - p.start >= time.beat(p.start) / 8) continue
    const options = [segments[i - 1], segments[i + 1]].filter(
      (q): q is Segment => q !== undefined && (q.end === p.start || q.start === p.end),
    )
    const merged = options.map((q) => {
      const [a, b] = q.end === p.start ? [q, p] : [p, q]
      // Two glide pieces stay a glide (one keyframe fewer); otherwise one flat cage over both.
      const flat = a.from === a.to || b.from === b.to
      const ends = [a.from, a.to, b.from, b.to]
      const union = {
        lo: Math.min(...ends.map((w) => w.lo)),
        hi: Math.max(...ends.map((w) => w.hi)),
      }
      return {
        q,
        piece: flat
          ? { from: union, to: union, start: a.start, end: b.end }
          : { from: a.from, to: b.to, start: a.start, end: b.end },
      }
    })
    merged.sort(
      (x, y) =>
        Math.max(width(x.piece.from), width(x.piece.to)) -
        Math.max(width(y.piece.from), width(y.piece.to)),
    )
    const best = merged[0]
    if (best === undefined) continue
    const at = Math.min(i, segments.indexOf(best.q))
    segments.splice(at, 2, best.piece)
    i = at - 1
  }
  const pieces = segments.filter((s) => s.end > s.start)

  const rests = handRests(hand, notes, pieces, time.beat)

  // Each move joins the piece ending at its start to the one starting at its end.
  const out: HandMove[] = []
  for (const m of moves) {
    const before = pieces.find((s) => s.end === m.start)
    const after = pieces.find((s) => s.start === m.end)
    if (before === undefined || after === undefined) continue
    out.push({ hand, from: before.to, to: after.from, start: m.start, end: m.end })
  }
  return {
    positions: pieces.map((s) => ({
      hand,
      lo: s.from.lo,
      hi: s.from.hi,
      start: s.start,
      end: s.end,
      stretched: Math.max(width(s.from), width(s.to)) > maxStretch,
      ...(s.from === s.to ? {} : { toLo: s.to.lo, toHi: s.to.hi }),
    })),
    moves: out,
    rests,
    reaches,
  }
}
