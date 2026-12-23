import type { Hand } from '../../hands/Hand'
import type { Note } from '../../song/Note'
import type { BarMap } from '../../timing/BarMap'
import type { TempoMap } from '../../timing/TempoMap'
import { anticipateFirstNotes } from './anticipateFirstNotes'
import { backfillCages } from './backfillCages'
import { cageOutlines } from './cageOutlines'
import { carveOutlines } from './carveOutlines'
import { handPositions } from './handPositions'
import type { HandTime } from './HandTime'
import { joinWithinStretch } from './joinWithinStretch'
import { likelyWrongHand } from './likelyWrongHand'
import { mergeChases } from './mergeChases'
import { normalizeRollingSettings } from './normalizeRollingSettings'
import type { OnsetGroup } from './OnsetGroup'
import type { PedalHold } from './PedalHold'
import { onsetGroups } from './onsetGroups'
import { outlineOverlaps } from './outlineOverlaps'
import { planHand } from './planHand'
import type { PlannerNote } from './PlannerNote'
import { resolveOverlaps } from './resolveOverlaps'
import type { RollingCages } from './RollingCages'
import type { RollingSettings } from './RollingSettings'
import { splitWideRuns } from './splitWideRuns'
import { stepShortSlopes } from './stepShortSlopes'
import { strideJumps } from './strideJumps'

const HANDS: readonly Hand[] = ['right', 'left']

/**
 * A song's rolling hand cages (milestone 11.5, docs/milestones/m11-5.md): each hand planned
 * over its whole passage (natural shapes, efficient moves), its moves timed from when it is
 * free, then the hands kept apart, and the notes likely in the wrong hand found. The outlines
 * follow the rules in cageOutlines' order: containment, the carve-out, the octave ceiling, calm. Pure; the hand
 * comes only from `handOf` (hidden notes have none). With a `region` (a loop) only its notes
 * are planned, cut at its end: the plan inside a loop never depends on notes outside it.
 */
export function planRollingCages<N extends Note>(
  notes: readonly N[],
  handOf: (note: N) => Hand | null,
  maps: { readonly tempoMap: TempoMap; readonly barMap: BarMap },
  settings: RollingSettings,
  region: { readonly startTick: number; readonly endTick: number } | null = null,
): RollingCages {
  const s = normalizeRollingSettings(settings)
  const { tempoMap, barMap } = maps
  const barAt = (tick: number) => Math.max(barMap.firstBar, barMap.tickToPosition(tick).bar)
  const time: HandTime = {
    beat: (tick) => barMap.ticksPerBeat(barAt(tick)),
    bar: (tick) => barMap.barEndTick(barAt(tick)) - barMap.barStartTick(barAt(tick)),
  }
  const seconds = (tick: number) => tempoMap.tickToSeconds(tick)
  const beats = (from: number, to: number) => (to - from) / time.beat(from)
  const byHand: Record<Hand, PlannerNote[]> = { right: [], left: [] }
  for (const note of notes) {
    const hand = handOf(note)
    if (hand === null) continue
    if (
      region !== null &&
      (note.startTick < region.startTick || note.startTick >= region.endTick)
    ) {
      continue
    }
    const endTick = region === null ? note.endTick : Math.min(note.endTick, region.endTick)
    byHand[hand].push({ midi: note.midi, startTick: note.startTick, endTick, id: note.id })
  }
  const groups = {} as Record<Hand, OnsetGroup[]>
  const planned = HANDS.map((hand) => {
    groups[hand] = onsetGroups(byHand[hand], seconds, beats, s.maxStretch)
    const searched = planHand(groups[hand], s).windows
    const strided = strideJumps(groups[hand], searched, s)
    // Stride groups get windows of their own (new objects): they keep their jumps.
    const stride = new Set(strided.flatMap((w, k) => (w === searched[k] ? [] : [k])))
    const merged = mergeChases(
      groups[hand],
      splitWideRuns(groups[hand], strided, s),
      stride,
      s,
      time.bar,
    )
    // Within the ceiling, no move (review round 6): a move only where the notes need one.
    const windows = joinWithinStretch(groups[hand], merged, stride, s, time.bar)
    return handPositions(hand, groups[hand], windows, s.maxStretch, time)
  })
  // When the hand lets go of each note it can't keep (the pedal holds the rest of it).
  const letGo = new Map<PlannerNote, number>()
  const pedalHolds: PedalHold[] = []
  for (const hand of HANDS) {
    for (const group of groups[hand]) {
      for (const n of group.released) {
        if (letGo.has(n)) continue
        letGo.set(n, group.tick)
        pedalHolds.push({ hand, id: n.id ?? '', midi: n.midi, from: group.tick, end: n.endTick })
      }
    }
  }
  const until = (n: PlannerNote) => letGo.get(n) ?? Infinity
  const rests = planned.flatMap((p) => p.rests)
  const resolved = resolveOverlaps(
    planned.flatMap((p) => p.positions),
    planned.flatMap((p) => p.moves),
    byHand,
    rests,
  )
  // No gaps: each cage from its hand's release, or the song's (loop's) start (review round 6).
  const songStart = region?.startTick ?? Math.min(0, barMap.barStartTick(barMap.firstBar))
  const {
    positions,
    moves,
    rests: drawnRests,
  } = backfillCages(resolved.positions, resolved.moves, byHand, time.beat, songStart)
  const reaches = planned.flatMap((p) => p.reaches)
  const beatTicks = (from: number, to: number) => barMap.beatTicksBetween(from, to)
  // Each hand's outline on its own (rules 1, 3 and 4), then carved where the hands meet (2),
  // with steps for slopes too short to draw (review round 6). A carve may split an outline into
  // closed pieces of the same hand (review round 7: minimum overlap ranks above calm).
  // Before a hand's first note, the cage it has there (review round 9), so the carve splits it.
  const outlines = carveOutlines(
    HANDS.flatMap((hand) =>
      anticipateFirstNotes(
        cageOutlines(
          hand,
          positions,
          moves,
          reaches,
          byHand[hand],
          until,
          { beat: time.beat, beatTicks },
          s.maxStretch,
        ),
        byHand[hand],
      ),
    ),
    byHand,
    until,
    time.beat,
  ).map((o) => stepShortSlopes(o, time.beat))
  return {
    positions,
    moves,
    // Hatched: only keys both hands play while their outlines overlap (review round 5).
    overlaps: outlineOverlaps(outlines, byHand, until, time.beat).shared,
    rests: drawnRests,
    reaches,
    pedalHolds,
    outlines,
    likelyWrongHand: likelyWrongHand(groups, positions, rests, s),
  }
}
