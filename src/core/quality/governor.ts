import { percentile } from '../bench/stats'
import { QUALITY_LEVEL_ORDER } from '../settings/QUALITY_LEVELS'
import type { QualityLevel } from '../settings/QualityLevel'

/** The rolling window the governor judges, in ms of playing. */
export const WINDOW_MS = 3000
/** Over budget: the window's p90 above this many budgets (a missed vsync doubles an interval). */
export const OVER_FACTOR = 1.25
/** A step down is due after this long over budget. */
export const OVER_MS = 3000
/** Comfortably under budget: the window's p90 under this many budgets. */
export const COMFORT_FACTOR = 0.7
/** A step back up needs this long comfortably under budget (doubled after each failed one). */
export const UP_AFTER_MS = 30_000

/** What the governor hears (milestone 11 Phase 3b). */
export type GovernorEvent =
  /** A frame drawn, `interval` ms after the one before. Only frames while playing count. */
  | { readonly kind: 'frame'; readonly interval: number; readonly playing: boolean }
  /** A pause, a loop restart or a playlist's crossfade seam: safe points to step down. */
  | { readonly kind: 'pause' }
  | { readonly kind: 'loop' }
  | { readonly kind: 'seam' }
  /**
   * Stopped or ended, or another song: the end of a play. A safe point, the only time to step
   * up, and the start of the next play's count.
   */
  | { readonly kind: 'stop' }
  | { readonly kind: 'song' }

export interface GovernorState {
  /** The probe's pick: never stepped above. */
  readonly probed: QualityLevel
  readonly level: QualityLevel
  /** Intervals of the last WINDOW_MS of playing, oldest first. */
  readonly recent: readonly number[]
  readonly overMs: number
  readonly comfortMs: number
  /** A step down waits for the next safe point. */
  readonly due: boolean
  /** Steps down in this play (one at most). */
  readonly downsThisPlay: number
  /** This play began with a step up (a step down in it then doubles the wait). */
  readonly upThisPlay: boolean
  /** How long comfortable before stepping up: UP_AFTER_MS, doubled after a failed step up. */
  readonly upAfterMs: number
}

export interface GovernorChange {
  readonly from: QualityLevel
  readonly to: QualityLevel
  readonly reason: 'stutter' | 'smooth'
}

export const initialGovernor = (probed: QualityLevel): GovernorState => ({
  probed,
  level: probed,
  recent: [],
  overMs: 0,
  comfortMs: 0,
  due: false,
  downsThisPlay: 0,
  upThisPlay: false,
  upAfterMs: UP_AFTER_MS,
})

const rank = (level: QualityLevel): number => QUALITY_LEVEL_ORDER.indexOf(level)
const step = (level: QualityLevel, by: 1 | -1): QualityLevel =>
  QUALITY_LEVEL_ORDER[rank(level) + by] ?? level

/** A fresh window after a change: the new level is judged on its own frames. */
const settled = (state: GovernorState, level: QualityLevel): GovernorState => ({
  ...state,
  level,
  recent: [],
  overMs: 0,
  comfortMs: 0,
  due: false,
})

function onFrame(
  state: GovernorState,
  interval: number,
  budget: (level: QualityLevel) => number,
): GovernorState {
  const recent = [...state.recent, interval]
  let total = recent.reduce((a, b) => a + b, 0)
  while (recent.length > 1 && total - (recent[0] ?? 0) >= WINDOW_MS) total -= recent.shift() ?? 0
  // Not yet three seconds of playing: nothing to judge.
  if (total < WINDOW_MS) return { ...state, recent }
  const b = budget(state.level)
  const p90 = percentile(recent, 90)
  const over = p90 > OVER_FACTOR * b
  // At a capped level (30 fps) the interval is the cap, so headroom can't show: comfortable
  // there means not one frame over budget in the window.
  const capped = b > 1000 / 45
  const comfortable = capped ? Math.max(...recent) <= OVER_FACTOR * b : p90 < COMFORT_FACTOR * b
  // The time of frames that missed, while the window is over: a burst shorter than the window
  // keeps its p90 up for a while after it ends, without adding to this.
  const overMs = over ? state.overMs + (interval > OVER_FACTOR * b ? interval : 0) : 0
  return {
    ...state,
    recent,
    overMs,
    comfortMs: comfortable ? state.comfortMs + interval : 0,
    due: state.due || (overMs >= OVER_MS && state.level !== 'minimal' && state.downsThisPlay === 0),
  }
}

/**
 * The governor (milestone 11 Phase 3b), a pure function. One level down after 3 s of stutter
 * (the window's p90 over budget), at the next safe point, never mid-phrase, at most once per
 * play. One level back up only between plays (stopped, ended, another song), after 30 s
 * comfortably under budget, never above the probed level, and not after a play that stepped
 * down: one change per play at most. A play that began with a step up and then stepped down
 * doubles the wait before the next step up.
 */
export function stepGovernor(
  state: GovernorState,
  event: GovernorEvent,
  budget: (level: QualityLevel) => number,
): { readonly state: GovernorState; readonly change: GovernorChange | null } {
  if (event.kind === 'frame') {
    return { state: event.playing ? onFrame(state, event.interval, budget) : state, change: null }
  }
  const boundary = event.kind === 'stop' || event.kind === 'song'
  let next = state
  let change: GovernorChange | null = null
  if (state.due && state.level !== 'minimal') {
    const to = step(state.level, 1)
    change = { from: state.level, to, reason: 'stutter' }
    next = {
      ...settled(state, to),
      downsThisPlay: state.downsThisPlay + 1,
      upAfterMs: state.upThisPlay ? state.upAfterMs * 2 : state.upAfterMs,
    }
  } else if (
    boundary &&
    state.downsThisPlay === 0 &&
    rank(state.level) > rank(state.probed) &&
    state.comfortMs >= state.upAfterMs
  ) {
    const to = step(state.level, -1)
    change = { from: state.level, to, reason: 'smooth' }
    next = settled(state, to)
  }
  // The next play starts its own count.
  if (boundary) next = { ...next, downsThisPlay: 0, upThisPlay: change?.reason === 'smooth' }
  return { state: next, change }
}
