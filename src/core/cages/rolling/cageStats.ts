import type { BarMap } from '../../timing/BarMap'
import type { HandCageStats } from './HandCageStats'

/** A cage's width; a glide segment's, the mean of its ends. */
const widthOf = (s: { lo: number; hi: number; toLo?: number; toHi?: number }) =>
  (s.hi - s.lo + (s.toHi ?? s.hi) - (s.toLo ?? s.lo)) / 2

/** Wider than this is a stretch for "longest stretch held" (the spec's sanity target). */
const STRETCH = 10

/**
 * The longest continuous time (beats) wider than STRETCH: touching cages join, so By bar's
 * bars and Rolling's pieces are measured alike (review round 2).
 */
function longestWide(
  spans: readonly {
    lo: number
    hi: number
    start: number
    end: number
    toLo?: number
    toHi?: number
  }[],
  beats: (s: { start: number; end: number }) => number,
): number {
  let longest = 0
  let run: { start: number; end: number } | null = null
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    if (widthOf(s) <= STRETCH) {
      run = null
      continue
    }
    run =
      run !== null && run.end >= s.start
        ? { start: run.start, end: Math.max(run.end, s.end) }
        : { start: s.start, end: s.end }
    longest = Math.max(longest, beats(run))
  }
  return longest
}

/**
 * One hand's cage stats (milestone 11.5, the review sheet): `spans` are its cages (positions,
 * or By bar's bars), `moves` its changes of position with their spans (null for By bar, which
 * has no move timing: its moves are counted as changes of range between consecutive cages).
 */
export function cageStats(
  spans: readonly {
    readonly lo: number
    readonly hi: number
    readonly start: number
    readonly end: number
    readonly toLo?: number
    readonly toHi?: number
  }[],
  moves: readonly { readonly start: number; readonly end: number }[] | null,
  barMap: BarMap,
  comfortSpan: number,
): HandCageStats {
  const length = (s: { start: number; end: number }) => Math.max(0, s.end - s.start)
  const total = spans.reduce((sum, s) => sum + length(s), 0)
  const beats = (s: { start: number; end: number }) =>
    length(s) / barMap.ticksPerBeat(Math.max(barMap.firstBar, barMap.tickToPosition(s.start).bar))
  const first = Math.min(...spans.map((s) => s.start))
  const last = Math.max(...spans.map((s) => s.end))
  const bars =
    spans.length === 0
      ? 0
      : barMap.tickToPosition(last - 1).bar - barMap.tickToPosition(first).bar + 1
  const changes =
    moves?.length ??
    spans.filter((s, i) => i > 0 && (s.lo !== spans[i - 1]?.lo || s.hi !== spans[i - 1]?.hi)).length
  return {
    averageWidth:
      total === 0 ? 0 : spans.reduce((sum, s) => sum + widthOf(s) * length(s), 0) / total,
    aboveComfort:
      total === 0
        ? 0
        : spans.filter((s) => widthOf(s) > comfortSpan).reduce((sum, s) => sum + length(s), 0) /
          total,
    movesPerBar: bars === 0 ? 0 : changes / bars,
    glidesPerBar: bars === 0 ? 0 : spans.filter((s) => s.toLo !== undefined).length / bars,
    longestStretchBeats: longestWide(spans, beats),
    freeMoves:
      moves === null
        ? null
        : moves.length === 0
          ? 1
          : moves.filter((m) => m.end > m.start).length / moves.length,
  }
}
