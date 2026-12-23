import { candidateWindows } from './candidateWindows'
import type { HandWindow } from './HandWindow'
import type { OnsetGroup } from './OnsetGroup'
import { ROLLING_COSTS } from './ROLLING_COSTS'
import type { RollingSettings } from './RollingSettings'
import { stateCost } from './stateCost'
import { transitionKind } from './transitionKind'

/** Groups `a` to `b` (inclusive), held in one window. */
interface Part {
  readonly a: number
  readonly b: number
}

/**
 * Within the ceiling, no move (milestone 11.5, review round 6, point 2: the other side of the
 * octave ceiling). Whether a note is held must not change the hand position.
 * 1. A hand's stays joined by moves form a chain (a glide or a stride jump, played as they are,
 *    ends one). Each chain is cut again into the fewest parts whose notes fit within the
 *    maximum stretch (or its widest chord), where the hand is freest and the music jumps (as
 *    splitWideRuns cuts), if that removes moves: so two cages that fit together are one.
 * 2. A box for one note (a stay shorter than a beat, a move either side) before a figure the
 *    note fits with for a bar or more joins that figure; the move goes to where the figure
 *    changes, as it would with the note held through it (Einaudi, Melodia Africana III).
 *    A figure that itself spans more than the stretch (Canon's ground) keeps its cut.
 * Each part is held in the window that plays it best. A change that would add a move anywhere
 * (a glide turned into a move at its ends) is not made.
 */
