import type { CageQuad } from './cageQuads'

/** Beyond any x on the highway (as the cage layer's gaps). */
const BIG = 1e4
const EPS = 1e-6

/** One thing wrong with a hand's rolling outlines as drawn (review round 6, point 3). */
export interface BorderFault {
  /**
   * missing: part of an outline's boundary with no border; extra: a border inside an outline
   * or outside it; split: an outline in two closed pieces touching nowhere at a step (allowed since review
   * round 7, where the carve-out leaves a hand's keys either side of the other's: not a fault); narrow: a piece
   * narrower than `minWidth`.
   */
  readonly kind: 'missing' | 'extra' | 'split' | 'narrow'
  readonly tick: number
  readonly x0: number
  readonly x1: number
}

type Intervals = [number, number][]

/** Sorted, merged, without empty pieces. */
function normal(list: Intervals): Intervals {
  const sorted = list.filter(([a, b]) => b - a > EPS).sort((p, q) => p[0] - q[0])
  const out: Intervals = []
  for (const [a, b] of sorted) {
    const last = out[out.length - 1]
    if (last !== undefined && a <= last[1] + EPS) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}

function minus(a: Intervals, b: Intervals): Intervals {
  let out = normal(a)
  for (const [c, d] of normal(b)) {
    out = out.flatMap(([x, y]): Intervals =>
      d <= x || c >= y
        ? [[x, y]]
        : ([
            [x, c],
            [d, y],
          ].filter(([p, q]) => (q as number) - (p as number) > EPS) as Intervals),
    )
  }
  return out
}

/** An end's border: its x range outside its gap (none when open, all when closed). */
function endBorder(
  x0: number,
  x1: number,
  gap: readonly [number, number] | undefined,
  open: boolean,
): Intervals {
  const [g0, g1] = gap ?? (open ? [-BIG, BIG] : [BIG, BIG])
  return normal([
    [x0, Math.min(x1, g0)],
    [Math.max(x0, g1), x1],
  ])
}

/**
 * Checks a hand's rolling cage quads (rollingCageQuads) the way the cage layer draws them:
 * every outline's border is one closed loop, the sides of its slices (always drawn) joined at
 * each cut by exactly the parts of the ends that are its boundary there, with nothing drawn
 * inside it or beyond it; two outlines meeting share one border; no piece is narrower than
 * `minWidth`. Ribbons and shared keys are not outlines and are skipped.
 */
export function rollingBorderFaults(quads: readonly CageQuad[], minWidth: number): BorderFault[] {
  const faults: BorderFault[] = []
  const cages = quads.filter((q) => q.kind === 'cage')
  for (const q of cages) {
    for (const [tick, x0, x1] of [
      [q.startTick, q.x0, q.x1],
      [q.endTick, q.x0End, q.x1End],
    ] as const) {
      if (x1 - x0 < minWidth - EPS) faults.push({ kind: 'narrow', tick, x0, x1 })
    }
  }
  const ticks = [...new Set(cages.flatMap((q) => [q.startTick, q.endTick]))].sort((a, b) => a - b)
  for (const t of ticks) {
    const ending = cages.filter((q) => q.endTick === t)
    const starting = cages.filter((q) => q.startTick === t)
    const expected: Intervals = []
    const drawn: Intervals = []
    for (const p of ending) {
      drawn.push(...endBorder(p.x0End, p.x1End, p.endGap, p.openEnd))
      const n = starting.find((q) => q.spanStart === p.spanStart && q.spanEnd === p.spanEnd)
      const before: Intervals = [[p.x0End, p.x1End]]
      if (n === undefined) {
        expected.push(...before)
        continue
      }
      const after: Intervals = [[n.x0, n.x1]]
      if (n.x0 > p.x1End + EPS || p.x0End > n.x1 + EPS) {
        faults.push({
          kind: 'split',
          tick: t,
          x0: Math.min(p.x1End, n.x1),
          x1: Math.max(p.x0End, n.x0),
        })
      }
      expected.push(...minus(before, after), ...minus(after, before))
    }
    for (const n of starting) {
      drawn.push(...endBorder(n.x0, n.x1, n.startGap, n.openStart))
      const continues = ending.some((p) => p.spanStart === n.spanStart && p.spanEnd === n.spanEnd)
      if (!continues) expected.push([n.x0, n.x1])
    }
    for (const [x0, x1] of minus(expected, drawn)) {
      faults.push({ kind: 'missing', tick: t, x0, x1 })
    }
    for (const [x0, x1] of minus(drawn, expected)) {
      faults.push({ kind: 'extra', tick: t, x0, x1 })
    }
  }
  return faults
}
