import type { MouseInput } from './MouseInput'
import type { WheelEventLike } from './WheelEventLike'

/** One notch of an ordinary wheel in each `deltaMode`, for browsers without `wheelDelta`. */
const NOTCH_DELTA = [100, 3, 1] as const
/** `wheelDelta` of one notch. */
const NOTCH_WHEEL_DELTA = 120
/** Part of a notch older than this doesn't count towards the next one. */
const FORGET_MS = 1000
/** Thirds and tenths of a notch add up to just under one, and 299 stands for 300. */
const ROUNDING = 0.01

/** The wheel turned with Shift held, sent as a sideways scroll (macOS, some browsers). */
const shiftedSideways = (event: WheelEventLike) =>
  event.shiftKey === true && event.deltaY === 0 && event.deltaX !== 0

/**
 * The direction of a wheel event, or null when it has none (the larger axis decides). With Shift a
 * purely sideways one is the wheel itself: "Shift + Wheel up", on every system.
 */
export function wheelInput(event: WheelEventLike): MouseInput | null {
  const { deltaX, deltaY } = event
  if (shiftedSideways(event)) return deltaX < 0 ? 'wheelUp' : 'wheelDown'
  if (deltaX === 0 && deltaY === 0) return null
  if (Math.abs(deltaX) > Math.abs(deltaY)) return deltaX < 0 ? 'wheelLeft' : 'wheelRight'
  return deltaY < 0 ? 'wheelUp' : 'wheelDown'
}

function notchesOf(event: WheelEventLike, input: MouseInput): number {
  const sideways = input === 'wheelLeft' || input === 'wheelRight' || shiftedSideways(event)
  const wheelDelta = sideways ? event.wheelDeltaX : event.wheelDeltaY
  if (wheelDelta !== undefined && wheelDelta !== 0) return Math.abs(wheelDelta) / NOTCH_WHEEL_DELTA
  const delta = sideways ? event.deltaX : event.deltaY
  return Math.abs(delta) / (NOTCH_DELTA[event.deltaMode] ?? NOTCH_DELTA[0])
}

/**
 * Counts wheel events in notches, so one notch is one step however the device sends it: as one
 * event, or as many small ones. Turned fast, two notches can come as one event: whole ones (multiples
 * of 120, as a TourBox sends) are counted as they are. Where scaling makes one notch 2.5, the
 * smallest whole turn seen so far is what counts as one. A turn the other way, or a pause, starts a new notch.
 */
export class WheelNotches {
  private input: MouseInput | null = null
  private part = 0
  private notch = Infinity
  private lastMs = 0

  /** The whole notches this event completes (0 while one is under way). */
  push(event: WheelEventLike, atMs: number): number {
    const input = wheelInput(event)
    if (input === null) return 0
    if (input !== this.input || atMs - this.lastMs > FORGET_MS) this.part = 0
    this.input = input
    this.lastMs = atMs
    const notches = notchesOf(event, input)
    if (notches >= 1 - ROUNDING) {
      this.part = 0
      // Scaled by a fraction once, whole numbers are scaled too (2 × 2.5).
      const scaled = this.notch !== Infinity && !Number.isInteger(this.notch)
      this.notch = Number.isInteger(notches) && !scaled ? 1 : Math.min(this.notch, notches)
      return Math.round(notches / this.notch)
    }
    this.part += notches
    if (this.part < 1 - ROUNDING) return 0
    this.part = 0
    return 1
  }
}