export function joinWithinStretch(
  groups: readonly OnsetGroup[],
  windows: readonly HandWindow[],
  fixed: ReadonlySet<number>,
  settings: RollingSettings,
  bar: (tick: number) => number,
): HandWindow[] {
  const out = [...windows]
  const kind = (w: readonly HandWindow[], k: number) =>
    transitionKind(w[k - 1] as HandWindow, w[k] as HandWindow, (groups[k] as OnsetGroup).sinceBeats)
  /** Keys of a growing run of groups: whether they still fit together within the stretch. */
  const span = () => {
    let low = Infinity
    let high = -Infinity
    let wide = 0
    return (k: number) => {
      const g = groups[k] as OnsetGroup
      low = Math.min(low, g.low)
      high = Math.max(high, g.high)
      wide = Math.max(wide, g.high - g.low)
      return high - low <= Math.max(settings.maxStretch, wide)
    }
  }
  const tick = (k: number) => (groups[k] as OnsetGroup).tick
  /** Beats from group `a`'s onset to group `b`'s. */
  const beatsBetween = (a: number, b: number) => {
    let beats = 0
    for (let k = a + 1; k <= b; k++) beats += (groups[k] as OnsetGroup).sinceBeats
    return beats
  }
  /** Moves from group `a` to group `b + 1` (the transitions into a..b+1). */
  const movesIn = (w: readonly HandWindow[], a: number, b: number) => {
    let n = 0
    for (let k = Math.max(1, a); k <= Math.min(groups.length - 1, b + 1); k++) {
      if (kind(w, k) === 'move') n++
    }
    return n
  }

  // 1. Chains cut again into fewer parts.
  for (const [first, last] of chains()) {
    const parts = fewest(first, last)
    if (parts === null) continue
    apply(parts, (have, next) => next < have)
  }
  // 2. One-note boxes before a figure.
  for (let k = 1; k < groups.length; k++) {
    const box = stayAt(k)
    if (box === null) continue
    const after = stayAt(box.b + 1)
    if (after === null || beatsBetween(box.a, after.a) >= 1) continue
    // The figure's start the box fits with, at least a bar of it.
    const grow = span()
    for (let j = box.a; j <= after.a; j++) grow(j)
    let end = after.a
    while (end + 1 <= after.b && grow(end + 1)) end++
    if (end === after.b || tick(end + 1) - tick(box.a) < bar(tick(box.a))) continue
    // Cut where the hand is freest and the music jumps, a bar or more in.
    let cut = end + 1
    for (let c = end; c > after.a; c--) {
      if (tick(c) - tick(box.a) < bar(tick(box.a))) break
      if (cutCost(c) < cutCost(cut)) cut = c
    }
    apply(
      [
        { a: box.a, b: cut - 1 },
        { a: cut, b: after.b },
      ],
      (have, next) => next <= have,
    )
    k = box.b
  }
  return out

  /** The hand's chains: groups joined by stays and moves, from a glide or stride to the next. */
  function chains(): [number, number][] {
    const found: [number, number][] = []
    let first = 0
    while (first < groups.length) {
      if (fixed.has(first)) {
        first++
        continue
      }
      let last = first
      let moves = 0
      while (last + 1 < groups.length && !fixed.has(last + 1)) {
        const how = kind(out, last + 1)
        if (how === 'glide') break
        if (how === 'move') moves++
        last++
      }
      if (moves > 0) found.push([first, last])
      first = last + 1
    }
    return found
  }

  /** Groups `first` to `last` cut into the fewest parts that fit, cheapest cuts; null if as many. */
  function fewest(first: number, last: number): Part[] | null {
    const n = last - first + 1
    const best = new Float64Array(n + 1).fill(Infinity)
    const count = new Int32Array(n + 1)
    const from = new Int32Array(n + 1)
    best[0] = 0
    for (let b = 1; b <= n; b++) {
      const grow = span()
      for (let a = b; a >= 1; a--) {
        if (!grow(first + a - 1)) break
        const c = (best[a - 1] as number) + (a === 1 ? 0 : cutCost(first + a - 1))
        if (c < (best[b] as number)) {
          best[b] = c
          from[b] = a - 1
          count[b] = (count[a - 1] as number) + 1
        }
      }
    }
    if ((count[n] as number) > movesIn(out, first + 1, last - 1)) return null
    const parts: Part[] = []
    for (let b = n; b > 0; b = from[b] as number) {
      parts.unshift({ a: first + (from[b] as number), b: first + b - 1 })
    }
    return parts
  }

  /**
   * Each part held in the window that plays it best, never the centre of the window before it
   * or after the last (that would join them as a reshape, unchecked); kept only if `better`
   * says so of the moves from the first part's start to just after the last.
   */
  function apply(parts: readonly Part[], better: (have: number, next: number) => boolean): void {
    const next = [...out]
    const first = (parts[0] as Part).a
    const last = (parts[parts.length - 1] as Part).b
    let previous = out[first - 1]
    const following = out[last + 1]
    for (let i = 0; i < parts.length; i++) {
      const { a, b } = parts[i] as Part
      const part = groups.slice(a, b + 1)
      const keys = {
        low: Math.min(...part.map((g) => g.low)),
        high: Math.max(...part.map((g) => g.high)),
      }
      const options = candidateWindows(keys, settings).filter(
        (w) =>
          (previous === undefined || w.lo + w.hi !== previous.lo + previous.hi) &&
          (i < parts.length - 1 ||
            following === undefined ||
            w.lo + w.hi !== following.lo + following.hi),
      )
      // Costed as a hand frame: each note counts as in the hand until the part ends, so a
      // note held or let go gives the same position.
      let low = Infinity
      let high = -Infinity
      const framed = part.map((g) => {
        low = Math.min(low, g.low)
        high = Math.max(high, g.high)
        return { ...g, low, high }
      })
      let pick: HandWindow | undefined
      let cost = Infinity
      for (const w of options) {
        let c = 0
        for (let k = 0; k < framed.length; k++) {
          c += stateCost(w, framed[k] as OnsetGroup, framed[k + 1] ?? groups[b + 1], settings)
        }
        if (c < cost) {
          cost = c
          pick = w
        }
      }
      if (pick === undefined) return
      for (let k = a; k <= b; k++) next[k] = pick
      previous = pick
    }
    if (!better(movesIn(out, first, last), movesIn(next, first, last))) return
    for (let k = first; k <= last; k++) out[k] = next[k] as HandWindow
  }

  /** The stay starting at group `k`, when a move leads into it (null across a glide or stride). */
  function stayAt(k: number): Part | null {
    if (k <= 0 || k >= groups.length || fixed.has(k) || kind(out, k) !== 'move') return null
    let b = k
    while (b + 1 < groups.length && !fixed.has(b + 1)) {
      const how = kind(out, b + 1)
      if (how === 'move') break
      if (how === 'glide') return null
      b++
    }
    return { a: k, b }
  }

  /** A cut before group `k`: where the hand is freest and the music jumps. */
  function cutCost(k: number): number {
    const g = groups[k] as OnsetGroup
    const before = groups[k - 1] as OnsetGroup
    const free = Math.min(1, g.freeBeats / ROLLING_COSTS.freeFullBeats)
    const jump = Math.min(1, Math.abs(g.low + g.high - before.low - before.high) / 24)
    return 1 + 0.5 * (1 - free) + 0.25 * (1 - jump)
  }
}
